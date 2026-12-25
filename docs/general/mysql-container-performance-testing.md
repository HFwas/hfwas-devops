# 容器化 MySQL 性能瓶颈测试与数据库性能测试指南

> 日期：2026-12-25
> 版本：v0.2
> 适用范围：以 Docker / Docker Compose / Kubernetes 方式部署的 MySQL 8.x（Percona Server、MariaDB 可参考）
> 关联：`docs/product/05-testing/test-spec.md`

### 变更记录

| 版本 | 日期 | 变更说明 |
|------|------|----------|
| v0.1 | 2026-10-20 | 初版：分层测试模型、容器公平性检查、cgroup 瓶颈定位、sysbench / go-tpc / HammerDB 选型与执行流程 |
| v0.2 | 2026-12-25 | 更新测试规范入口 |

---

## 1. 背景与结论先行

容器化 MySQL 的性能问题，**多数不在 MySQL 本身，而在容器特有的四个变量**：cgroup 资源限额、存储驱动与挂载方式、网络模式、容器内存与 MySQL 参数的不匹配。

因此本指南的核心原则是：

1. **分层测**：存储层 → 容器层 → 数据库层 → 业务负载层，不要一上来只跑 sysbench。
2. **先做公平性对照**：裸机 / 容器 + host 网络 / 容器 + bridge 网络，三组对比，否则数字没有结论价值。
3. **用并发梯度找拐点**，而不是只跑一个高并发点。
4. **定位到层再优化**：CPU 被 throttle、IO 饱和、锁竞争、SQL 全表扫描，四种现象的处置完全不同。

> 本地 `docs/` 此前未覆盖 MySQL 性能测试；本文内容来自互联网资料与 GitHub 项目实践整理。

---

## 2. 测试分层模型

| 层级 | 测试目标 | 主要工具 | 输出 |
|------|----------|----------|------|
| 1. 存储层 | 容器可用磁盘的 IOPS、吞吐、延迟基线 | `fio` | 裸盘基准值 |
| 2. 容器层 | CPU 限流、内存 OOM/swap、IO 限速、网络模式开销 | `docker stats`、cgroup 文件、cAdvisor、`iostat`、`pidstat` | 瓶颈层判定 |
| 3. 数据库层 | 单 SQL、索引、锁、buffer pool 命中率 | `performance_schema`、慢查询日志、`EXPLAIN ANALYZE`、`pt-query-digest` | 具体慢点 |
| 4. 业务负载层 | 并发下的 TPS / QPS / 延迟分位 | `sysbench`、`go-tpc`、`HammerDB`、`tpcc-mysql`、`mysqlslap` | 容量拐点与吞吐曲线 |

只测第 4 层得到的是数字，不是诊断结论。

---

## 3. 前置：容器化的 5 项公平性检查

网上大量「Docker 跑 MySQL 掉 30% 性能」的结论，来自测试方法不公平。压测前必须逐项确认：

### 3.1 网络模式

- bridge + NAT 端口映射会显著抬高延迟。
- 压测端与 MySQL 应处于**同一自定义 bridge 网络**，或用 `--network host`。
- 压测端连接**服务名 / 容器 IP**，禁止在压测容器内连 `127.0.0.1`（那是压测容器自己）。
- Unix socket 与 TCP 的差异本身就有约 20% 级别的量级差，对比时连接方式必须一致。

### 3.2 存储位置与文件系统

