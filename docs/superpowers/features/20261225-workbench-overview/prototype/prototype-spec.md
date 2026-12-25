# 工作台概览规格

> 日期：2026-12-25
> 版本：v0.1

### 变更记录

| 版本 | 日期 | 变更说明 |
|------|------|----------|
| v0.1 | 2026-12-25 | 初版：工作台概览规格 |

---

P01 /workbench，顶栏 56，分类栏 52，主区与账号栏约 3:1。使用全局主题、Card、Input、Button、StatusIcon、Dialog。点击事项打开 O01，产品经 hash 模拟跳转。ASSUMPTION：本页搜索上限 80、角色与示例统计仅演示。

- AC-01 default — 显示七个可用产品、六条最近访问和个人事项
- AC-02 category — 效率工具筛出三项
- AC-03 search — PDF 命中两项
- AC-04 empty — 无最近访问及事项，提供产品入口
- AC-05 loading — 显示加载提示
- AC-06 error — 业务失败可重试
- AC-07 network — 网络失败可重试
- AC-08 permission — 普通成员不可见工作流
- AC-09 invalid — 搜索超过 80 字提示并可清空
- AC-10 dense — 长列表可滚动
- AC-11 long — 超长标题截断
- AC-12 dark — 暗色可读
- AC-13 detail — 事项详情可关闭
- AC-14 destination — 产品可返回概览
- AC-15 missing — 搜索无结果可清除