- `overlay2` 存在写放大，数据目录应使用 **named volume** 或 **host bind mount**。
- 宿主机文件系统优先 XFS；挂载加 `noatime`。
- **macOS 特例**：Docker Desktop 下 bind mount 到 macOS 宿主机路径走 virtiofs/osxfs，性能极差。**在 macOS 上压测必须使用 named volume（位于 Linux VM 内）**，否则测的是文件共享层而不是 MySQL。同理，macOS 上的绝对性能数字不能代表 Linux 生产环境。
- Windows（Docker Desktop）同理，数据目录应放在 WSL2 文件系统内，不要放在 `C:\` 挂载路径下。

### 3.3 资源限额

```bash
docker run ... --cpus=4 -m 8g --memory-swap=8g ...
```

- 压测必须固定 `--cpus` 与 `-m`，否则不同轮次之间不可比。
- `--memory-swap` 与 `-m` 设为相同值 = 禁用 swap，避免内存压力下性能「死亡螺旋」。
- `innodb_buffer_pool_size` 按**容器内存限额**计算（60%–75%），不能按宿主机内存算。

### 3.4 压测端与被测端隔离

- 压测工具不要和 MySQL 跑在同一容器。
- 尽量不在同一台机器的同一 cgroup 内，避免 CPU 互相争抢污染结果。

### 3.5 数据与轮次一致性

- 每轮使用**相同数据集规模、相同表数量、相同 MySQL 配置**。
- 每轮先 warm-up，正式结果跑 3 次取稳定值，丢弃第一次（冷缓存）。
- 记录完整环境信息：镜像 tag、CPU/内存限额、存储方式、网络模式、MySQL 参数、数据集大小。

---

## 4. 容器层瓶颈定位

这是容器化部署最容易被忽略、也最常见的一层。

### 4.1 采集命令

```bash
# 容器资源使用（注意：BlockIO 是累计值，不是实时 IOPS）
docker stats --no-stream

# 容器资源限额
docker inspect <container> --format '{{json .HostConfig.Resources}}'

# cgroup v2（容器内查看，文件已按 cgroup namespace 隔离）
cat /sys/fs/cgroup/cpu.stat         # nr_throttled / throttled_usec
cat /sys/fs/cgroup/cpu.max          # CPU 配额
cat /sys/fs/cgroup/memory.current
cat /sys/fs/cgroup/memory.max
cat /sys/fs/cgroup/memory.events    # oom / oom_kill 计数
cat /sys/fs/cgroup/io.stat
cat /sys/fs/cgroup/io.max           # IO 限速

# 宿主机侧磁盘真实压力
iostat -x 1                         # %util、await、aqu-sz、w_await
pidstat -d 1                        # 定位具体进程
```

cgroup v1 环境对应路径为 `/sys/fs/cgroup/cpu/`、`/sys/fs/cgroup/memory/`、`/sys/fs/cgroup/blkio/`。

### 4.2 判读规则

| 现象 | 结论 | 处置 |
|------|------|------|
| `cpu.stat` 中 `nr_throttled` 持续增长，`docker stats` CPU 接近 limit | CPU 限额瓶颈 | 提高 `--cpus`、降低并发、检查是否有无谓的忙等 |
| `iowait` 高、`await` 高、`%util` 接近 100 | 存储瓶颈 | 换 named volume / bind mount、换 NVMe、调 `innodb_io_capacity`、设 `innodb_flush_method=O_DIRECT` |
| `memory.events` 出现 `oom_kill` | 内存限额瓶颈 | 缩小 buffer pool 或放宽 `-m`；确认 swap 已禁用 |
| CPU、IO 均不高，但 TPS 上不去、延迟随并发线性上升 | 锁竞争 / 连接管理 | 查 `Threads_running`、`sys.innodb_lock_waits`、`Threads_created` |
| `Threads_created` 持续增长 | 连接建立开销 | 使用连接池，调大 `thread_cache_size` |
| 容器启动报 AIO 相关错误 | 原生 AIO 不可用 | 检查宿主机 `fs.aio-max-nr`；必要时 `innodb_use_native_aio=0` 对照验证 |

### 4.3 容器化常见 MySQL 参数

| 参数 | 说明 | 注意 |
|------|------|------|
| `innodb_buffer_pool_size` | 按容器内存限额计算，60%–75% | 限额低于 2G 时容器化 MySQL 表现会很差 |
| `innodb_flush_method` | 建议 `O_DIRECT` | 避免双重缓存 |
| `innodb_io_capacity` | 按实际磁盘能力设置 | 云盘 / 虚拟盘常被高估 |
| `innodb_use_native_aio` | 容器内受宿主机限制 | 出问题时可关闭做对照 |
| `max_connections` / `thread_cache_size` | 与业务连接池匹配 | `Threads_created` 异常增长说明不匹配 |
| `innodb_flush_log_at_trx_commit=2`、`sync_binlog=0` | **仅压测环境可用** | 会牺牲持久性，**禁止用于生产** |
| `performance_schema` | 默认开启，有固定开销 | 做纯上限压测时可关闭；但观测时建议保留 |

---

## 5. 数据库性能工具选型

| 工具 | 适用场景 | 特点 |
|------|----------|------|
| [sysbench](https://github.com/akopytov/sysbench) | 通用 OLTP 基准、调参对比 | 首选；轻量、Lua 可扩展、输出延迟分位 |
| [go-tpc](https://github.com/pingcap/go-tpc) | TPC-C / TPC-H 语义 | Go 单二进制，易复现 TPCC |
| [HammerDB](https://github.com/TPC-Council/HammerDB) | 跨数据库对比、GUI 报告 | TPROC-C / TPROC-H，存储过程实现 |
| [tpcc-mysql](https://github.com/Percona-Lab/tpcc-mysql) | 订单 / 电商类 OLTP | 更贴近真实事务与一致性场景 |
| `mysqlslap` | 快速冒烟 | MySQL 自带，零额外依赖 |
| [Percona PMM](https://github.com/percona/pmm/blob/main/docker-compose.yml) | 压测时同步观测 | 官方 compose 自带 MySQL + sysbench + 监控，可直接作为骨架 |

---

## 6. sysbench 标准执行流程

### 6.1 容器化写法

```bash
NET=<mysql 所在 docker 网络>
HOST=<mysql 服务名或容器 IP>

# 准备数据
docker run --rm --network "$NET" perconalab/sysbench \
  sysbench --db-driver=mysql --mysql-host="$HOST" --mysql-port=3306 \
    --mysql-user=sbtest --mysql-password='***' --mysql-db=sbtest \
    --tables=10 --table-size=1000000 \
    oltp_read_write prepare

# 正式压测
docker run --rm --network "$NET" perconalab/sysbench \
  sysbench --db-driver=mysql --mysql-host="$HOST" --mysql-port=3306 \
    --mysql-user=sbtest --mysql-password='***' --mysql-db=sbtest \
    --tables=10 --table-size=1000000 \
    --threads=64 --time=300 --report-interval=10 --rand-type=pareto \
    oltp_read_write run

# 清理
docker run --rm --network "$NET" perconalab/sysbench \
  sysbench --db-driver=mysql --mysql-host="$HOST" --mysql-port=3306 \
    --mysql-user=sbtest --mysql-password='***' --mysql-db=sbtest \
    --tables=10 --table-size=1000000 \
    oltp_read_write cleanup
```

Percona PMM 官方 compose 中的现成脚本与此一致（`--rate=200 --threads=64 --report-interval=10`），见 `dev/sysbench-ps.sh`。

### 6.2 找拐点的跑法

线程数按 `1 → 4 → 8 → 16 → 32 → 64 → 128` 递增，每个点跑 3–5 分钟，记录：

- TPS / QPS
- p95 / p99 延迟
- CPU、IO、`Threads_running`

画 **TPS / 延迟 vs 并发** 曲线。TPS 不再增长、p95/p99 开始陡升的并发点即容量拐点。在拐点处执行第 4 节的容器层排查，比跑满 64 线程更有诊断价值。

### 6.3 常用场景

| 场景 | Lua 脚本 |
|------|----------|
| 读写混合 | `oltp_read_write` |
| 只读 | `oltp_read_only` |
| 只写 | `oltp_write_only` |
| 点查 | `oltp_point_select` |
| 更新索引列 | `oltp_update_index` |

---

## 7. 数据库内部定位

### 7.1 关键 SQL

```sql
-- 当前压力
SHOW GLOBAL STATUS LIKE 'Threads_running';
SHOW GLOBAL STATUS LIKE 'Threads_connected';
SHOW GLOBAL STATUS LIKE 'Threads_created';

-- buffer pool 命中率
SHOW GLOBAL STATUS LIKE 'Innodb_buffer_pool_read%';

-- 锁等待 / 死锁
SELECT * FROM sys.innodb_lock_waits;
SHOW ENGINE INNODB STATUS\G

-- 最耗时的 SQL 汇总
SELECT DIGEST_TEXT,
       COUNT_STAR,
       AVG_TIMER_WAIT/1e9 AS avg_ms,
       SUM_ROWS_EXAMINED
FROM performance_schema.events_statements_summary_by_digest
ORDER BY SUM_TIMER_WAIT DESC
LIMIT 20;
```

### 7.2 慢查询分析

```sql
SET GLOBAL slow_query_log = ON;
SET GLOBAL long_query_time = 0.1;
```

```bash
pt-query-digest /var/lib/mysql/slow.log
```

单条 SQL 使用 `EXPLAIN ANALYZE` 确认索引命中与扫描行数。

### 7.3 指标与压测阶段对齐

使用 PMM 或 `mysqld_exporter` + Grafana，将 QPS、连接数、buffer pool、InnoDB 行操作、锁等待画到同一条时间轴上，并与压测的并发梯度时间点对齐。否则事后无法还原「哪个指标先变化」。

---

## 8. 推荐执行顺序

1. **存储基线**：用 `fio` 测容器实际可用盘的 IOPS/吞吐/延迟，确认存储不是先天短板。
2. **网络对照**：固定资源，分别用 host 网络与 bridge 网络跑小负载，量化网络模式差异。
3. **并发梯度**：用 `sysbench` 跑梯度，找到容量拐点。
4. **分层排查**：在拐点并发下执行第 4 节（容器层）+ 第 7 节（数据库层）排查，定位到具体层。
5. **单变量优化**：每轮只改一项（限额 / 存储 / 参数 / 索引），重跑同一梯度，对比曲线。
6. **固化报告**：环境、配置、数据集、并发梯度、TPS/QPS/p95/p99、瓶颈证据、优化前后对比。

---

## 9. 测试报告应包含的最小信息

| 类别 | 内容 |
|------|------|
| 环境 | 宿主机规格、OS、Docker / K8s 版本、cgroup 版本、存储驱动、文件系统 |
| 容器 | 镜像 tag、`--cpus`、`-m`、`--memory-swap`、网络模式、卷类型 |
| MySQL | 版本、关键参数（buffer pool、flush、io_capacity、max_connections） |
| 数据 | 表数量、每表行数、总数据量、字符集 |
| 负载 | 工具与版本、Lua 场景、并发梯度、每点时长、warm-up 策略 |
| 结果 | TPS/QPS、p50/p95/p99、错误率、CPU/IO/内存曲线 |
| 瓶颈证据 | cgroup 计数器、`iostat`、`SHOW ENGINE INNODB STATUS`、慢查询 Top N |
| 对照 | 裸机 vs 容器、host 网络 vs bridge、不同卷类型的差异 |

---

## 10. 参考资料

- [sysbench](https://github.com/akopytov/sysbench)
- [Percona PMM docker-compose（MySQL + sysbench + 监控）](https://github.com/percona/pmm/blob/main/docker-compose.yml)
- [Percona PMM sysbench 脚本](https://github.com/percona/pmm/blob/main/dev/sysbench-ps.sh)
- [go-tpc](https://github.com/pingcap/go-tpc)
- [HammerDB](https://github.com/TPC-Council/HammerDB)
- [tpcc-mysql](https://github.com/Percona-Lab/tpcc-mysql)
- [docker-mysql-proxysql（含自动 benchmark 脚本）](https://github.com/pondix/docker-mysql-proxysql)
- [实测：MySQL 跑在 Docker 里会损失多少性能？](https://www.cnblogs.com/tuyile006/p/18816393)
- [MySQL 运行在 Docker 容器中会损失多少性能（阿里云）](https://developer.aliyun.com/article/1579530)
- [如何解决 MySQL 在容器化部署环境下的 I/O 调度瓶颈](https://www.php.cn/faq/2641244.html)
- [Docker 容器磁盘 IO 被限速排查](https://idc129.net/newsview?id=5620&language=english)
