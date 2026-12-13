# 工作项引擎实验复核附录

版本 v1.0 · 2026-12-13 · [评估](design.md) · [验证清单](test-cases.md)

### 变更记录

| 版本 | 日期 | 变更说明 |
|---|---|---|
| v1.0 | 2026-12-13 | 收录 f337decb 的独立实验步骤、探针、SQL 与输出 |

## 如何使用

下文只包含合成数据。将需要复现的代码块按标题保存到独立临时目录，文件名使用标题中的英文部分，E 指向该目录。附录中的实验代码不参与项目构建与数据库迁移。probe.log 仅保留 MyBatis SQL 模板及业务输出，test.log 为测试统计摘要。

## 实验复现

**只使用新建、可丢弃的本机 MySQL 实例。** SQL 有建表、造数、索引增删和统计操作，不要接入现有环境。Java 探针也会临时修改工作流、项目类型方案和工作项并在结束时回滚，自增 ID 可能消耗。不要与其他写入并发运行。不要在仓库迁移目录放入以下脚本。

1. 以固定提交的独立工作区为当前目录。JDK 21、Maven 3.9.9、Python 3、MySQL 8.4.13（127.0.0.1:33662，仅本机，缓冲池 128 MiB）。新建空 schema pmreview，使用只获该库权限的实验用户。将 E 设为解压后 evidence 的绝对路径。LAB_USER 和 LAB_PASSWORD 由本地环境提供。命令以 Bash 为例。
2. 运行测试。若环境限制 Mockito 自挂载，在测试前将 org.mockito:mockito-core:5.17.0 放入本地 Maven 仓库，给 mvn 额外添加 `-DargLine="-javaagent:$MOCK"`。本次测试用了该参数。
3. 安装实验所需的额外依赖。pm-core 自身不含 server 的分页依赖。以下复现实验不运行全套 Spring 宿主。MySQL 客户端按提示输入同一实验用户口令。

```bash
set -euo pipefail
: "${E:?set the evidence directory}" "${LAB_USER:?set lab user}" "${LAB_PASSWORD?set lab password}"
mvn -B -ntp -pl backend/pm-core -am test
TMP=$(mktemp -d)
mkdir -p "$TMP/lib"
for dep in com.baomidou:mybatis-plus-jsqlparser:3.5.17 com.baomidou:mybatis-plus-jsqlparser-common:3.5.17 com.github.jsqlparser:jsqlparser:5.2 com.mysql:mysql-connector-j:9.3.0
do
  mvn -N -B -ntp org.apache.maven.plugins:maven-dependency-plugin:3.8.1:copy "-Dartifact=$dep" "-DoutputDirectory=$TMP/lib"
done
CP=$(python3 - <<'PY'
import glob,xml.etree.ElementTree as ET
root=ET.parse(glob.glob('backend/pm-core/target/surefire-reports/TEST-*.xml')[0])
print(root.find(".//property[@name='java.class.path']").get("value"))
PY
)
MOCK=$(printf '%s' "$CP" | tr ':' '\n' | grep '/mockito-core-.*jar$')
javac -proc:none -cp "$CP:$TMP/lib/*" -d "$TMP" "$E/Probe.java"
DB=(mysql -h127.0.0.1 -P33662 -u"$LAB_USER" -p -B -N --raw pmreview)
M=backend/db-migration/src/main/resources/db/migration
cat "$M"/V1__*.sql "$M"/V2__*.sql "$M"/V3__*.sql "$E/seed.sql" > "$TMP/setup.sql"
"${DB[@]}" < "$TMP/setup.sql"
java -javaagent:"$MOCK" -cp "$TMP:$TMP/lib/*:$CP" Probe > "$TMP/probe-full.log"
"${DB[@]}" < "$E/metadata.sql"
"${DB[@]}" < "$E/check.sql"
"${DB[@]}" < "$E/bench.sql" > "$TMP/bench.out"
"${DB[@]}" < "$E/preflight.sql"
(cd "$TMP" && python3 "$E/summarize.py")
```

时间和 ID 会变化，核对核心输出即可。预期观察到 Export matched=80000, loaded=200，Excel 的数据行数 200，tech_debt 插件为空，创建 open，流转 in_progress，版本从 0 到 1，旧对象保存后版本为 2 且评估值退回。SQL 校验交集为 50。preflight.sql 在副本上只读扫描，可输出没有初始化序列或未显式绑定类型的项目；这两个提示是本次造数方式的预期结果。隔离库只用 SQL 顺序执行模拟最终结构，正式上线还要跑 Flyway 与发布任务。

## 复现文件与输出

每节可单独展开。bench.out 较长，包含每个查询的 6 次执行计划。

### results.csv

<details>
<summary>展开 results.csv</summary>

```csv
query,ms_median_last5,root_rows
page,0.101,50
count,130.0,1
stable,0.135,50
deep,109.0,50
seek,0.129,50
custom,202.0,1
json_sort,262.0,50
board,93.9,20000
board50,0.422,50
activity,0.0815,50
act_count,0.148,1
no_type,185.0,50
after_board50,0.109,50
after_no_type,0.157,50
projected,2.56,1
```

</details>

### check.log

<details>
<summary>展开 check.log</summary>

```text
post-rollback items / custom type / activities	100000	0	100000
deep / cursor / overlap	50	50	50
bug critical	792
metadata indexes	pm_field_definition	ix_pm_field_scope	project_id,del_flag,sort_order,id
metadata indexes	pm_field_option	ix_pm_option_order	field_id,sort_order,id
metadata indexes	pm_status_definition	ix_pm_flow_scope	project_id,type_code,sort_order,id
metadata indexes	pm_work_item_link	ix_pm_link_from	source_id,target_id
metadata indexes	pm_work_item_link	ix_pm_link_to	target_id,source_id
pm tables	17
```

</details>

### test.log

<details>
<summary>展开 test.log</summary>

```text
[INFO] Tests run: 2, Failures: 0, Errors: 0, Skipped: 0, Time elapsed: 0.779 s -- in com.hfwas.devops.pm.workitem.io.WorkItemIoValueCodecTest
[INFO] Tests run: 9, Failures: 0, Errors: 0, Skipped: 0, Time elapsed: 0.583 s -- in com.hfwas.devops.pm.workitem.service.WorkItemFieldUpdateServiceTest
[INFO] Tests run: 2, Failures: 0, Errors: 0, Skipped: 0, Time elapsed: 0.007 s -- in com.hfwas.devops.pm.workitem.service.TransitionConditionEvaluatorTest
[INFO] Tests run: 6, Failures: 0, Errors: 0, Skipped: 0, Time elapsed: 0.121 s -- in com.hfwas.devops.pm.workitem.service.BatchActionConfigServiceTest
[INFO] Tests run: 2, Failures: 0, Errors: 0, Skipped: 0, Time elapsed: 0.094 s -- in com.hfwas.devops.pm.workitem.service.WorkItemActivityServiceTest
[INFO] Tests run: 8, Failures: 0, Errors: 0, Skipped: 0, Time elapsed: 0.094 s -- in com.hfwas.devops.pm.workitem.service.WorkItemBatchServiceTest
[INFO] Tests run: 2, Failures: 0, Errors: 0, Skipped: 0, Time elapsed: 0.097 s -- in com.hfwas.devops.pm.workitem.service.WorkItemServiceTest
[INFO] Tests run: 7, Failures: 0, Errors: 0, Skipped: 0, Time elapsed: 0.023 s -- in com.hfwas.devops.pm.query.engine.FieldResolverTest
[INFO] Tests run: 7, Failures: 0, Errors: 0, Skipped: 0, Time elapsed: 0.049 s -- in com.hfwas.devops.pm.query.engine.QueryEngineTest
[INFO] Tests run: 1, Failures: 0, Errors: 0, Skipped: 0, Time elapsed: 0.117 s -- in com.hfwas.devops.pm.meta.ProjectIssueTypeServiceTest
[INFO] Tests run: 4, Failures: 0, Errors: 0, Skipped: 0, Time elapsed: 0.056 s -- in com.hfwas.devops.pm.meta.PmMetaServiceTest
[INFO] Tests run: 1, Failures: 0, Errors: 0, Skipped: 0, Time elapsed: 0.040 s -- in com.hfwas.devops.pm.field.service.FieldLayoutServiceTest
[INFO] Tests run: 2, Failures: 0, Errors: 0, Skipped: 0, Time elapsed: 0.093 s -- in com.hfwas.devops.pm.project.service.ProjectServiceTest
[INFO] Tests run: 4, Failures: 0, Errors: 0, Skipped: 0, Time elapsed: 0.012 s -- in com.hfwas.devops.pm.project.service.ProjectAccessGuardTest
[INFO] Tests run: 57, Failures: 0, Errors: 0, Skipped: 0
[INFO] pm-core ............................................ SUCCESS [  3.203 s]
[INFO] BUILD SUCCESS
[INFO] Total time:  4.007 s
```

</details>

### probe.log

<details>
<summary>展开 probe.log</summary>

```text
==>  Preparing: SELECT id,project_id,scope,field_key,field_name,field_type,config,applicable_types,required_flag,sort_order,system_flag,batch_editable,batch_order,create_time,update_time,del_flag FROM pm_field_definition WHERE del_flag=0 AND (project_id IS NOT NULL AND del_flag = ?) ORDER BY sort_order ASC
==>  Preparing: SELECT id,project_id,type_code,layout_config,create_time,update_time FROM pm_type_field_layout WHERE (project_id = ? AND type_code = ?)
==>  Preparing: SELECT COUNT(*) AS total FROM pm_work_item WHERE del_flag = 0 AND (project_id = ? AND type_code = ?)
==>  Preparing: SELECT id,project_id,item_no,type_code,title,description,status,priority,assignee_id,reporter_id,parent_id,module_id,sprint_id,end_time,custom_fields,create_by,update_by,create_time,update_time,version,del_flag FROM pm_work_item WHERE del_flag=0 AND (project_id = ? AND type_code = ?) ORDER BY create_time DESC LIMIT ?
==>  Preparing: SELECT id,project_id,scope,field_key,field_name,field_type,config,applicable_types,required_flag,sort_order,system_flag,batch_editable,batch_order,create_time,update_time,del_flag FROM pm_field_definition WHERE del_flag=0 AND (project_id IS NOT NULL AND del_flag = ?) ORDER BY sort_order ASC
==>  Preparing: SELECT id,project_id,type_code,layout_config,create_time,update_time FROM pm_type_field_layout WHERE (project_id = ? AND type_code = ?)
==>  Preparing: SELECT COUNT(*) AS total FROM pm_work_item WHERE del_flag = 0 AND (project_id = ? AND type_code = ?)
==>  Preparing: SELECT id,project_id,item_no,type_code,title,description,status,priority,assignee_id,reporter_id,parent_id,module_id,sprint_id,end_time,custom_fields,create_by,update_by,create_time,update_time,version,del_flag FROM pm_work_item WHERE del_flag=0 AND (project_id = ? AND type_code = ?) ORDER BY create_time DESC LIMIT ?
==>  Preparing: SELECT id,tenant_id,code,name,description,settings,create_by,update_by,create_time,update_time,del_flag FROM pm_project WHERE id=? AND del_flag=0
Export matched=80000, loaded=200
==>  Preparing: SELECT id,project_id,scope,field_key,field_name,field_type,config,applicable_types,required_flag,sort_order,system_flag,batch_editable,batch_order,create_time,update_time,del_flag FROM pm_field_definition WHERE del_flag=0 AND (project_id IS NOT NULL AND del_flag = ?) ORDER BY sort_order ASC
==>  Preparing: SELECT id,project_id,type_code,layout_config,create_time,update_time FROM pm_type_field_layout WHERE (project_id = ? AND type_code = ?)
==>  Preparing: SELECT id,project_id,scope,field_key,field_name,field_type,config,applicable_types,required_flag,sort_order,system_flag,batch_editable,batch_order,create_time,update_time,del_flag FROM pm_field_definition WHERE del_flag=0 AND (project_id IS NOT NULL AND del_flag = ?) ORDER BY sort_order ASC
==>  Preparing: SELECT id,project_id,type_code,layout_config,create_time,update_time FROM pm_type_field_layout WHERE (project_id = ? AND type_code = ?)
==>  Preparing: SELECT COUNT(*) AS total FROM pm_work_item WHERE del_flag = 0 AND (project_id = ? AND type_code = ?)
==>  Preparing: SELECT id,project_id,item_no,type_code,title,description,status,priority,assignee_id,reporter_id,parent_id,module_id,sprint_id,end_time,custom_fields,create_by,update_by,create_time,update_time,version,del_flag FROM pm_work_item WHERE del_flag=0 AND (project_id = ? AND type_code = ?) ORDER BY create_time DESC LIMIT ?
==>  Preparing: SELECT id,tenant_id,code,name,description,settings,create_by,update_by,create_time,update_time,del_flag FROM pm_project WHERE id=? AND del_flag=0
==>  Preparing: SELECT id,project_id,scope,field_key,field_name,field_type,config,applicable_types,required_flag,sort_order,system_flag,batch_editable,batch_order,create_time,update_time,del_flag FROM pm_field_definition WHERE del_flag=0 AND (project_id IS NOT NULL AND del_flag = ?) ORDER BY sort_order ASC
==>  Preparing: SELECT id,project_id,type_code,layout_config,create_time,update_time FROM pm_type_field_layout WHERE (project_id = ? AND type_code = ?)
Excel data rows excl header=200
==>  Preparing: SELECT id,code,name,icon,color,sort_order,enabled,built_in,description,template_code FROM pm_work_item_type WHERE (code = ?)
==>  Preparing: SELECT id,code,name,icon,color,sort_order,enabled,built_in,description,template_code FROM pm_work_item_type WHERE (code = ?)
==>  Preparing: SELECT id,code,name,icon,color,sort_order,enabled,built_in,description,template_code FROM pm_work_item_type ORDER BY sort_order DESC LIMIT 1
==>  Preparing: INSERT INTO pm_work_item_type ( id, code, name, color, sort_order, enabled, built_in, template_code ) VALUES ( ?, ?, ?, ?, ?, ?, ?, ? )
==>  Preparing: DELETE FROM pm_status_definition WHERE (project_id IS NULL AND type_code = ?)
==>  Preparing: SELECT id,project_id,type_code,status_code,status_name,sort_order,is_initial,is_final,layout_x,layout_y,transitions FROM pm_status_definition WHERE (project_id IS NULL AND type_code = ? AND status_code <> ?) ORDER BY sort_order ASC
==>  Preparing: INSERT INTO pm_status_definition ( id, type_code, status_code, status_name, sort_order, is_initial, is_final, transitions ) VALUES ( ?, ?, ?, ?, ?, ?, ?, ? )
==>  Preparing: INSERT INTO pm_status_definition ( id, type_code, status_code, status_name, sort_order, is_initial, is_final, transitions ) VALUES ( ?, ?, ?, ?, ?, ?, ?, ? )
==>  Preparing: INSERT INTO pm_status_definition ( id, type_code, status_code, status_name, sort_order, is_initial, is_final, transitions ) VALUES ( ?, ?, ?, ?, ?, ?, ?, ? )
==>  Preparing: INSERT INTO pm_status_definition ( id, type_code, status_code, status_name, sort_order, is_initial, is_final, transitions ) VALUES ( ?, ?, ?, ?, ?, ?, ?, ? )
==>  Preparing: SELECT id,code,name,icon,color,sort_order,enabled,built_in,description,template_code FROM pm_work_item_type WHERE (code = ?)
==>  Preparing: SELECT id,code,name,icon,color,sort_order,enabled,built_in,description,template_code FROM pm_work_item_type WHERE (code = ?)
==>  Preparing: DELETE FROM pm_project_issue_type WHERE (project_id = ?)
==>  Preparing: INSERT INTO pm_project_issue_type ( project_id, type_code, sort_order ) VALUES ( ?, ?, ? )
==>  Preparing: INSERT INTO pm_project_issue_type ( project_id, type_code, sort_order ) VALUES ( ?, ?, ? )
==>  Preparing: INSERT INTO pm_field_definition ( id, project_id, field_key, field_name, field_type, applicable_types ) VALUES ( ?, ?, ?, ?, ?, ? )
==>  Preparing: SELECT id,project_id,type_code,sort_order FROM pm_project_issue_type WHERE (project_id = ?) ORDER BY sort_order ASC
==>  Preparing: SELECT id,code,name,icon,color,sort_order,enabled,built_in,description,template_code FROM pm_work_item_type WHERE (enabled = ?) ORDER BY sort_order ASC
==>  Preparing: SELECT type_code AS typeCode, COUNT(*) AS cnt FROM pm_work_item WHERE project_id = ? AND del_flag = 0 GROUP BY type_code
==>  Preparing: SELECT id,project_id,scope,field_key,field_name,field_type,config,applicable_types,required_flag,sort_order,system_flag,batch_editable,batch_order,create_time,update_time,del_flag FROM pm_field_definition WHERE del_flag=0 AND (project_id = ? AND del_flag = ?)
Type=tech_debt, plugin=Optional.empty, enabled=[task, tech_debt]
==>  Preparing: SELECT id,project_id,scope,field_key,field_name,field_type,config,applicable_types,required_flag,sort_order,system_flag,batch_editable,batch_order,create_time,update_time,del_flag FROM pm_field_definition WHERE del_flag=0 AND (project_id IS NOT NULL AND del_flag = ?) ORDER BY sort_order ASC
==>  Preparing: SELECT id,project_id,type_code,layout_config,create_time,update_time FROM pm_type_field_layout WHERE (project_id = ? AND type_code = ?)
==>  Preparing: SELECT id,code,name,icon,color,sort_order,enabled,built_in,description,template_code FROM pm_work_item_type WHERE (code = ?)
==>  Preparing: SELECT COUNT( * ) AS total FROM pm_project_issue_type WHERE (project_id = ?)
==>  Preparing: SELECT COUNT( * ) AS total FROM pm_project_issue_type WHERE (project_id = ? AND type_code = ?)
==>  Preparing: SELECT id,project_id,type_code,status_code,status_name,sort_order,is_initial,is_final,layout_x,layout_y,transitions FROM pm_status_definition WHERE (project_id = ? AND type_code = ? AND status_code <> ?) ORDER BY sort_order ASC
==>  Preparing: SELECT id,project_id,type_code,status_code,status_name,sort_order,is_initial,is_final,layout_x,layout_y,transitions FROM pm_status_definition WHERE (project_id IS NULL AND type_code = ? AND status_code <> ?) ORDER BY sort_order ASC
==>  Preparing: SELECT project_id, next_item_no FROM pm_project_sequence WHERE project_id = ? FOR UPDATE
==>  Preparing: SELECT id,project_id,item_no,type_code,title,description,status,priority,assignee_id,reporter_id,parent_id,module_id,sprint_id,end_time,custom_fields,create_by,update_by,create_time,update_time,version,del_flag FROM pm_work_item WHERE del_flag=0 AND (project_id = ? AND item_no IS NOT NULL) ORDER BY item_no DESC LIMIT 1
==>  Preparing: INSERT INTO pm_project_sequence ( project_id, next_item_no ) VALUES ( ?, ? )
==>  Preparing: UPDATE pm_project_sequence SET next_item_no=? WHERE project_id=?
==>  Preparing: INSERT INTO pm_work_item ( project_id, item_no, type_code, title, status, custom_fields, create_by, update_by, create_time, update_time, version ) VALUES ( ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ? )
==>  Preparing: INSERT INTO pm_work_item_activity ( id, work_item_id, event_type, actor_id, actor_name, field_name, create_time ) VALUES ( ?, ?, ?, ?, ?, ?, ? )
==>  Preparing: SELECT id,tenant_id,code,name,description,settings,create_by,update_by,create_time,update_time,del_flag FROM pm_project WHERE id=? AND del_flag=0
==>  Preparing: SELECT id,project_id,item_no,type_code,title,description,status,priority,assignee_id,reporter_id,parent_id,module_id,sprint_id,end_time,custom_fields,create_by,update_by,create_time,update_time,version,del_flag FROM pm_work_item WHERE id=? AND del_flag=0
==>  Preparing: SELECT id,tenant_id,code,name,description,settings,create_by,update_by,create_time,update_time,del_flag FROM pm_project WHERE id=? AND del_flag=0
Created=PmWorkItem(id=100008, projectId=71001, itemNo=100001, typeCode=tech_debt, title=replace legacy adapter, description=null, status=open, priority=medium, assigneeId=null, reporterId=null, parentId=null, moduleId=null, sprintId=null, endTime=null, customFields={cost_note=half_day}, createBy=null, updateBy=null, createTime=null, updateTime=null, version=0, delFlag=0, itemKey=PMX-100001)
==>  Preparing: SELECT id,project_id,type_code,status_code,status_name,sort_order,is_initial,is_final,layout_x,layout_y,transitions FROM pm_status_definition WHERE (project_id = ? AND type_code = ? AND status_code <> ?) ORDER BY sort_order ASC
==>  Preparing: SELECT id,project_id,type_code,status_code,status_name,sort_order,is_initial,is_final,layout_x,layout_y,transitions FROM pm_status_definition WHERE (project_id IS NULL AND type_code = ? AND status_code <> ?) ORDER BY sort_order ASC
==>  Preparing: SELECT id,project_id,item_no,type_code,title,description,status,priority,assignee_id,reporter_id,parent_id,module_id,sprint_id,end_time,custom_fields,create_by,update_by,create_time,update_time,version,del_flag FROM pm_work_item WHERE id=? AND del_flag=0
==>  Preparing: SELECT id,project_id,type_code,status_code,status_name,sort_order,is_initial,is_final,layout_x,layout_y,transitions FROM pm_status_definition WHERE (project_id = ? AND type_code = ? AND status_code <> ?) ORDER BY sort_order ASC
==>  Preparing: SELECT id,project_id,type_code,status_code,status_name,sort_order,is_initial,is_final,layout_x,layout_y,transitions FROM pm_status_definition WHERE (project_id IS NULL AND type_code = ? AND status_code <> ?) ORDER BY sort_order ASC
==>  Preparing: SELECT id,project_id,type_code,status_code,status_name,sort_order,is_initial,is_final,layout_x,layout_y,transitions FROM pm_status_definition WHERE (project_id = ? AND type_code = ? AND status_code <> ?) ORDER BY sort_order ASC
==>  Preparing: SELECT id,project_id,type_code,status_code,status_name,sort_order,is_initial,is_final,layout_x,layout_y,transitions FROM pm_status_definition WHERE (project_id IS NULL AND type_code = ? AND status_code <> ?) ORDER BY sort_order ASC
==>  Preparing: SELECT id,project_id,type_code,status_code,status_name,sort_order,is_initial,is_final,layout_x,layout_y,transitions FROM pm_status_definition WHERE (project_id = ? AND type_code = ? AND status_code <> ?) ORDER BY sort_order ASC
==>  Preparing: SELECT id,project_id,type_code,status_code,status_name,sort_order,is_initial,is_final,layout_x,layout_y,transitions FROM pm_status_definition WHERE (project_id IS NULL AND type_code = ? AND status_code <> ?) ORDER BY sort_order ASC
==>  Preparing: SELECT id,project_id,scope,field_key,field_name,field_type,config,applicable_types,required_flag,sort_order,system_flag,batch_editable,batch_order,create_time,update_time,del_flag FROM pm_field_definition WHERE del_flag=0 AND (project_id IS NOT NULL AND del_flag = ?) ORDER BY sort_order ASC
==>  Preparing: SELECT id,project_id,type_code,layout_config,create_time,update_time FROM pm_type_field_layout WHERE (project_id = ? AND type_code = ?)
==>  Preparing: SELECT id,project_id,type_code,status_code,status_name,sort_order,is_initial,is_final,layout_x,layout_y,transitions FROM pm_status_definition WHERE (project_id = ? AND type_code = ? AND status_code <> ?) ORDER BY sort_order ASC
==>  Preparing: SELECT id,project_id,type_code,status_code,status_name,sort_order,is_initial,is_final,layout_x,layout_y,transitions FROM pm_status_definition WHERE (project_id IS NULL AND type_code = ? AND status_code <> ?) ORDER BY sort_order ASC
==>  Preparing: UPDATE pm_work_item SET version = version + 1 WHERE del_flag=0 AND (id = ? AND version = ? AND del_flag = ?)
==>  Preparing: UPDATE pm_work_item SET project_id=?, item_no=?, type_code=?, title=?, status=?, priority=?, custom_fields=?, update_by=?, update_time=?, version=? WHERE id=? AND del_flag=0
==>  Preparing: SELECT id,project_id,type_code,status_code,status_name,sort_order,is_initial,is_final,layout_x,layout_y,transitions FROM pm_status_definition WHERE (project_id = ? AND type_code = ? AND status_code <> ?) ORDER BY sort_order ASC
==>  Preparing: SELECT id,project_id,type_code,status_code,status_name,sort_order,is_initial,is_final,layout_x,layout_y,transitions FROM pm_status_definition WHERE (project_id IS NULL AND type_code = ? AND status_code <> ?) ORDER BY sort_order ASC
==>  Preparing: SELECT id,project_id,type_code,status_code,status_name,sort_order,is_initial,is_final,layout_x,layout_y,transitions FROM pm_status_definition WHERE (project_id = ? AND type_code = ? AND status_code <> ?) ORDER BY sort_order ASC
==>  Preparing: SELECT id,project_id,type_code,status_code,status_name,sort_order,is_initial,is_final,layout_x,layout_y,transitions FROM pm_status_definition WHERE (project_id IS NULL AND type_code = ? AND status_code <> ?) ORDER BY sort_order ASC
==>  Preparing: UPDATE pm_work_item SET project_id=?, item_no=?, type_code=?, title=?, status=?, priority=?, custom_fields=?, update_by=?, update_time=?, version=? WHERE id=? AND del_flag=0
==>  Preparing: SELECT id,tenant_id,code,name,description,settings,create_by,update_by,create_time,update_time,del_flag FROM pm_project WHERE id=? AND del_flag=0
==>  Preparing: INSERT INTO pm_work_item_activity ( id, work_item_id, batch_id, event_type, actor_id, actor_name, field_key, field_name, field_type, old_value, new_value, old_label, new_label, create_time ) VALUES ( ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ? )
==>  Preparing: SELECT id,project_id,type_code,status_code,status_name,sort_order,is_initial,is_final,layout_x,layout_y,transitions FROM pm_status_definition WHERE (project_id = ? AND type_code = ? AND status_code <> ?) ORDER BY sort_order ASC
==>  Preparing: SELECT id,project_id,type_code,status_code,status_name,sort_order,is_initial,is_final,layout_x,layout_y,transitions FROM pm_status_definition WHERE (project_id IS NULL AND type_code = ? AND status_code <> ?) ORDER BY sort_order ASC
==>  Preparing: SELECT id,project_id,type_code,status_code,status_name,sort_order,is_initial,is_final,layout_x,layout_y,transitions FROM pm_status_definition WHERE (project_id = ? AND type_code = ? AND status_code <> ?) ORDER BY sort_order ASC
==>  Preparing: SELECT id,project_id,type_code,status_code,status_name,sort_order,is_initial,is_final,layout_x,layout_y,transitions FROM pm_status_definition WHERE (project_id IS NULL AND type_code = ? AND status_code <> ?) ORDER BY sort_order ASC
==>  Preparing: INSERT INTO pm_work_item_activity ( id, work_item_id, batch_id, event_type, actor_id, actor_name, field_key, field_name, field_type, old_value, new_value, old_label, new_label, create_time ) VALUES ( ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ? )
==>  Preparing: SELECT id,project_id,item_no,type_code,title,description,status,priority,assignee_id,reporter_id,parent_id,module_id,sprint_id,end_time,custom_fields,create_by,update_by,create_time,update_time,version,del_flag FROM pm_work_item WHERE id=? AND del_flag=0
==>  Preparing: SELECT id,tenant_id,code,name,description,settings,create_by,update_by,create_time,update_time,del_flag FROM pm_project WHERE id=? AND del_flag=0
Transition=64783662-12ea-417e-be2c-c5d869944d09,after=PmWorkItem(id=100008, projectId=71001, itemNo=100001, typeCode=tech_debt, title=replace legacy adapter, description=null, status=in_progress, priority=medium, assigneeId=null, reporterId=null, parentId=null, moduleId=null, sprintId=null, endTime=null, customFields={cost_note=one_day, undefined_key=transition}, createBy=null, updateBy=null, createTime=null, updateTime=null, version=1, delFlag=0, itemKey=PMX-100001)
==>  Preparing: SELECT id,project_id,item_no,type_code,title,description,status,priority,assignee_id,reporter_id,parent_id,module_id,sprint_id,end_time,custom_fields,create_by,update_by,create_time,update_time,version,del_flag FROM pm_work_item WHERE id=? AND del_flag=0
==>  Preparing: SELECT id,work_item_id,batch_id,event_type,actor_id,actor_name,field_key,field_name,field_type,old_value,new_value,old_label,new_label,extra_json,create_time FROM pm_work_item_activity WHERE (work_item_id = ?) ORDER BY create_time DESC,id DESC
Activities=3
Export resolved size=200
probe snapshot: attempting stale save after status transition, same status supplied for edit
==>  Preparing: SELECT id,project_id,item_no,type_code,title,description,status,priority,assignee_id,reporter_id,parent_id,module_id,sprint_id,end_time,custom_fields,create_by,update_by,create_time,update_time,version,del_flag FROM pm_work_item WHERE id=? AND del_flag=0
==>  Preparing: SELECT id,project_id,scope,field_key,field_name,field_type,config,applicable_types,required_flag,sort_order,system_flag,batch_editable,batch_order,create_time,update_time,del_flag FROM pm_field_definition WHERE del_flag=0 AND (project_id IS NOT NULL AND del_flag = ?) ORDER BY sort_order ASC
==>  Preparing: SELECT id,project_id,type_code,layout_config,create_time,update_time FROM pm_type_field_layout WHERE (project_id = ? AND type_code = ?)
==>  Preparing: UPDATE pm_work_item SET project_id=?, item_no=?, type_code=?, title=?, status=?, priority=?, custom_fields=?, update_by=?, update_time=?, version=? WHERE id=? AND del_flag=0
==>  Preparing: INSERT INTO pm_work_item_activity ( id, work_item_id, batch_id, event_type, actor_id, actor_name, field_key, field_name, field_type, old_value, new_value, old_label, new_label, create_time ) VALUES ( ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ? )
==>  Preparing: INSERT INTO pm_work_item_activity ( id, work_item_id, batch_id, event_type, actor_id, actor_name, field_key, field_name, field_type, old_value, new_value, old_label, new_label, create_time ) VALUES ( ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ? )
==>  Preparing: SELECT id,tenant_id,code,name,description,settings,create_by,update_by,create_time,update_time,del_flag FROM pm_project WHERE id=? AND del_flag=0
==>  Preparing: SELECT id,project_id,item_no,type_code,title,description,status,priority,assignee_id,reporter_id,parent_id,module_id,sprint_id,end_time,custom_fields,create_by,update_by,create_time,update_time,version,del_flag FROM pm_work_item WHERE id=? AND del_flag=0
==>  Preparing: SELECT id,tenant_id,code,name,description,settings,create_by,update_by,create_time,update_time,del_flag FROM pm_project WHERE id=? AND del_flag=0
After stale=PmWorkItem(id=100008, projectId=71001, itemNo=100001, typeCode=tech_debt, title=edit stale, description=null, status=in_progress, priority=medium, assigneeId=null, reporterId=null, parentId=null, moduleId=null, sprintId=null, endTime=null, customFields={cost_note=half_day}, createBy=null, updateBy=null, createTime=null, updateTime=null, version=2, delFlag=0, itemKey=PMX-100001)
==>  Preparing: SELECT id,project_id,scope,field_key,field_name,field_type,config,applicable_types,required_flag,sort_order,system_flag,batch_editable,batch_order,create_time,update_time,del_flag FROM pm_field_definition WHERE del_flag=0 AND (project_id IS NOT NULL AND del_flag = ?) ORDER BY sort_order ASC
==>  Preparing: SELECT id,project_id,type_code,layout_config,create_time,update_time FROM pm_type_field_layout WHERE (project_id = ? AND type_code = ?)
==>  Preparing: SELECT id,code,name,icon,color,sort_order,enabled,built_in,description,template_code FROM pm_work_item_type WHERE (code = ?)
==>  Preparing: SELECT COUNT( * ) AS total FROM pm_project_issue_type WHERE (project_id = ?)
==>  Preparing: SELECT COUNT( * ) AS total FROM pm_project_issue_type WHERE (project_id = ? AND type_code = ?)
==>  Preparing: SELECT project_id, next_item_no FROM pm_project_sequence WHERE project_id = ? FOR UPDATE
==>  Preparing: UPDATE pm_project_sequence SET next_item_no=? WHERE project_id=?
==>  Preparing: INSERT INTO pm_work_item ( project_id, item_no, type_code, title, status, custom_fields, create_by, update_by, create_time, update_time, version ) VALUES ( ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ? )
==>  Preparing: INSERT INTO pm_work_item_activity ( id, work_item_id, event_type, actor_id, actor_name, field_name, create_time ) VALUES ( ?, ?, ?, ?, ?, ?, ? )
==>  Preparing: SELECT id,tenant_id,code,name,description,settings,create_by,update_by,create_time,update_time,del_flag FROM pm_project WHERE id=? AND del_flag=0
==>  Preparing: SELECT id,project_id,type_code,status_code,status_name,sort_order,is_initial,is_final,layout_x,layout_y,transitions FROM pm_status_definition WHERE (project_id = ? AND type_code = ? AND status_code <> ?) ORDER BY sort_order ASC
==>  Preparing: SELECT id,project_id,type_code,status_code,status_name,sort_order,is_initial,is_final,layout_x,layout_y,transitions FROM pm_status_definition WHERE (project_id IS NULL AND type_code = ? AND status_code <> ?) ORDER BY sort_order ASC
==>  Preparing: SELECT id,project_id,item_no,type_code,title,description,status,priority,assignee_id,reporter_id,parent_id,module_id,sprint_id,end_time,custom_fields,create_by,update_by,create_time,update_time,version,del_flag FROM pm_work_item WHERE id=? AND del_flag=0
==>  Preparing: SELECT id,tenant_id,code,name,description,settings,create_by,update_by,create_time,update_time,del_flag FROM pm_project WHERE id=? AND del_flag=0
Initial task configured=in_progress, stored=open
==>  Preparing: SELECT id,project_id,scope,field_key,field_name,field_type,config,applicable_types,required_flag,sort_order,system_flag,batch_editable,batch_order,create_time,update_time,del_flag FROM pm_field_definition WHERE del_flag=0 AND (project_id IS NOT NULL AND del_flag = ?) ORDER BY sort_order ASC
==>  Preparing: SELECT id,project_id,type_code,layout_config,create_time,update_time FROM pm_type_field_layout WHERE (project_id = ? AND type_code = ?)
==>  Preparing: SELECT id,code,name,icon,color,sort_order,enabled,built_in,description,template_code FROM pm_work_item_type WHERE (code = ?)
==>  Preparing: SELECT COUNT( * ) AS total FROM pm_project_issue_type WHERE (project_id = ?)
==>  Preparing: SELECT COUNT( * ) AS total FROM pm_project_issue_type WHERE (project_id = ? AND type_code = ?)
==>  Preparing: SELECT id,project_id,type_code,status_code,status_name,sort_order,is_initial,is_final,layout_x,layout_y,transitions FROM pm_status_definition WHERE (project_id = ? AND type_code = ? AND status_code <> ?) ORDER BY sort_order ASC
==>  Preparing: SELECT id,project_id,type_code,status_code,status_name,sort_order,is_initial,is_final,layout_x,layout_y,transitions FROM pm_status_definition WHERE (project_id IS NULL AND type_code = ? AND status_code <> ?) ORDER BY sort_order ASC
==>  Preparing: SELECT project_id, next_item_no FROM pm_project_sequence WHERE project_id = ? FOR UPDATE
==>  Preparing: UPDATE pm_project_sequence SET next_item_no=? WHERE project_id=?
==>  Preparing: INSERT INTO pm_work_item ( project_id, item_no, type_code, title, status, custom_fields, create_by, update_by, create_time, update_time, version ) VALUES ( ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ? )
==>  Preparing: INSERT INTO pm_work_item_activity ( id, work_item_id, event_type, actor_id, actor_name, field_name, create_time ) VALUES ( ?, ?, ?, ?, ?, ?, ? )
==>  Preparing: SELECT id,tenant_id,code,name,description,settings,create_by,update_by,create_time,update_time,del_flag FROM pm_project WHERE id=? AND del_flag=0
==>  Preparing: SELECT id,project_id,type_code,status_code,status_name,sort_order,is_initial,is_final,layout_x,layout_y,transitions FROM pm_status_definition WHERE (project_id = ? AND type_code = ? AND status_code <> ?) ORDER BY sort_order ASC
==>  Preparing: SELECT id,project_id,type_code,status_code,status_name,sort_order,is_initial,is_final,layout_x,layout_y,transitions FROM pm_status_definition WHERE (project_id IS NULL AND type_code = ? AND status_code <> ?) ORDER BY sort_order ASC
==>  Preparing: SELECT id,project_id,item_no,type_code,title,description,status,priority,assignee_id,reporter_id,parent_id,module_id,sprint_id,end_time,custom_fields,create_by,update_by,create_time,update_time,version,del_flag FROM pm_work_item WHERE id=? AND del_flag=0
==>  Preparing: SELECT id,tenant_id,code,name,description,settings,create_by,update_by,create_time,update_time,del_flag FROM pm_project WHERE id=? AND del_flag=0
Initial tech_debt configured=in_progress, stored=in_progress
==>  Preparing: SELECT id,project_id,scope,field_key,field_name,field_type,config,applicable_types,required_flag,sort_order,system_flag,batch_editable,batch_order,create_time,update_time,del_flag FROM pm_field_definition WHERE del_flag=0 AND (project_id IS NOT NULL AND del_flag = ?) ORDER BY sort_order ASC
==>  Preparing: SELECT id,project_id,type_code,layout_config,create_time,update_time FROM pm_type_field_layout WHERE (project_id = ? AND type_code = ?)
==>  Preparing: SELECT id,code,name,icon,color,sort_order,enabled,built_in,description,template_code FROM pm_work_item_type WHERE (code = ?)
==>  Preparing: SELECT COUNT( * ) AS total FROM pm_project_issue_type WHERE (project_id = ?)
==>  Preparing: SELECT COUNT( * ) AS total FROM pm_project_issue_type WHERE (project_id = ? AND type_code = ?)
==>  Preparing: SELECT project_id, next_item_no FROM pm_project_sequence WHERE project_id = ? FOR UPDATE
==>  Preparing: UPDATE pm_project_sequence SET next_item_no=? WHERE project_id=?
==>  Preparing: INSERT INTO pm_work_item ( project_id, item_no, type_code, title, status, custom_fields, create_by, update_by, create_time, update_time, version ) VALUES ( ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ? )
==>  Preparing: INSERT INTO pm_work_item_activity ( id, work_item_id, event_type, actor_id, actor_name, field_name, create_time ) VALUES ( ?, ?, ?, ?, ?, ?, ? )
==>  Preparing: SELECT id,tenant_id,code,name,description,settings,create_by,update_by,create_time,update_time,del_flag FROM pm_project WHERE id=? AND del_flag=0
==>  Preparing: SELECT id,project_id,item_no,type_code,title,description,status,priority,assignee_id,reporter_id,parent_id,module_id,sprint_id,end_time,custom_fields,create_by,update_by,create_time,update_time,version,del_flag FROM pm_work_item WHERE id=? AND del_flag=0
==>  Preparing: SELECT id,tenant_id,code,name,description,settings,create_by,update_by,create_time,update_time,del_flag FROM pm_project WHERE id=? AND del_flag=0
Manual create status=closed
==>  Preparing: SELECT id,project_id,scope,field_key,field_name,field_type,config,applicable_types,required_flag,sort_order,system_flag,batch_editable,batch_order,create_time,update_time,del_flag FROM pm_field_definition WHERE del_flag=0 AND (project_id IS NOT NULL AND del_flag = ?) ORDER BY sort_order ASC
==>  Preparing: SELECT id,project_id,type_code,layout_config,create_time,update_time FROM pm_type_field_layout WHERE (project_id = ? AND type_code = ?)
==>  Preparing: SELECT id,code,name,icon,color,sort_order,enabled,built_in,description,template_code FROM pm_work_item_type WHERE (code = ?)
==>  Preparing: SELECT COUNT( * ) AS total FROM pm_project_issue_type WHERE (project_id = ?)
==>  Preparing: SELECT COUNT( * ) AS total FROM pm_project_issue_type WHERE (project_id = ? AND type_code = ?)
==>  Preparing: SELECT id,project_id,type_code,status_code,status_name,sort_order,is_initial,is_final,layout_x,layout_y,transitions FROM pm_status_definition WHERE (project_id = ? AND type_code = ? AND status_code <> ?) ORDER BY sort_order ASC
==>  Preparing: SELECT id,project_id,type_code,status_code,status_name,sort_order,is_initial,is_final,layout_x,layout_y,transitions FROM pm_status_definition WHERE (project_id IS NULL AND type_code = ? AND status_code <> ?) ORDER BY sort_order ASC
==>  Preparing: SELECT project_id, next_item_no FROM pm_project_sequence WHERE project_id = ? FOR UPDATE
==>  Preparing: UPDATE pm_project_sequence SET next_item_no=? WHERE project_id=?
==>  Preparing: INSERT INTO pm_work_item ( project_id, item_no, type_code, title, status, custom_fields, create_by, update_by, create_time, update_time, version ) VALUES ( ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ? )
==>  Preparing: INSERT INTO pm_work_item_activity ( id, work_item_id, event_type, actor_id, actor_name, field_name, create_time ) VALUES ( ?, ?, ?, ?, ?, ?, ? )
==>  Preparing: SELECT id,tenant_id,code,name,description,settings,create_by,update_by,create_time,update_time,del_flag FROM pm_project WHERE id=? AND del_flag=0
blank custom accepted=100012
```

</details>

### Probe.java

<details>
<summary>展开 Probe.java</summary>

```java
import java.util.*;
import com.baomidou.mybatisplus.core.*;
import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import org.apache.ibatis.session.*;
import org.apache.ibatis.mapping.Environment;
import org.apache.ibatis.transaction.jdbc.JdbcTransactionFactory;
import org.apache.ibatis.datasource.unpooled.UnpooledDataSource;
import com.hfwas.devops.pm.meta.*;
import com.hfwas.devops.pm.workitem.entity.*;
import com.hfwas.devops.pm.workitem.service.*;
import com.hfwas.devops.pm.field.service.*;
import com.hfwas.devops.pm.field.model.*;
import com.hfwas.devops.pm.field.engine.*;
import com.hfwas.devops.pm.field.spi.handler.*;
import com.hfwas.devops.pm.spi.registry.*;
import com.hfwas.devops.pm.spi.plugin.*;
import com.hfwas.devops.pm.query.model.*;
import com.hfwas.devops.user.context.*;
import static org.mockito.Mockito.*;
public class Probe {
 static Map<Class<?>,Object> map=new HashMap<>();
 static MybatisConfiguration c=new MybatisConfiguration();
 static SqlSession s;
 static <T>T get(Class<T> t) {
  if(map.containsKey(t)) return t.cast(map.get(t));
  Object o;
  try {
   if(BaseMapper.class.isAssignableFrom(t)){c.addMapper(t);o=s.getMapper(t);}
   else if(!t.getName().startsWith("com.hfwas.devops.pm.") || Set.of("ProjectService","ProjectAccessGuard","FieldOptionRemoteService").contains(t.getSimpleName()))o=mock(t);
   else {var cons=t.getConstructors()[0];o=cons.newInstance(Arrays.stream(cons.getParameterTypes()).map(k->get(k)).toArray());}
   map.put(t,o);return t.cast(o);
  }catch(Exception e){throw new RuntimeException(t.getName(),e);}
 }
 static PmWorkItem item(String type,String title) {
   var i=new PmWorkItem();i.setProjectId(71001L);i.setTypeCode(type);i.setTitle(title);i.setCustomFields(Map.of("cost_note","half_day","undefined_key","create"));return i;
 }
 public static void main(String[] args)throws Exception{
  var ds=new UnpooledDataSource("com.mysql.cj.jdbc.Driver","jdbc:mysql://127.0.0.1:33662/pmreview?useSSL=false&allowPublicKeyRetrieval=true",Objects.requireNonNull(System.getenv("LAB_USER")),Objects.requireNonNull(System.getenv("LAB_PASSWORD")));
  c.setLogImpl(org.apache.ibatis.logging.stdout.StdOutImpl.class);
  c.setEnvironment(new Environment("lab",new org.mybatis.spring.transaction.SpringManagedTransactionFactory(),ds));c.setMapUnderscoreToCamelCase(true); c.setLocalCacheScope(LocalCacheScope.STATEMENT);
  var tm=new org.springframework.jdbc.datasource.DataSourceTransactionManager(ds);var tx=tm.getTransaction(new org.springframework.transaction.support.DefaultTransactionDefinition());
  var mp=new com.baomidou.mybatisplus.extension.plugins.MybatisPlusInterceptor();
  mp.addInnerInterceptor(new com.baomidou.mybatisplus.extension.plugins.inner.PaginationInnerInterceptor(com.baomidou.mybatisplus.annotation.DbType.MYSQL));
  c.addInterceptor(mp);
  s=new MybatisSqlSessionFactoryBuilder().build(c).openSession(false);
  try{
   var user=get(CurrentUserAccessor.class);when(user.currentUserId()).thenReturn(2001L);when(user.currentTenantId()).thenReturn(1L);when(user.currentDisplayName()).thenReturn("Lee");
   map.put(FieldTypeRegistry.class,new FieldTypeRegistry(List.of(new TextFieldTypeHandler())));
   map.put(WorkItemTypeRegistry.class,new WorkItemTypeRegistry(List.of(new BugTypePlugin(),new RequirementTypePlugin(),new TaskTypePlugin(),new TestCaseTypePlugin())));
   var io=get(com.hfwas.devops.pm.workitem.io.WorkItemImportExportService.class);
   var m=io.getClass().getDeclaredMethod("loadExportItems",Long.class,String.class,List.class,QuerySpec.class);m.setAccessible(true);
   var request=new QuerySpec();request.setProjectId(71001L);request.setTypeCode("bug");
   var total=get(com.hfwas.devops.pm.query.engine.QueryEngine.class).execute(request,1L).getTotal();
   System.out.println("Export matched="+total+", loaded="+((List<?>)m.invoke(io,71001L,"bug",List.of(),request)).size());
   byte[] file=io.exportExcel(71001L,"bug",List.of(),new QuerySpec(),List.of("title"));
   try(var wb=org.apache.poi.ss.usermodel.WorkbookFactory.create(new java.io.ByteArrayInputStream(file))){
     System.out.println("Excel data rows excl header="+(wb.getSheetAt(0).getPhysicalNumberOfRows()-1));
   }
   var t=new PmWorkItemType();t.setCode("tech_debt");t.setName("技术债");t.setTemplateCode("task");
   get(PmMetaService.class).saveType(t);
   var p=get(ProjectIssueTypeService.class);p.saveScheme(71001L,List.of("task","tech_debt"));
   var d=new FieldDefinition();d.setProjectId(71001L);d.setFieldKey("cost_note");d.setFieldName("评估");d.setFieldType("TEXT");d.setApplicableTypes(List.of("tech_debt"));
   get(FieldDefinitionService.class).save(d,List.of());
   System.out.println("Type="+t.getCode()+", plugin="+get(WorkItemTypeRegistry.class).get("tech_debt")+", enabled="+p.listForProject(71001L).stream().map(PmWorkItemType::getCode).toList());
   var service=get(WorkItemService.class);
   var i=item("tech_debt","replace legacy adapter");long id=service.save(i);
   var first=service.getById(id);
   System.out.println("Created="+first);
   var status=get(StatusDefinitionService.class).getWorkflow(71001L,"tech_debt").getStatuses().stream().filter(x->x.getStatusCode().equals(first.getStatus())).findFirst().get();
   var tr=status.getTransitions().get(0);
   service.transitionWithVersion(id,tr.getId(),Map.of("cost_note","one_day","undefined_key","transition"),0L);
   var last=service.getById(id);
   System.out.println("Transition="+tr.getId()+",after="+last);
   if(last.getVersion()!=1 || !last.getStatus().equals(tr.getToStatus())||!"one_day".equals(last.getCustomFields().get("cost_note")))throw new AssertionError();
   System.out.println("Activities="+get(WorkItemActivityService.class).listByWorkItem(id).size());
   var q=new QuerySpec(); q.setPageSize(10000);System.out.println("Export resolved size="+q.resolvePageSize());
   System.out.println("probe snapshot: attempting stale save after status transition, same status supplied for edit");
   first.setStatus(last.getStatus());first.setTitle("edit stale");
   service.save(first);System.out.println("After stale="+service.getById(id));
   try(var st=s.getConnection().createStatement()){
    st.executeUpdate("UPDATE pm_status_definition SET is_initial=(status_code='in_progress') WHERE project_id IS NULL AND type_code IN ('tech_debt','task')");
   }
   for(String type:List.of("task","tech_debt")){
    var x=item(type,"test initial");long pk=service.save(x);
    System.out.println("Initial "+type+" configured="+get(StatusDefinitionService.class).initialStatus(71001L,type)+", stored="+service.getById(pk).getStatus());
   }
   var manual=item("tech_debt","test override");manual.setStatus("closed");System.out.println("Manual create status="+service.getById(service.save(manual)).getStatus());
   var blank=item("tech_debt"," ");System.out.println("blank custom accepted="+service.save(blank));
  } finally {s.close();tm.rollback(tx);}
 }
}
```

</details>

### seed.sql

<details>
<summary>展开 seed.sql</summary>

```sql
USE pmreview;
CREATE TABLE digits(n INT);
INSERT INTO digits VALUES(0),(1),(2),(3),(4),(5),(6),(7),(8),(9);
CREATE TEMPORARY TABLE seq(n INT PRIMARY KEY);
INSERT INTO seq SELECT 1+a.n+10*b.n+100*c.n+1000*d.n+10000*e.n FROM digits a,digits b,digits c,digits d,digits e;
DROP TABLE digits;
INSERT INTO pm_project(id,tenant_id,code,name) VALUES (71001,1,'PMX','lab');
INSERT INTO pm_work_item(id,project_id,item_no,type_code,title,description,status,custom_fields,create_time,update_time)
 SELECT n,71001,n,IF(n%5=0,'task','bug'),CONCAT('Item ',n),REPEAT('A',160),
 ELT(1+n%4,'open','in_progress','done','closed'),
 JSON_OBJECT('severity',IF(n%101=0,'critical','normal'),'points',n%19),
 DATE_ADD('2025-01-01', INTERVAL FLOOR(n/4) SECOND),DATE_ADD('2025-02-01',INTERVAL FLOOR(n/4) SECOND) FROM seq;
INSERT INTO pm_work_item_activity(id,work_item_id,batch_id,event_type,actor_name,field_key,new_value,create_time)
 SELECT n,1+FLOOR((n-1)/1000),CONCAT('b',FLOOR(n/3)),'field_change','dev','title',REPEAT('x',100),DATE_ADD('2025-01-01',INTERVAL FLOOR(n/10) SECOND) FROM seq;
ANALYZE TABLE pm_work_item, pm_work_item_activity;
```

</details>

### metadata.sql

<details>
<summary>展开 metadata.sql</summary>

```sql
USE pmreview;
ALTER TABLE pm_field_definition ADD INDEX ix_pm_field_scope (project_id,del_flag,sort_order,id), ALGORITHM=INPLACE, LOCK=NONE;
ALTER TABLE pm_status_definition ADD INDEX ix_pm_flow_scope (project_id,type_code,sort_order,id), ALGORITHM=INPLACE, LOCK=NONE;
ALTER TABLE pm_work_item_link ADD INDEX ix_pm_link_from (source_id,target_id), ADD INDEX ix_pm_link_to (target_id,source_id), ALGORITHM=INPLACE, LOCK=NONE;
ALTER TABLE pm_field_option ADD INDEX ix_pm_option_order (field_id,sort_order,id), ALGORITHM=INPLACE, LOCK=NONE;
```

</details>

### check.sql

<details>
<summary>展开 check.sql</summary>

```sql
USE pmreview;
SELECT 'post-rollback items / custom type / activities', (SELECT COUNT(*) FROM pm_work_item),(SELECT COUNT(*) FROM pm_work_item_type WHERE code='tech_debt'),(SELECT COUNT(*) FROM pm_work_item_activity);
WITH a AS (SELECT id FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0 ORDER BY create_time DESC,id DESC LIMIT 50 OFFSET 60000),
 b AS (SELECT id FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0 AND (create_time<'2025-01-01 01:44:10' OR (create_time='2025-01-01 01:44:10' AND id < 25001)) ORDER BY create_time DESC,id DESC LIMIT 50)
SELECT 'deep / cursor / overlap', (SELECT COUNT(*) FROM a), (SELECT COUNT(*) FROM b),COUNT(*) FROM a JOIN b USING(id);
SELECT 'bug critical', COUNT(*) FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0 AND JSON_UNQUOTE(JSON_EXTRACT(custom_fields,'$.severity'))='critical';
SELECT 'metadata indexes',table_name,index_name,GROUP_CONCAT(column_name ORDER BY seq_in_index) FROM information_schema.statistics WHERE table_schema=DATABASE() AND index_name LIKE 'ix_pm_%' GROUP BY table_name,index_name;
SELECT 'pm tables', COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name LIKE 'pm\\_%';
```

</details>

### preflight.sql

<details>
<summary>展开 preflight.sql</summary>

```sql
-- Read-only. Use a restored copy for scans of large tables.
SELECT VERSION(), DATABASE();
SELECT table_name, index_name, GROUP_CONCAT(column_name ORDER BY seq_in_index)
FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name IN
('pm_work_item','pm_status_definition','pm_field_definition','pm_field_option','pm_work_item_link','pm_work_item_activity')
GROUP BY table_name,index_name ORDER BY table_name,index_name;
SELECT project_id,type_code,COUNT(*) n, SUM(custom_fields IS NOT NULL AND JSON_VALID(custom_fields)=0) invalid_json,
SUM(TRIM(title)='') blank_title, SUM(create_time IS NULL) missing_create_time, SUM(update_time IS NULL) missing_update_time
FROM pm_work_item WHERE del_flag=0 GROUP BY project_id,type_code;
SELECT project_id,field_key,COUNT(*) n FROM pm_field_definition WHERE del_flag=0 GROUP BY project_id,field_key HAVING COUNT(*)>1;
SELECT project_id,type_code,COUNT(*) n,COUNT(DISTINCT status_code) codes,SUM(IF(is_initial=1,1,0)) initial_count,
SUM(transitions IS NOT NULL AND JSON_VALID(transitions)=0) invalid_graph
FROM pm_status_definition GROUP BY project_id,type_code HAVING n<>codes OR initial_count<>1 OR invalid_graph>0;
SELECT w.project_id,w.type_code,w.status,COUNT(*) n FROM pm_work_item w
WHERE w.del_flag=0 AND NOT EXISTS (SELECT 1 FROM pm_status_definition d WHERE d.type_code=w.type_code
 AND d.status_code=w.status AND (d.project_id=w.project_id OR (d.project_id IS NULL AND NOT EXISTS (
 SELECT 1 FROM pm_status_definition p WHERE p.type_code=w.type_code AND p.project_id=w.project_id))))
GROUP BY w.project_id,w.type_code,w.status;
SELECT source_id,target_id,link_type,COUNT(*) n FROM pm_work_item_link GROUP BY source_id,target_id,link_type HAVING source_id=target_id OR n>1;
SELECT w.project_id,MAX(w.item_no) max_including_deleted,MAX(s.next_item_no) sequence_next FROM pm_work_item w
LEFT JOIN pm_project_sequence s ON w.project_id=s.project_id GROUP BY w.project_id HAVING sequence_next IS NULL OR sequence_next<=max_including_deleted;
SELECT p.id project_inheriting_all FROM pm_project p WHERE p.del_flag=0 AND NOT EXISTS (SELECT 1 FROM pm_project_issue_type t WHERE t.project_id=p.id);
```

</details>

### preflight.log

<details>
<summary>展开 preflight.log</summary>

```text
VERSION()	DATABASE()
8.4.13	pmreview
TABLE_NAME	INDEX_NAME	GROUP_CONCAT(column_name ORDER BY seq_in_index)
pm_field_definition	ix_pm_field_scope	project_id,del_flag,sort_order,id
pm_field_definition	PRIMARY	id
pm_field_option	ix_pm_option_order	field_id,sort_order,id
pm_field_option	PRIMARY	id
pm_status_definition	ix_pm_flow_scope	project_id,type_code,sort_order,id
pm_status_definition	PRIMARY	id
pm_work_item	idx_pm_work_item_assignee	assignee_id
pm_work_item	idx_pm_work_item_end_time	project_id,end_time
pm_work_item	idx_pm_work_item_list_time	project_id,del_flag,update_time
pm_work_item	idx_pm_work_item_module	module_id
pm_work_item	idx_pm_work_item_parent	parent_id
pm_work_item	idx_pm_work_item_project	project_id,type_code
pm_work_item	idx_pm_work_item_sprint	sprint_id
pm_work_item	idx_pm_work_item_status	status
pm_work_item	idx_pm_work_item_type_time	project_id,type_code,del_flag,create_time
pm_work_item	PRIMARY	id
pm_work_item	uk_pm_work_item_project_id_item_no	project_id,item_no
pm_work_item_activity	idx_pm_work_item_activity	work_item_id,create_time
pm_work_item_activity	idx_pm_work_item_activity_batch	batch_id
pm_work_item_activity	PRIMARY	id
pm_work_item_link	ix_pm_link_from	source_id,target_id
pm_work_item_link	ix_pm_link_to	target_id,source_id
pm_work_item_link	PRIMARY	id
project_id	type_code	n	invalid_json	blank_title	missing_create_time	missing_update_time
71001	bug	80000	0	0	0	0
71001	task	20000	0	0	0	0
project_id	max_including_deleted	sequence_next
71001	100000	NULL
project_inheriting_all
71001
```

</details>

### bench.sql

<details>
<summary>展开 bench.sql</summary>

```sql
USE pmreview; SELECT VERSION(), @@innodb_buffer_pool_size;
SELECT 'bench_page';
EXPLAIN ANALYZE SELECT * FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0 ORDER BY create_time DESC LIMIT 50;
EXPLAIN ANALYZE SELECT * FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0 ORDER BY create_time DESC LIMIT 50;
EXPLAIN ANALYZE SELECT * FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0 ORDER BY create_time DESC LIMIT 50;
EXPLAIN ANALYZE SELECT * FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0 ORDER BY create_time DESC LIMIT 50;
EXPLAIN ANALYZE SELECT * FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0 ORDER BY create_time DESC LIMIT 50;
EXPLAIN ANALYZE SELECT * FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0 ORDER BY create_time DESC LIMIT 50;

SELECT 'bench_count';
EXPLAIN ANALYZE SELECT COUNT(*) FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0;
EXPLAIN ANALYZE SELECT COUNT(*) FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0;
EXPLAIN ANALYZE SELECT COUNT(*) FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0;
EXPLAIN ANALYZE SELECT COUNT(*) FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0;
EXPLAIN ANALYZE SELECT COUNT(*) FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0;
EXPLAIN ANALYZE SELECT COUNT(*) FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0;

SELECT 'bench_stable';
EXPLAIN ANALYZE SELECT id,item_no,title,status,create_time FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0 ORDER BY create_time DESC,id DESC LIMIT 50;
EXPLAIN ANALYZE SELECT id,item_no,title,status,create_time FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0 ORDER BY create_time DESC,id DESC LIMIT 50;
EXPLAIN ANALYZE SELECT id,item_no,title,status,create_time FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0 ORDER BY create_time DESC,id DESC LIMIT 50;
EXPLAIN ANALYZE SELECT id,item_no,title,status,create_time FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0 ORDER BY create_time DESC,id DESC LIMIT 50;
EXPLAIN ANALYZE SELECT id,item_no,title,status,create_time FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0 ORDER BY create_time DESC,id DESC LIMIT 50;
EXPLAIN ANALYZE SELECT id,item_no,title,status,create_time FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0 ORDER BY create_time DESC,id DESC LIMIT 50;

SELECT 'bench_deep';
EXPLAIN ANALYZE SELECT id,item_no,title,status,create_time FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0 ORDER BY create_time DESC,id DESC LIMIT 50 OFFSET 60000;
EXPLAIN ANALYZE SELECT id,item_no,title,status,create_time FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0 ORDER BY create_time DESC,id DESC LIMIT 50 OFFSET 60000;
EXPLAIN ANALYZE SELECT id,item_no,title,status,create_time FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0 ORDER BY create_time DESC,id DESC LIMIT 50 OFFSET 60000;
EXPLAIN ANALYZE SELECT id,item_no,title,status,create_time FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0 ORDER BY create_time DESC,id DESC LIMIT 50 OFFSET 60000;
EXPLAIN ANALYZE SELECT id,item_no,title,status,create_time FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0 ORDER BY create_time DESC,id DESC LIMIT 50 OFFSET 60000;
EXPLAIN ANALYZE SELECT id,item_no,title,status,create_time FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0 ORDER BY create_time DESC,id DESC LIMIT 50 OFFSET 60000;

SELECT 'bench_seek';
EXPLAIN ANALYZE SELECT id,item_no,title,status,create_time FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0 AND (create_time < '2025-01-01 01:44:10' OR (create_time='2025-01-01 01:44:10' AND id < 25001)) ORDER BY create_time DESC,id DESC LIMIT 50;
EXPLAIN ANALYZE SELECT id,item_no,title,status,create_time FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0 AND (create_time < '2025-01-01 01:44:10' OR (create_time='2025-01-01 01:44:10' AND id < 25001)) ORDER BY create_time DESC,id DESC LIMIT 50;
EXPLAIN ANALYZE SELECT id,item_no,title,status,create_time FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0 AND (create_time < '2025-01-01 01:44:10' OR (create_time='2025-01-01 01:44:10' AND id < 25001)) ORDER BY create_time DESC,id DESC LIMIT 50;
EXPLAIN ANALYZE SELECT id,item_no,title,status,create_time FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0 AND (create_time < '2025-01-01 01:44:10' OR (create_time='2025-01-01 01:44:10' AND id < 25001)) ORDER BY create_time DESC,id DESC LIMIT 50;
EXPLAIN ANALYZE SELECT id,item_no,title,status,create_time FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0 AND (create_time < '2025-01-01 01:44:10' OR (create_time='2025-01-01 01:44:10' AND id < 25001)) ORDER BY create_time DESC,id DESC LIMIT 50;
EXPLAIN ANALYZE SELECT id,item_no,title,status,create_time FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0 AND (create_time < '2025-01-01 01:44:10' OR (create_time='2025-01-01 01:44:10' AND id < 25001)) ORDER BY create_time DESC,id DESC LIMIT 50;

SELECT 'bench_custom';
EXPLAIN ANALYZE SELECT COUNT(*) FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0 AND CASE WHEN JSON_VALID(custom_fields) THEN JSON_UNQUOTE(JSON_EXTRACT(custom_fields, '$.severity')) ELSE NULL END='critical';
EXPLAIN ANALYZE SELECT COUNT(*) FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0 AND CASE WHEN JSON_VALID(custom_fields) THEN JSON_UNQUOTE(JSON_EXTRACT(custom_fields, '$.severity')) ELSE NULL END='critical';
EXPLAIN ANALYZE SELECT COUNT(*) FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0 AND CASE WHEN JSON_VALID(custom_fields) THEN JSON_UNQUOTE(JSON_EXTRACT(custom_fields, '$.severity')) ELSE NULL END='critical';
EXPLAIN ANALYZE SELECT COUNT(*) FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0 AND CASE WHEN JSON_VALID(custom_fields) THEN JSON_UNQUOTE(JSON_EXTRACT(custom_fields, '$.severity')) ELSE NULL END='critical';
EXPLAIN ANALYZE SELECT COUNT(*) FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0 AND CASE WHEN JSON_VALID(custom_fields) THEN JSON_UNQUOTE(JSON_EXTRACT(custom_fields, '$.severity')) ELSE NULL END='critical';
EXPLAIN ANALYZE SELECT COUNT(*) FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0 AND CASE WHEN JSON_VALID(custom_fields) THEN JSON_UNQUOTE(JSON_EXTRACT(custom_fields, '$.severity')) ELSE NULL END='critical';

SELECT 'bench_json_sort';
EXPLAIN ANALYZE SELECT id,item_no,title,status,create_time FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0 ORDER BY CASE WHEN JSON_VALID(custom_fields) THEN JSON_UNQUOTE(JSON_EXTRACT(custom_fields, '$.points')) ELSE NULL END DESC LIMIT 50;
EXPLAIN ANALYZE SELECT id,item_no,title,status,create_time FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0 ORDER BY CASE WHEN JSON_VALID(custom_fields) THEN JSON_UNQUOTE(JSON_EXTRACT(custom_fields, '$.points')) ELSE NULL END DESC LIMIT 50;
EXPLAIN ANALYZE SELECT id,item_no,title,status,create_time FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0 ORDER BY CASE WHEN JSON_VALID(custom_fields) THEN JSON_UNQUOTE(JSON_EXTRACT(custom_fields, '$.points')) ELSE NULL END DESC LIMIT 50;
EXPLAIN ANALYZE SELECT id,item_no,title,status,create_time FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0 ORDER BY CASE WHEN JSON_VALID(custom_fields) THEN JSON_UNQUOTE(JSON_EXTRACT(custom_fields, '$.points')) ELSE NULL END DESC LIMIT 50;
EXPLAIN ANALYZE SELECT id,item_no,title,status,create_time FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0 ORDER BY CASE WHEN JSON_VALID(custom_fields) THEN JSON_UNQUOTE(JSON_EXTRACT(custom_fields, '$.points')) ELSE NULL END DESC LIMIT 50;
EXPLAIN ANALYZE SELECT id,item_no,title,status,create_time FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0 ORDER BY CASE WHEN JSON_VALID(custom_fields) THEN JSON_UNQUOTE(JSON_EXTRACT(custom_fields, '$.points')) ELSE NULL END DESC LIMIT 50;

SELECT 'bench_board';
EXPLAIN ANALYZE SELECT * FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0 AND status='open' ORDER BY update_time DESC;
EXPLAIN ANALYZE SELECT * FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0 AND status='open' ORDER BY update_time DESC;
EXPLAIN ANALYZE SELECT * FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0 AND status='open' ORDER BY update_time DESC;
EXPLAIN ANALYZE SELECT * FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0 AND status='open' ORDER BY update_time DESC;
EXPLAIN ANALYZE SELECT * FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0 AND status='open' ORDER BY update_time DESC;
EXPLAIN ANALYZE SELECT * FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0 AND status='open' ORDER BY update_time DESC;

SELECT 'bench_board50';
EXPLAIN ANALYZE SELECT id,item_no,title,status,create_time FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0 AND status='open' ORDER BY update_time DESC,id DESC LIMIT 50;
EXPLAIN ANALYZE SELECT id,item_no,title,status,create_time FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0 AND status='open' ORDER BY update_time DESC,id DESC LIMIT 50;
EXPLAIN ANALYZE SELECT id,item_no,title,status,create_time FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0 AND status='open' ORDER BY update_time DESC,id DESC LIMIT 50;
EXPLAIN ANALYZE SELECT id,item_no,title,status,create_time FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0 AND status='open' ORDER BY update_time DESC,id DESC LIMIT 50;
EXPLAIN ANALYZE SELECT id,item_no,title,status,create_time FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0 AND status='open' ORDER BY update_time DESC,id DESC LIMIT 50;
EXPLAIN ANALYZE SELECT id,item_no,title,status,create_time FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0 AND status='open' ORDER BY update_time DESC,id DESC LIMIT 50;

SELECT 'bench_activity';
EXPLAIN ANALYZE SELECT * FROM pm_work_item_activity WHERE work_item_id=1 ORDER BY create_time DESC,id DESC LIMIT 50;
EXPLAIN ANALYZE SELECT * FROM pm_work_item_activity WHERE work_item_id=1 ORDER BY create_time DESC,id DESC LIMIT 50;
EXPLAIN ANALYZE SELECT * FROM pm_work_item_activity WHERE work_item_id=1 ORDER BY create_time DESC,id DESC LIMIT 50;
EXPLAIN ANALYZE SELECT * FROM pm_work_item_activity WHERE work_item_id=1 ORDER BY create_time DESC,id DESC LIMIT 50;
EXPLAIN ANALYZE SELECT * FROM pm_work_item_activity WHERE work_item_id=1 ORDER BY create_time DESC,id DESC LIMIT 50;
EXPLAIN ANALYZE SELECT * FROM pm_work_item_activity WHERE work_item_id=1 ORDER BY create_time DESC,id DESC LIMIT 50;

SELECT 'bench_act_count';
EXPLAIN ANALYZE SELECT COUNT(*) FROM pm_work_item_activity WHERE work_item_id=1;
EXPLAIN ANALYZE SELECT COUNT(*) FROM pm_work_item_activity WHERE work_item_id=1;
EXPLAIN ANALYZE SELECT COUNT(*) FROM pm_work_item_activity WHERE work_item_id=1;
EXPLAIN ANALYZE SELECT COUNT(*) FROM pm_work_item_activity WHERE work_item_id=1;
EXPLAIN ANALYZE SELECT COUNT(*) FROM pm_work_item_activity WHERE work_item_id=1;
EXPLAIN ANALYZE SELECT COUNT(*) FROM pm_work_item_activity WHERE work_item_id=1;

SELECT 'bench_no_type';
EXPLAIN ANALYZE SELECT * FROM pm_work_item WHERE project_id=71001 AND del_flag=0 ORDER BY create_time DESC,id DESC LIMIT 50;
EXPLAIN ANALYZE SELECT * FROM pm_work_item WHERE project_id=71001 AND del_flag=0 ORDER BY create_time DESC,id DESC LIMIT 50;
EXPLAIN ANALYZE SELECT * FROM pm_work_item WHERE project_id=71001 AND del_flag=0 ORDER BY create_time DESC,id DESC LIMIT 50;
EXPLAIN ANALYZE SELECT * FROM pm_work_item WHERE project_id=71001 AND del_flag=0 ORDER BY create_time DESC,id DESC LIMIT 50;
EXPLAIN ANALYZE SELECT * FROM pm_work_item WHERE project_id=71001 AND del_flag=0 ORDER BY create_time DESC,id DESC LIMIT 50;
EXPLAIN ANALYZE SELECT * FROM pm_work_item WHERE project_id=71001 AND del_flag=0 ORDER BY create_time DESC,id DESC LIMIT 50;

CREATE INDEX ix_lab_board ON pm_work_item(project_id,type_code,del_flag,status,update_time,id);
CREATE INDEX ix_lab_project ON pm_work_item(project_id,del_flag,create_time,id);
CREATE TABLE lab_opt(project_id BIGINT NOT NULL,field_id BIGINT NOT NULL,opt VARCHAR(32) NOT NULL,item_id BIGINT NOT NULL,PRIMARY KEY(project_id,field_id,opt,item_id));
INSERT INTO lab_opt SELECT project_id,405,JSON_UNQUOTE(JSON_EXTRACT(custom_fields,'$.severity')),id FROM pm_work_item;
ANALYZE TABLE pm_work_item,lab_opt;
SELECT 'bench_after_board50';
EXPLAIN ANALYZE SELECT id,item_no,title,status,create_time FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0 AND status='open' ORDER BY update_time DESC,id DESC LIMIT 50;
EXPLAIN ANALYZE SELECT id,item_no,title,status,create_time FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0 AND status='open' ORDER BY update_time DESC,id DESC LIMIT 50;
EXPLAIN ANALYZE SELECT id,item_no,title,status,create_time FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0 AND status='open' ORDER BY update_time DESC,id DESC LIMIT 50;
EXPLAIN ANALYZE SELECT id,item_no,title,status,create_time FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0 AND status='open' ORDER BY update_time DESC,id DESC LIMIT 50;
EXPLAIN ANALYZE SELECT id,item_no,title,status,create_time FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0 AND status='open' ORDER BY update_time DESC,id DESC LIMIT 50;
EXPLAIN ANALYZE SELECT id,item_no,title,status,create_time FROM pm_work_item WHERE project_id=71001 AND type_code='bug' AND del_flag=0 AND status='open' ORDER BY update_time DESC,id DESC LIMIT 50;

SELECT 'bench_after_no_type';
EXPLAIN ANALYZE SELECT * FROM pm_work_item WHERE project_id=71001 AND del_flag=0 ORDER BY create_time DESC,id DESC LIMIT 50;
EXPLAIN ANALYZE SELECT * FROM pm_work_item WHERE project_id=71001 AND del_flag=0 ORDER BY create_time DESC,id DESC LIMIT 50;
EXPLAIN ANALYZE SELECT * FROM pm_work_item WHERE project_id=71001 AND del_flag=0 ORDER BY create_time DESC,id DESC LIMIT 50;
EXPLAIN ANALYZE SELECT * FROM pm_work_item WHERE project_id=71001 AND del_flag=0 ORDER BY create_time DESC,id DESC LIMIT 50;
EXPLAIN ANALYZE SELECT * FROM pm_work_item WHERE project_id=71001 AND del_flag=0 ORDER BY create_time DESC,id DESC LIMIT 50;
EXPLAIN ANALYZE SELECT * FROM pm_work_item WHERE project_id=71001 AND del_flag=0 ORDER BY create_time DESC,id DESC LIMIT 50;

SELECT 'bench_projected';
EXPLAIN ANALYZE SELECT COUNT(*) FROM lab_opt f JOIN pm_work_item w ON w.id=f.item_id AND w.project_id=f.project_id WHERE f.project_id=71001 AND f.field_id=405 AND f.opt='critical' AND w.type_code='bug' AND w.del_flag=0;
EXPLAIN ANALYZE SELECT COUNT(*) FROM lab_opt f JOIN pm_work_item w ON w.id=f.item_id AND w.project_id=f.project_id WHERE f.project_id=71001 AND f.field_id=405 AND f.opt='critical' AND w.type_code='bug' AND w.del_flag=0;
EXPLAIN ANALYZE SELECT COUNT(*) FROM lab_opt f JOIN pm_work_item w ON w.id=f.item_id AND w.project_id=f.project_id WHERE f.project_id=71001 AND f.field_id=405 AND f.opt='critical' AND w.type_code='bug' AND w.del_flag=0;
EXPLAIN ANALYZE SELECT COUNT(*) FROM lab_opt f JOIN pm_work_item w ON w.id=f.item_id AND w.project_id=f.project_id WHERE f.project_id=71001 AND f.field_id=405 AND f.opt='critical' AND w.type_code='bug' AND w.del_flag=0;
EXPLAIN ANALYZE SELECT COUNT(*) FROM lab_opt f JOIN pm_work_item w ON w.id=f.item_id AND w.project_id=f.project_id WHERE f.project_id=71001 AND f.field_id=405 AND f.opt='critical' AND w.type_code='bug' AND w.del_flag=0;
EXPLAIN ANALYZE SELECT COUNT(*) FROM lab_opt f JOIN pm_work_item w ON w.id=f.item_id AND w.project_id=f.project_id WHERE f.project_id=71001 AND f.field_id=405 AND f.opt='critical' AND w.type_code='bug' AND w.del_flag=0;

DROP INDEX ix_lab_board ON pm_work_item; DROP INDEX ix_lab_project ON pm_work_item; DROP TABLE lab_opt;
```

</details>

### summarize.py

<details>
<summary>展开 summarize.py</summary>

```python
import re,statistics
print('query,ms_median_last5,root_rows')
for piece in open('bench.out').read().split('bench_')[1:]:
 a=re.findall(r'^-> .*?actual time=[0-9.]+\.\.([0-9.]+) rows=(\d+)',piece,re.M)
 assert len(a)==6
 print(piece.splitlines()[0],statistics.median(float(v) for v,_ in a[1:]),a[-1][1],sep=',')
```

</details>

### bench.out

<details>
<summary>展开 bench.out</summary>

```text
8.4.13	134217728
bench_page
-> Limit: 50 row(s)  (cost=637260 rows=50) (actual time=0.0429..0.147 rows=50 loops=1)
    -> Index range scan on pm_work_item using idx_pm_work_item_type_time over (project_id = 71001 AND type_code = 'bug' AND del_flag = 0) (reverse), with index condition: ((pm_work_item.del_flag = 0) and (pm_work_item.type_code = 'bug') and (pm_work_item.project_id = 71001))  (cost=637260 rows=49056) (actual time=0.0352..0.137 rows=50 loops=1)

-> Limit: 50 row(s)  (cost=637260 rows=50) (actual time=0.0156..0.106 rows=50 loops=1)
    -> Index range scan on pm_work_item using idx_pm_work_item_type_time over (project_id = 71001 AND type_code = 'bug' AND del_flag = 0) (reverse), with index condition: ((pm_work_item.del_flag = 0) and (pm_work_item.type_code = 'bug') and (pm_work_item.project_id = 71001))  (cost=637260 rows=49056) (actual time=0.0154..0.103 rows=50 loops=1)

-> Limit: 50 row(s)  (cost=637260 rows=50) (actual time=0.0132..0.197 rows=50 loops=1)
    -> Index range scan on pm_work_item using idx_pm_work_item_type_time over (project_id = 71001 AND type_code = 'bug' AND del_flag = 0) (reverse), with index condition: ((pm_work_item.del_flag = 0) and (pm_work_item.type_code = 'bug') and (pm_work_item.project_id = 71001))  (cost=637260 rows=49056) (actual time=0.013..0.194 rows=50 loops=1)

-> Limit: 50 row(s)  (cost=637260 rows=50) (actual time=0.0126..0.101 rows=50 loops=1)
    -> Index range scan on pm_work_item using idx_pm_work_item_type_time over (project_id = 71001 AND type_code = 'bug' AND del_flag = 0) (reverse), with index condition: ((pm_work_item.del_flag = 0) and (pm_work_item.type_code = 'bug') and (pm_work_item.project_id = 71001))  (cost=637260 rows=49056) (actual time=0.0124..0.0982 rows=50 loops=1)

-> Limit: 50 row(s)  (cost=637260 rows=50) (actual time=0.0123..0.0995 rows=50 loops=1)
    -> Index range scan on pm_work_item using idx_pm_work_item_type_time over (project_id = 71001 AND type_code = 'bug' AND del_flag = 0) (reverse), with index condition: ((pm_work_item.del_flag = 0) and (pm_work_item.type_code = 'bug') and (pm_work_item.project_id = 71001))  (cost=637260 rows=49056) (actual time=0.0121..0.0967 rows=50 loops=1)

-> Limit: 50 row(s)  (cost=637260 rows=50) (actual time=0.0118..0.0985 rows=50 loops=1)
    -> Index range scan on pm_work_item using idx_pm_work_item_type_time over (project_id = 71001 AND type_code = 'bug' AND del_flag = 0) (reverse), with index condition: ((pm_work_item.del_flag = 0) and (pm_work_item.type_code = 'bug') and (pm_work_item.project_id = 71001))  (cost=637260 rows=49056) (actual time=0.0115..0.0958 rows=50 loops=1)

bench_count
-> Aggregate: count(0)  (cost=1565 rows=1) (actual time=134..134 rows=1 loops=1)
    -> Filter: ((pm_work_item.del_flag = 0) and (pm_work_item.type_code = 'bug'))  (cost=1516 rows=491) (actual time=0.0657..131 rows=80000 loops=1)
        -> Index lookup on pm_work_item using uk_pm_work_item_project_id_item_no (project_id=71001)  (cost=1516 rows=49056) (actual time=0.0463..122 rows=100000 loops=1)

-> Aggregate: count(0)  (cost=1565 rows=1) (actual time=130..130 rows=1 loops=1)
    -> Filter: ((pm_work_item.del_flag = 0) and (pm_work_item.type_code = 'bug'))  (cost=1516 rows=491) (actual time=0.0524..128 rows=80000 loops=1)
        -> Index lookup on pm_work_item using uk_pm_work_item_project_id_item_no (project_id=71001)  (cost=1516 rows=49056) (actual time=0.0513..116 rows=100000 loops=1)

-> Aggregate: count(0)  (cost=1565 rows=1) (actual time=134..134 rows=1 loops=1)
    -> Filter: ((pm_work_item.del_flag = 0) and (pm_work_item.type_code = 'bug'))  (cost=1516 rows=491) (actual time=0.0491..131 rows=80000 loops=1)
        -> Index lookup on pm_work_item using uk_pm_work_item_project_id_item_no (project_id=71001)  (cost=1516 rows=49056) (actual time=0.048..122 rows=100000 loops=1)

-> Aggregate: count(0)  (cost=1565 rows=1) (actual time=130..130 rows=1 loops=1)
    -> Filter: ((pm_work_item.del_flag = 0) and (pm_work_item.type_code = 'bug'))  (cost=1516 rows=491) (actual time=0.0522..127 rows=80000 loops=1)
        -> Index lookup on pm_work_item using uk_pm_work_item_project_id_item_no (project_id=71001)  (cost=1516 rows=49056) (actual time=0.051..118 rows=100000 loops=1)

-> Aggregate: count(0)  (cost=1565 rows=1) (actual time=127..127 rows=1 loops=1)
    -> Filter: ((pm_work_item.del_flag = 0) and (pm_work_item.type_code = 'bug'))  (cost=1516 rows=491) (actual time=0.0516..125 rows=80000 loops=1)
        -> Index lookup on pm_work_item using uk_pm_work_item_project_id_item_no (project_id=71001)  (cost=1516 rows=49056) (actual time=0.05..115 rows=100000 loops=1)

-> Aggregate: count(0)  (cost=1565 rows=1) (actual time=128..128 rows=1 loops=1)
    -> Filter: ((pm_work_item.del_flag = 0) and (pm_work_item.type_code = 'bug'))  (cost=1516 rows=491) (actual time=0.0503..126 rows=80000 loops=1)
        -> Index lookup on pm_work_item using uk_pm_work_item_project_id_item_no (project_id=71001)  (cost=1516 rows=49056) (actual time=0.0492..114 rows=100000 loops=1)

bench_stable
-> Limit: 50 row(s)  (cost=637260 rows=50) (actual time=0.0846..0.181 rows=50 loops=1)
    -> Index range scan on pm_work_item using idx_pm_work_item_type_time over (project_id = 71001 AND type_code = 'bug' AND del_flag = 0) (reverse), with index condition: ((pm_work_item.del_flag = 0) and (pm_work_item.type_code = 'bug') and (pm_work_item.project_id = 71001))  (cost=637260 rows=49056) (actual time=0.084..0.177 rows=50 loops=1)

-> Limit: 50 row(s)  (cost=637260 rows=50) (actual time=0.0716..0.135 rows=50 loops=1)
    -> Index range scan on pm_work_item using idx_pm_work_item_type_time over (project_id = 71001 AND type_code = 'bug' AND del_flag = 0) (reverse), with index condition: ((pm_work_item.del_flag = 0) and (pm_work_item.type_code = 'bug') and (pm_work_item.project_id = 71001))  (cost=637260 rows=49056) (actual time=0.0712..0.132 rows=50 loops=1)

-> Limit: 50 row(s)  (cost=637260 rows=50) (actual time=0.069..0.132 rows=50 loops=1)
    -> Index range scan on pm_work_item using idx_pm_work_item_type_time over (project_id = 71001 AND type_code = 'bug' AND del_flag = 0) (reverse), with index condition: ((pm_work_item.del_flag = 0) and (pm_work_item.type_code = 'bug') and (pm_work_item.project_id = 71001))  (cost=637260 rows=49056) (actual time=0.0687..0.129 rows=50 loops=1)

-> Limit: 50 row(s)  (cost=637260 rows=50) (actual time=0.0695..0.132 rows=50 loops=1)
    -> Index range scan on pm_work_item using idx_pm_work_item_type_time over (project_id = 71001 AND type_code = 'bug' AND del_flag = 0) (reverse), with index condition: ((pm_work_item.del_flag = 0) and (pm_work_item.type_code = 'bug') and (pm_work_item.project_id = 71001))  (cost=637260 rows=49056) (actual time=0.0693..0.13 rows=50 loops=1)

-> Limit: 50 row(s)  (cost=637260 rows=50) (actual time=0.196..0.258 rows=50 loops=1)
    -> Index range scan on pm_work_item using idx_pm_work_item_type_time over (project_id = 71001 AND type_code = 'bug' AND del_flag = 0) (reverse), with index condition: ((pm_work_item.del_flag = 0) and (pm_work_item.type_code = 'bug') and (pm_work_item.project_id = 71001))  (cost=637260 rows=49056) (actual time=0.195..0.255 rows=50 loops=1)

-> Limit: 50 row(s)  (cost=637260 rows=50) (actual time=0.102..0.163 rows=50 loops=1)
    -> Index range scan on pm_work_item using idx_pm_work_item_type_time over (project_id = 71001 AND type_code = 'bug' AND del_flag = 0) (reverse), with index condition: ((pm_work_item.del_flag = 0) and (pm_work_item.type_code = 'bug') and (pm_work_item.project_id = 71001))  (cost=637260 rows=49056) (actual time=0.102..0.16 rows=50 loops=1)

bench_deep
-> Limit/Offset: 50/60000 row(s)  (cost=637260 rows=0) (actual time=112..112 rows=50 loops=1)
    -> Index range scan on pm_work_item using idx_pm_work_item_type_time over (project_id = 71001 AND type_code = 'bug' AND del_flag = 0) (reverse), with index condition: ((pm_work_item.del_flag = 0) and (pm_work_item.type_code = 'bug') and (pm_work_item.project_id = 71001))  (cost=637260 rows=49056) (actual time=0.0618..111 rows=60050 loops=1)

-> Limit/Offset: 50/60000 row(s)  (cost=637260 rows=0) (actual time=112..113 rows=50 loops=1)
    -> Index range scan on pm_work_item using idx_pm_work_item_type_time over (project_id = 71001 AND type_code = 'bug' AND del_flag = 0) (reverse), with index condition: ((pm_work_item.del_flag = 0) and (pm_work_item.type_code = 'bug') and (pm_work_item.project_id = 71001))  (cost=637260 rows=49056) (actual time=0.0816..111 rows=60050 loops=1)

-> Limit/Offset: 50/60000 row(s)  (cost=637260 rows=0) (actual time=109..109 rows=50 loops=1)
    -> Index range scan on pm_work_item using idx_pm_work_item_type_time over (project_id = 71001 AND type_code = 'bug' AND del_flag = 0) (reverse), with index condition: ((pm_work_item.del_flag = 0) and (pm_work_item.type_code = 'bug') and (pm_work_item.project_id = 71001))  (cost=637260 rows=49056) (actual time=0.0832..107 rows=60050 loops=1)

-> Limit/Offset: 50/60000 row(s)  (cost=637260 rows=0) (actual time=112..112 rows=50 loops=1)
    -> Index range scan on pm_work_item using idx_pm_work_item_type_time over (project_id = 71001 AND type_code = 'bug' AND del_flag = 0) (reverse), with index condition: ((pm_work_item.del_flag = 0) and (pm_work_item.type_code = 'bug') and (pm_work_item.project_id = 71001))  (cost=637260 rows=49056) (actual time=0.0835..111 rows=60050 loops=1)

-> Limit/Offset: 50/60000 row(s)  (cost=637260 rows=0) (actual time=108..108 rows=50 loops=1)
    -> Index range scan on pm_work_item using idx_pm_work_item_type_time over (project_id = 71001 AND type_code = 'bug' AND del_flag = 0) (reverse), with index condition: ((pm_work_item.del_flag = 0) and (pm_work_item.type_code = 'bug') and (pm_work_item.project_id = 71001))  (cost=637260 rows=49056) (actual time=0.0827..106 rows=60050 loops=1)

-> Limit/Offset: 50/60000 row(s)  (cost=637260 rows=0) (actual time=106..106 rows=50 loops=1)
    -> Index range scan on pm_work_item using idx_pm_work_item_type_time over (project_id = 71001 AND type_code = 'bug' AND del_flag = 0) (reverse), with index condition: ((pm_work_item.del_flag = 0) and (pm_work_item.type_code = 'bug') and (pm_work_item.project_id = 71001))  (cost=637260 rows=49056) (actual time=0.083..104 rows=60050 loops=1)

bench_seek
-> Limit: 50 row(s)  (cost=1.21e+6 rows=50) (actual time=0.11..0.178 rows=50 loops=1)
    -> Index range scan on pm_work_item using idx_pm_work_item_type_time over (project_id = 71001 AND type_code = 'bug' AND del_flag = 0 AND NULL < create_time < '2025-01-01 01:44:10') OR (project_id = 71001 AND type_code = 'bug' AND del_flag = 0 AND create_time = '2025-01-01 01:44:10' AND id < 25001) (reverse), with index condition: ((pm_work_item.del_flag = 0) and (pm_work_item.type_code = 'bug') and (pm_work_item.project_id = 71001) and ((pm_work_item.create_time < TIMESTAMP'2025-01-01 01:44:10') or ((pm_work_item.create_time = TIMESTAMP'2025-01-01 01:44:10') and (pm_work_item.id < 25001))))  (cost=1.21e+6 rows=39219) (actual time=0.109..0.175 rows=50 loops=1)

-> Limit: 50 row(s)  (cost=1.21e+6 rows=50) (actual time=0.0713..0.134 rows=50 loops=1)
    -> Index range scan on pm_work_item using idx_pm_work_item_type_time over (project_id = 71001 AND type_code = 'bug' AND del_flag = 0 AND NULL < create_time < '2025-01-01 01:44:10') OR (project_id = 71001 AND type_code = 'bug' AND del_flag = 0 AND create_time = '2025-01-01 01:44:10' AND id < 25001) (reverse), with index condition: ((pm_work_item.del_flag = 0) and (pm_work_item.type_code = 'bug') and (pm_work_item.project_id = 71001) and ((pm_work_item.create_time < TIMESTAMP'2025-01-01 01:44:10') or ((pm_work_item.create_time = TIMESTAMP'2025-01-01 01:44:10') and (pm_work_item.id < 25001))))  (cost=1.21e+6 rows=39219) (actual time=0.0711..0.131 rows=50 loops=1)

-> Limit: 50 row(s)  (cost=1.21e+6 rows=50) (actual time=0.0679..0.129 rows=50 loops=1)
    -> Index range scan on pm_work_item using idx_pm_work_item_type_time over (project_id = 71001 AND type_code = 'bug' AND del_flag = 0 AND NULL < create_time < '2025-01-01 01:44:10') OR (project_id = 71001 AND type_code = 'bug' AND del_flag = 0 AND create_time = '2025-01-01 01:44:10' AND id < 25001) (reverse), with index condition: ((pm_work_item.del_flag = 0) and (pm_work_item.type_code = 'bug') and (pm_work_item.project_id = 71001) and ((pm_work_item.create_time < TIMESTAMP'2025-01-01 01:44:10') or ((pm_work_item.create_time = TIMESTAMP'2025-01-01 01:44:10') and (pm_work_item.id < 25001))))  (cost=1.21e+6 rows=39219) (actual time=0.0677..0.126 rows=50 loops=1)

-> Limit: 50 row(s)  (cost=1.21e+6 rows=50) (actual time=0.0964..0.157 rows=50 loops=1)
    -> Index range scan on pm_work_item using idx_pm_work_item_type_time over (project_id = 71001 AND type_code = 'bug' AND del_flag = 0 AND NULL < create_time < '2025-01-01 01:44:10') OR (project_id = 71001 AND type_code = 'bug' AND del_flag = 0 AND create_time = '2025-01-01 01:44:10' AND id < 25001) (reverse), with index condition: ((pm_work_item.del_flag = 0) and (pm_work_item.type_code = 'bug') and (pm_work_item.project_id = 71001) and ((pm_work_item.create_time < TIMESTAMP'2025-01-01 01:44:10') or ((pm_work_item.create_time = TIMESTAMP'2025-01-01 01:44:10') and (pm_work_item.id < 25001))))  (cost=1.21e+6 rows=39219) (actual time=0.0962..0.154 rows=50 loops=1)

-> Limit: 50 row(s)  (cost=1.21e+6 rows=50) (actual time=0.0652..0.125 rows=50 loops=1)
    -> Index range scan on pm_work_item using idx_pm_work_item_type_time over (project_id = 71001 AND type_code = 'bug' AND del_flag = 0 AND NULL < create_time < '2025-01-01 01:44:10') OR (project_id = 71001 AND type_code = 'bug' AND del_flag = 0 AND create_time = '2025-01-01 01:44:10' AND id < 25001) (reverse), with index condition: ((pm_work_item.del_flag = 0) and (pm_work_item.type_code = 'bug') and (pm_work_item.project_id = 71001) and ((pm_work_item.create_time < TIMESTAMP'2025-01-01 01:44:10') or ((pm_work_item.create_time = TIMESTAMP'2025-01-01 01:44:10') and (pm_work_item.id < 25001))))  (cost=1.21e+6 rows=39219) (actual time=0.065..0.123 rows=50 loops=1)

-> Limit: 50 row(s)  (cost=1.21e+6 rows=50) (actual time=0.0646..0.125 rows=50 loops=1)
    -> Index range scan on pm_work_item using idx_pm_work_item_type_time over (project_id = 71001 AND type_code = 'bug' AND del_flag = 0 AND NULL < create_time < '2025-01-01 01:44:10') OR (project_id = 71001 AND type_code = 'bug' AND del_flag = 0 AND create_time = '2025-01-01 01:44:10' AND id < 25001) (reverse), with index condition: ((pm_work_item.del_flag = 0) and (pm_work_item.type_code = 'bug') and (pm_work_item.project_id = 71001) and ((pm_work_item.create_time < TIMESTAMP'2025-01-01 01:44:10') or ((pm_work_item.create_time = TIMESTAMP'2025-01-01 01:44:10') and (pm_work_item.id < 25001))))  (cost=1.21e+6 rows=39219) (actual time=0.0642..0.122 rows=50 loops=1)

bench_custom
-> Aggregate: count(0)  (cost=1565 rows=1) (actual time=195..195 rows=1 loops=1)
    -> Filter: ((pm_work_item.del_flag = 0) and (pm_work_item.type_code = 'bug') and ((case when json_valid(pm_work_item.custom_fields) then json_unquote(json_extract(pm_work_item.custom_fields,'$.severity')) else NULL end) = 'critical'))  (cost=1516 rows=491) (actual time=0.217..195 rows=792 loops=1)
        -> Index lookup on pm_work_item using uk_pm_work_item_project_id_item_no (project_id=71001)  (cost=1516 rows=49056) (actual time=0.01..122 rows=100000 loops=1)

-> Aggregate: count(0)  (cost=1565 rows=1) (actual time=200..200 rows=1 loops=1)
    -> Filter: ((pm_work_item.del_flag = 0) and (pm_work_item.type_code = 'bug') and ((case when json_valid(pm_work_item.custom_fields) then json_unquote(json_extract(pm_work_item.custom_fields,'$.severity')) else NULL end) = 'critical'))  (cost=1516 rows=491) (actual time=0.242..200 rows=792 loops=1)
        -> Index lookup on pm_work_item using uk_pm_work_item_project_id_item_no (project_id=71001)  (cost=1516 rows=49056) (actual time=0.0144..124 rows=100000 loops=1)

-> Aggregate: count(0)  (cost=1565 rows=1) (actual time=201..201 rows=1 loops=1)
    -> Filter: ((pm_work_item.del_flag = 0) and (pm_work_item.type_code = 'bug') and ((case when json_valid(pm_work_item.custom_fields) then json_unquote(json_extract(pm_work_item.custom_fields,'$.severity')) else NULL end) = 'critical'))  (cost=1516 rows=491) (actual time=0.264..201 rows=792 loops=1)
        -> Index lookup on pm_work_item using uk_pm_work_item_project_id_item_no (project_id=71001)  (cost=1516 rows=49056) (actual time=0.0136..125 rows=100000 loops=1)

-> Aggregate: count(0)  (cost=1565 rows=1) (actual time=231..231 rows=1 loops=1)
    -> Filter: ((pm_work_item.del_flag = 0) and (pm_work_item.type_code = 'bug') and ((case when json_valid(pm_work_item.custom_fields) then json_unquote(json_extract(pm_work_item.custom_fields,'$.severity')) else NULL end) = 'critical'))  (cost=1516 rows=491) (actual time=0.249..231 rows=792 loops=1)
        -> Index lookup on pm_work_item using uk_pm_work_item_project_id_item_no (project_id=71001)  (cost=1516 rows=49056) (actual time=0.0142..145 rows=100000 loops=1)

-> Aggregate: count(0)  (cost=1565 rows=1) (actual time=206..206 rows=1 loops=1)
    -> Filter: ((pm_work_item.del_flag = 0) and (pm_work_item.type_code = 'bug') and ((case when json_valid(pm_work_item.custom_fields) then json_unquote(json_extract(pm_work_item.custom_fields,'$.severity')) else NULL end) = 'critical'))  (cost=1516 rows=491) (actual time=0.209..206 rows=792 loops=1)
        -> Index lookup on pm_work_item using uk_pm_work_item_project_id_item_no (project_id=71001)  (cost=1516 rows=49056) (actual time=0.0144..127 rows=100000 loops=1)

-> Aggregate: count(0)  (cost=1565 rows=1) (actual time=202..202 rows=1 loops=1)
    -> Filter: ((pm_work_item.del_flag = 0) and (pm_work_item.type_code = 'bug') and ((case when json_valid(pm_work_item.custom_fields) then json_unquote(json_extract(pm_work_item.custom_fields,'$.severity')) else NULL end) = 'critical'))  (cost=1516 rows=491) (actual time=0.211..202 rows=792 loops=1)
        -> Index lookup on pm_work_item using uk_pm_work_item_project_id_item_no (project_id=71001)  (cost=1516 rows=49056) (actual time=0.015..126 rows=100000 loops=1)

bench_json_sort
-> Limit: 50 row(s)  (cost=1516 rows=50) (actual time=251..252 rows=50 loops=1)
    -> Sort row IDs: (case when json_valid(pm_work_item.custom_fields) then json_unquote(json_extract(pm_work_item.custom_fields,'$.points')) else NULL end) DESC, limit input to 50 row(s) per chunk  (cost=1516 rows=49056) (actual time=251..252 rows=50 loops=1)
        -> Filter: ((pm_work_item.del_flag = 0) and (pm_work_item.type_code = 'bug'))  (cost=1516 rows=49056) (actual time=0.015..150 rows=80000 loops=1)
            -> Index lookup on pm_work_item using uk_pm_work_item_project_id_item_no (project_id=71001)  (cost=1516 rows=49056) (actual time=0.0137..137 rows=100000 loops=1)

-> Limit: 50 row(s)  (cost=1516 rows=50) (actual time=261..262 rows=50 loops=1)
    -> Sort row IDs: (case when json_valid(pm_work_item.custom_fields) then json_unquote(json_extract(pm_work_item.custom_fields,'$.points')) else NULL end) DESC, limit input to 50 row(s) per chunk  (cost=1516 rows=49056) (actual time=261..262 rows=50 loops=1)
        -> Filter: ((pm_work_item.del_flag = 0) and (pm_work_item.type_code = 'bug'))  (cost=1516 rows=49056) (actual time=0.0148..158 rows=80000 loops=1)
            -> Index lookup on pm_work_item using uk_pm_work_item_project_id_item_no (project_id=71001)  (cost=1516 rows=49056) (actual time=0.0134..145 rows=100000 loops=1)

-> Limit: 50 row(s)  (cost=1516 rows=50) (actual time=254..254 rows=50 loops=1)
    -> Sort row IDs: (case when json_valid(pm_work_item.custom_fields) then json_unquote(json_extract(pm_work_item.custom_fields,'$.points')) else NULL end) DESC, limit input to 50 row(s) per chunk  (cost=1516 rows=49056) (actual time=254..254 rows=50 loops=1)
        -> Filter: ((pm_work_item.del_flag = 0) and (pm_work_item.type_code = 'bug'))  (cost=1516 rows=49056) (actual time=0.0144..150 rows=80000 loops=1)
            -> Index lookup on pm_work_item using uk_pm_work_item_project_id_item_no (project_id=71001)  (cost=1516 rows=49056) (actual time=0.0128..137 rows=100000 loops=1)

-> Limit: 50 row(s)  (cost=1516 rows=50) (actual time=252..253 rows=50 loops=1)
    -> Sort row IDs: (case when json_valid(pm_work_item.custom_fields) then json_unquote(json_extract(pm_work_item.custom_fields,'$.points')) else NULL end) DESC, limit input to 50 row(s) per chunk  (cost=1516 rows=49056) (actual time=252..253 rows=50 loops=1)
        -> Filter: ((pm_work_item.del_flag = 0) and (pm_work_item.type_code = 'bug'))  (cost=1516 rows=49056) (actual time=0.017..150 rows=80000 loops=1)
            -> Index lookup on pm_work_item using uk_pm_work_item_project_id_item_no (project_id=71001)  (cost=1516 rows=49056) (actual time=0.0153..138 rows=100000 loops=1)

-> Limit: 50 row(s)  (cost=1516 rows=50) (actual time=275..275 rows=50 loops=1)
    -> Sort row IDs: (case when json_valid(pm_work_item.custom_fields) then json_unquote(json_extract(pm_work_item.custom_fields,'$.points')) else NULL end) DESC, limit input to 50 row(s) per chunk  (cost=1516 rows=49056) (actual time=275..275 rows=50 loops=1)
        -> Filter: ((pm_work_item.del_flag = 0) and (pm_work_item.type_code = 'bug'))  (cost=1516 rows=49056) (actual time=0.0151..166 rows=80000 loops=1)
            -> Index lookup on pm_work_item using uk_pm_work_item_project_id_item_no (project_id=71001)  (cost=1516 rows=49056) (actual time=0.0138..149 rows=100000 loops=1)

-> Limit: 50 row(s)  (cost=1516 rows=50) (actual time=269..269 rows=50 loops=1)
    -> Sort row IDs: (case when json_valid(pm_work_item.custom_fields) then json_unquote(json_extract(pm_work_item.custom_fields,'$.points')) else NULL end) DESC, limit input to 50 row(s) per chunk  (cost=1516 rows=49056) (actual time=269..269 rows=50 loops=1)
        -> Filter: ((pm_work_item.del_flag = 0) and (pm_work_item.type_code = 'bug'))  (cost=1516 rows=49056) (actual time=0.0142..161 rows=80000 loops=1)
            -> Index lookup on pm_work_item using uk_pm_work_item_project_id_item_no (project_id=71001)  (cost=1516 rows=49056) (actual time=0.0131..147 rows=100000 loops=1)

bench_board
-> Sort row IDs: pm_work_item.update_time DESC  (cost=1489 rows=43146) (actual time=63.4..99.7 rows=20000 loops=1)
    -> Filter: ((pm_work_item.del_flag = 0) and (pm_work_item.type_code = 'bug') and (pm_work_item.project_id = 71001))  (cost=1489 rows=43146) (actual time=0.0199..59.5 rows=20000 loops=1)
        -> Index lookup on pm_work_item using idx_pm_work_item_status (status='open')  (cost=1489 rows=43146) (actual time=0.0181..55.5 rows=25000 loops=1)

-> Sort row IDs: pm_work_item.update_time DESC  (cost=1489 rows=43146) (actual time=57.6..93.4 rows=20000 loops=1)
    -> Filter: ((pm_work_item.del_flag = 0) and (pm_work_item.type_code = 'bug') and (pm_work_item.project_id = 71001))  (cost=1489 rows=43146) (actual time=0.0206..54.4 rows=20000 loops=1)
        -> Index lookup on pm_work_item using idx_pm_work_item_status (status='open')  (cost=1489 rows=43146) (actual time=0.0175..50.8 rows=25000 loops=1)

-> Sort row IDs: pm_work_item.update_time DESC  (cost=1489 rows=43146) (actual time=55.1..93.9 rows=20000 loops=1)
    -> Filter: ((pm_work_item.del_flag = 0) and (pm_work_item.type_code = 'bug') and (pm_work_item.project_id = 71001))  (cost=1489 rows=43146) (actual time=0.151..51.6 rows=20000 loops=1)
        -> Index lookup on pm_work_item using idx_pm_work_item_status (status='open')  (cost=1489 rows=43146) (actual time=0.148..48.2 rows=25000 loops=1)

-> Sort row IDs: pm_work_item.update_time DESC  (cost=1489 rows=43146) (actual time=64.6..102 rows=20000 loops=1)
    -> Filter: ((pm_work_item.del_flag = 0) and (pm_work_item.type_code = 'bug') and (pm_work_item.project_id = 71001))  (cost=1489 rows=43146) (actual time=0.0214..59.4 rows=20000 loops=1)
        -> Index lookup on pm_work_item using idx_pm_work_item_status (status='open')  (cost=1489 rows=43146) (actual time=0.0188..56 rows=25000 loops=1)

-> Sort row IDs: pm_work_item.update_time DESC  (cost=1489 rows=43146) (actual time=55.9..90.3 rows=20000 loops=1)
    -> Filter: ((pm_work_item.del_flag = 0) and (pm_work_item.type_code = 'bug') and (pm_work_item.project_id = 71001))  (cost=1489 rows=43146) (actual time=0.0651..52.6 rows=20000 loops=1)
        -> Index lookup on pm_work_item using idx_pm_work_item_status (status='open')  (cost=1489 rows=43146) (actual time=0.0626..49.1 rows=25000 loops=1)

-> Sort row IDs: pm_work_item.update_time DESC  (cost=1489 rows=43146) (actual time=58.4..96.6 rows=20000 loops=1)
    -> Filter: ((pm_work_item.del_flag = 0) and (pm_work_item.type_code = 'bug') and (pm_work_item.project_id = 71001))  (cost=1489 rows=43146) (actual time=0.0184..55 rows=20000 loops=1)
        -> Index lookup on pm_work_item using idx_pm_work_item_status (status='open')  (cost=1489 rows=43146) (actual time=0.016..51.3 rows=25000 loops=1)

bench_board50
-> Limit: 50 row(s)  (cost=16827 rows=50) (actual time=0.238..0.627 rows=50 loops=1)
    -> Filter: ((pm_work_item.`status` = 'open') and (pm_work_item.type_code = 'bug'))  (cost=16827 rows=2157) (actual time=0.237..0.623 rows=50 loops=1)
        -> Index range scan on pm_work_item using idx_pm_work_item_list_time over (project_id = 71001 AND del_flag = 0) (reverse), with index condition: ((pm_work_item.del_flag = 0) and (pm_work_item.project_id = 71001))  (cost=16827 rows=49056) (actual time=0.232..0.601 rows=249 loops=1)

-> Limit: 50 row(s)  (cost=16827 rows=50) (actual time=0.0681..0.492 rows=50 loops=1)
    -> Filter: ((pm_work_item.`status` = 'open') and (pm_work_item.type_code = 'bug'))  (cost=16827 rows=2157) (actual time=0.0678..0.489 rows=50 loops=1)
        -> Index range scan on pm_work_item using idx_pm_work_item_list_time over (project_id = 71001 AND del_flag = 0) (reverse), with index condition: ((pm_work_item.del_flag = 0) and (pm_work_item.project_id = 71001))  (cost=16827 rows=49056) (actual time=0.0657..0.47 rows=249 loops=1)

-> Limit: 50 row(s)  (cost=16827 rows=50) (actual time=0.0621..0.391 rows=50 loops=1)
    -> Filter: ((pm_work_item.`status` = 'open') and (pm_work_item.type_code = 'bug'))  (cost=16827 rows=2157) (actual time=0.0617..0.388 rows=50 loops=1)
        -> Index range scan on pm_work_item using idx_pm_work_item_list_time over (project_id = 71001 AND del_flag = 0) (reverse), with index condition: ((pm_work_item.del_flag = 0) and (pm_work_item.project_id = 71001))  (cost=16827 rows=49056) (actual time=0.0597..0.37 rows=249 loops=1)

-> Limit: 50 row(s)  (cost=16827 rows=50) (actual time=0.059..0.408 rows=50 loops=1)
    -> Filter: ((pm_work_item.`status` = 'open') and (pm_work_item.type_code = 'bug'))  (cost=16827 rows=2157) (actual time=0.0588..0.406 rows=50 loops=1)
        -> Index range scan on pm_work_item using idx_pm_work_item_list_time over (project_id = 71001 AND del_flag = 0) (reverse), with index condition: ((pm_work_item.del_flag = 0) and (pm_work_item.project_id = 71001))  (cost=16827 rows=49056) (actual time=0.057..0.387 rows=249 loops=1)

-> Limit: 50 row(s)  (cost=16827 rows=50) (actual time=0.0637..0.47 rows=50 loops=1)
    -> Filter: ((pm_work_item.`status` = 'open') and (pm_work_item.type_code = 'bug'))  (cost=16827 rows=2157) (actual time=0.0635..0.467 rows=50 loops=1)
        -> Index range scan on pm_work_item using idx_pm_work_item_list_time over (project_id = 71001 AND del_flag = 0) (reverse), with index condition: ((pm_work_item.del_flag = 0) and (pm_work_item.project_id = 71001))  (cost=16827 rows=49056) (actual time=0.0573..0.447 rows=249 loops=1)

-> Limit: 50 row(s)  (cost=16827 rows=50) (actual time=0.0577..0.422 rows=50 loops=1)
    -> Filter: ((pm_work_item.`status` = 'open') and (pm_work_item.type_code = 'bug'))  (cost=16827 rows=2157) (actual time=0.0575..0.419 rows=50 loops=1)
        -> Index range scan on pm_work_item using idx_pm_work_item_list_time over (project_id = 71001 AND del_flag = 0) (reverse), with index condition: ((pm_work_item.del_flag = 0) and (pm_work_item.project_id = 71001))  (cost=16827 rows=49056) (actual time=0.0557..0.402 rows=249 loops=1)

bench_activity
-> Limit: 50 row(s)  (cost=1100 rows=50) (actual time=0.756..0.833 rows=50 loops=1)
    -> Index lookup on pm_work_item_activity using idx_pm_work_item_activity (work_item_id=1) (reverse)  (cost=1100 rows=1000) (actual time=0.755..0.83 rows=50 loops=1)

-> Limit: 50 row(s)  (cost=1099 rows=50) (actual time=0.00936..0.136 rows=50 loops=1)
    -> Index lookup on pm_work_item_activity using idx_pm_work_item_activity (work_item_id=1) (reverse)  (cost=1099 rows=1000) (actual time=0.00914..0.133 rows=50 loops=1)

-> Limit: 50 row(s)  (cost=1099 rows=50) (actual time=0.00887..0.0815 rows=50 loops=1)
    -> Index lookup on pm_work_item_activity using idx_pm_work_item_activity (work_item_id=1) (reverse)  (cost=1099 rows=1000) (actual time=0.00867..0.0788 rows=50 loops=1)

-> Limit: 50 row(s)  (cost=1099 rows=50) (actual time=0.00834..0.0819 rows=50 loops=1)
    -> Index lookup on pm_work_item_activity using idx_pm_work_item_activity (work_item_id=1) (reverse)  (cost=1099 rows=1000) (actual time=0.00817..0.0792 rows=50 loops=1)

-> Limit: 50 row(s)  (cost=1099 rows=50) (actual time=0.00851..0.0806 rows=50 loops=1)
    -> Index lookup on pm_work_item_activity using idx_pm_work_item_activity (work_item_id=1) (reverse)  (cost=1099 rows=1000) (actual time=0.00828..0.0779 rows=50 loops=1)

-> Limit: 50 row(s)  (cost=1099 rows=50) (actual time=0.00796..0.0803 rows=50 loops=1)
    -> Index lookup on pm_work_item_activity using idx_pm_work_item_activity (work_item_id=1) (reverse)  (cost=1099 rows=1000) (actual time=0.00779..0.0777 rows=50 loops=1)

bench_act_count
-> Aggregate: count(0)  (cost=201 rows=1) (actual time=0.153..0.153 rows=1 loops=1)
    -> Covering index lookup on pm_work_item_activity using idx_pm_work_item_activity (work_item_id=1)  (cost=101 rows=1000) (actual time=0.0204..0.121 rows=1000 loops=1)

-> Aggregate: count(0)  (cost=201 rows=1) (actual time=0.148..0.148 rows=1 loops=1)
    -> Covering index lookup on pm_work_item_activity using idx_pm_work_item_activity (work_item_id=1)  (cost=101 rows=1000) (actual time=0.0189..0.118 rows=1000 loops=1)

-> Aggregate: count(0)  (cost=201 rows=1) (actual time=0.15..0.15 rows=1 loops=1)
    -> Covering index lookup on pm_work_item_activity using idx_pm_work_item_activity (work_item_id=1)  (cost=101 rows=1000) (actual time=0.0193..0.119 rows=1000 loops=1)

-> Aggregate: count(0)  (cost=201 rows=1) (actual time=0.146..0.147 rows=1 loops=1)
    -> Covering index lookup on pm_work_item_activity using idx_pm_work_item_activity (work_item_id=1)  (cost=101 rows=1000) (actual time=0.019..0.116 rows=1000 loops=1)

-> Aggregate: count(0)  (cost=201 rows=1) (actual time=0.148..0.148 rows=1 loops=1)
    -> Covering index lookup on pm_work_item_activity using idx_pm_work_item_activity (work_item_id=1)  (cost=101 rows=1000) (actual time=0.0192..0.118 rows=1000 loops=1)

-> Aggregate: count(0)  (cost=201 rows=1) (actual time=0.148..0.148 rows=1 loops=1)
    -> Covering index lookup on pm_work_item_activity using idx_pm_work_item_activity (work_item_id=1)  (cost=101 rows=1000) (actual time=0.0191..0.118 rows=1000 loops=1)

bench_no_type
-> Limit: 50 row(s)  (cost=1958 rows=50) (actual time=183..183 rows=50 loops=1)
    -> Sort row IDs: pm_work_item.create_time DESC, pm_work_item.id DESC, limit input to 50 row(s) per chunk  (cost=1958 rows=49056) (actual time=183..183 rows=50 loops=1)
        -> Filter: (pm_work_item.del_flag = 0)  (cost=1958 rows=49056) (actual time=0.0361..160 rows=100000 loops=1)
            -> Index lookup on pm_work_item using uk_pm_work_item_project_id_item_no (project_id=71001)  (cost=1958 rows=49056) (actual time=0.0355..154 rows=100000 loops=1)

-> Limit: 50 row(s)  (cost=1958 rows=50) (actual time=197..197 rows=50 loops=1)
    -> Sort row IDs: pm_work_item.create_time DESC, pm_work_item.id DESC, limit input to 50 row(s) per chunk  (cost=1958 rows=49056) (actual time=197..197 rows=50 loops=1)
        -> Filter: (pm_work_item.del_flag = 0)  (cost=1958 rows=49056) (actual time=0.016..173 rows=100000 loops=1)
            -> Index lookup on pm_work_item using uk_pm_work_item_project_id_item_no (project_id=71001)  (cost=1958 rows=49056) (actual time=0.0151..166 rows=100000 loops=1)

-> Limit: 50 row(s)  (cost=1958 rows=50) (actual time=185..185 rows=50 loops=1)
    -> Sort row IDs: pm_work_item.create_time DESC, pm_work_item.id DESC, limit input to 50 row(s) per chunk  (cost=1958 rows=49056) (actual time=185..185 rows=50 loops=1)
        -> Filter: (pm_work_item.del_flag = 0)  (cost=1958 rows=49056) (actual time=0.015..164 rows=100000 loops=1)
            -> Index lookup on pm_work_item using uk_pm_work_item_project_id_item_no (project_id=71001)  (cost=1958 rows=49056) (actual time=0.0142..157 rows=100000 loops=1)

-> Limit: 50 row(s)  (cost=1958 rows=50) (actual time=182..182 rows=50 loops=1)
    -> Sort row IDs: pm_work_item.create_time DESC, pm_work_item.id DESC, limit input to 50 row(s) per chunk  (cost=1958 rows=49056) (actual time=182..182 rows=50 loops=1)
        -> Filter: (pm_work_item.del_flag = 0)  (cost=1958 rows=49056) (actual time=0.0145..162 rows=100000 loops=1)
            -> Index lookup on pm_work_item using uk_pm_work_item_project_id_item_no (project_id=71001)  (cost=1958 rows=49056) (actual time=0.0137..154 rows=100000 loops=1)

-> Limit: 50 row(s)  (cost=1958 rows=50) (actual time=182..182 rows=50 loops=1)
    -> Sort row IDs: pm_work_item.create_time DESC, pm_work_item.id DESC, limit input to 50 row(s) per chunk  (cost=1958 rows=49056) (actual time=182..182 rows=50 loops=1)
        -> Filter: (pm_work_item.del_flag = 0)  (cost=1958 rows=49056) (actual time=0.0158..161 rows=100000 loops=1)
            -> Index lookup on pm_work_item using uk_pm_work_item_project_id_item_no (project_id=71001)  (cost=1958 rows=49056) (actual time=0.0151..154 rows=100000 loops=1)

-> Limit: 50 row(s)  (cost=1958 rows=50) (actual time=204..204 rows=50 loops=1)
    -> Sort row IDs: pm_work_item.create_time DESC, pm_work_item.id DESC, limit input to 50 row(s) per chunk  (cost=1958 rows=49056) (actual time=204..204 rows=50 loops=1)
        -> Filter: (pm_work_item.del_flag = 0)  (cost=1958 rows=49056) (actual time=0.0156..182 rows=100000 loops=1)
            -> Index lookup on pm_work_item using uk_pm_work_item_project_id_item_no (project_id=71001)  (cost=1958 rows=49056) (actual time=0.0149..173 rows=100000 loops=1)

pmreview.pm_work_item	analyze	status	OK
pmreview.lab_opt	analyze	status	OK
bench_after_board50
-> Limit: 50 row(s)  (cost=5437 rows=50) (actual time=0.102..0.208 rows=50 loops=1)
    -> Index lookup on pm_work_item using ix_lab_board (project_id=71001, type_code='bug', del_flag=0, status='open') (reverse)  (cost=5437 rows=39698) (actual time=0.101..0.204 rows=50 loops=1)

-> Limit: 50 row(s)  (cost=5437 rows=50) (actual time=0.071..0.127 rows=50 loops=1)
    -> Index lookup on pm_work_item using ix_lab_board (project_id=71001, type_code='bug', del_flag=0, status='open') (reverse)  (cost=5437 rows=39698) (actual time=0.0706..0.124 rows=50 loops=1)

-> Limit: 50 row(s)  (cost=5437 rows=50) (actual time=0.0589..0.112 rows=50 loops=1)
    -> Index lookup on pm_work_item using ix_lab_board (project_id=71001, type_code='bug', del_flag=0, status='open') (reverse)  (cost=5437 rows=39698) (actual time=0.0587..0.109 rows=50 loops=1)

-> Limit: 50 row(s)  (cost=5437 rows=50) (actual time=0.0575..0.109 rows=50 loops=1)
    -> Index lookup on pm_work_item using ix_lab_board (project_id=71001, type_code='bug', del_flag=0, status='open') (reverse)  (cost=5437 rows=39698) (actual time=0.057..0.106 rows=50 loops=1)

-> Limit: 50 row(s)  (cost=5437 rows=50) (actual time=0.0578..0.109 rows=50 loops=1)
    -> Index lookup on pm_work_item using ix_lab_board (project_id=71001, type_code='bug', del_flag=0, status='open') (reverse)  (cost=5437 rows=39698) (actual time=0.0576..0.106 rows=50 loops=1)

-> Limit: 50 row(s)  (cost=5437 rows=50) (actual time=0.0558..0.107 rows=50 loops=1)
    -> Index lookup on pm_work_item using ix_lab_board (project_id=71001, type_code='bug', del_flag=0, status='open') (reverse)  (cost=5437 rows=39698) (actual time=0.0556..0.104 rows=50 loops=1)

bench_after_no_type
-> Limit: 50 row(s)  (cost=63726 rows=50) (actual time=0.0165..0.106 rows=50 loops=1)
    -> Index range scan on pm_work_item using ix_lab_project over (project_id = 71001 AND del_flag = 0) (reverse), with index condition: ((pm_work_item.del_flag = 0) and (pm_work_item.project_id = 71001))  (cost=63726 rows=49056) (actual time=0.0158..0.103 rows=50 loops=1)

-> Limit: 50 row(s)  (cost=63726 rows=50) (actual time=0.0683..0.157 rows=50 loops=1)
    -> Index range scan on pm_work_item using ix_lab_project over (project_id = 71001 AND del_flag = 0) (reverse), with index condition: ((pm_work_item.del_flag = 0) and (pm_work_item.project_id = 71001))  (cost=63726 rows=49056) (actual time=0.0681..0.154 rows=50 loops=1)

-> Limit: 50 row(s)  (cost=63726 rows=50) (actual time=0.0112..0.0921 rows=50 loops=1)
    -> Index range scan on pm_work_item using ix_lab_project over (project_id = 71001 AND del_flag = 0) (reverse), with index condition: ((pm_work_item.del_flag = 0) and (pm_work_item.project_id = 71001))  (cost=63726 rows=49056) (actual time=0.0109..0.0893 rows=50 loops=1)

-> Limit: 50 row(s)  (cost=63726 rows=50) (actual time=0.0109..0.26 rows=50 loops=1)
    -> Index range scan on pm_work_item using ix_lab_project over (project_id = 71001 AND del_flag = 0) (reverse), with index condition: ((pm_work_item.del_flag = 0) and (pm_work_item.project_id = 71001))  (cost=63726 rows=49056) (actual time=0.0107..0.257 rows=50 loops=1)

-> Limit: 50 row(s)  (cost=63726 rows=50) (actual time=0.0123..0.0937 rows=50 loops=1)
    -> Index range scan on pm_work_item using ix_lab_project over (project_id = 71001 AND del_flag = 0) (reverse), with index condition: ((pm_work_item.del_flag = 0) and (pm_work_item.project_id = 71001))  (cost=63726 rows=49056) (actual time=0.012..0.0911 rows=50 loops=1)

-> Limit: 50 row(s)  (cost=63726 rows=50) (actual time=0.0111..0.284 rows=50 loops=1)
    -> Index range scan on pm_work_item using ix_lab_project over (project_id = 71001 AND del_flag = 0) (reverse), with index condition: ((pm_work_item.del_flag = 0) and (pm_work_item.project_id = 71001))  (cost=63726 rows=49056) (actual time=0.0109..0.281 rows=50 loops=1)

bench_projected
-> Aggregate: count(0)  (cost=460 rows=1) (actual time=3.7..3.7 rows=1 loops=1)
    -> Nested loop inner join  (cost=455 rows=49.5) (actual time=0.0369..3.66 rows=792 loops=1)
        -> Covering index lookup on f using PRIMARY (project_id=71001, field_id=405, opt='critical')  (cost=108 rows=990) (actual time=0.0275..0.392 rows=990 loops=1)
        -> Filter: ((w.del_flag = 0) and (w.type_code = 'bug') and (w.project_id = 71001))  (cost=0.25 rows=0.05) (actual time=0.00313..0.00319 rows=0.8 loops=990)
            -> Single-row index lookup on w using PRIMARY (id=f.item_id)  (cost=0.25 rows=1) (actual time=0.00293..0.00295 rows=1 loops=990)

-> Aggregate: count(0)  (cost=460 rows=1) (actual time=2.98..2.98 rows=1 loops=1)
    -> Nested loop inner join  (cost=455 rows=49.5) (actual time=0.0331..2.89 rows=792 loops=1)
        -> Covering index lookup on f using PRIMARY (project_id=71001, field_id=405, opt='critical')  (cost=108 rows=990) (actual time=0.0267..0.296 rows=990 loops=1)
        -> Filter: ((w.del_flag = 0) and (w.type_code = 'bug') and (w.project_id = 71001))  (cost=0.25 rows=0.05) (actual time=0.00244..0.0025 rows=0.8 loops=990)
            -> Single-row index lookup on w using PRIMARY (id=f.item_id)  (cost=0.25 rows=1) (actual time=0.00225..0.00227 rows=1 loops=990)

-> Aggregate: count(0)  (cost=460 rows=1) (actual time=2.75..2.75 rows=1 loops=1)
    -> Nested loop inner join  (cost=455 rows=49.5) (actual time=0.0326..2.72 rows=792 loops=1)
        -> Covering index lookup on f using PRIMARY (project_id=71001, field_id=405, opt='critical')  (cost=108 rows=990) (actual time=0.0269..0.398 rows=990 loops=1)
        -> Filter: ((w.del_flag = 0) and (w.type_code = 'bug') and (w.project_id = 71001))  (cost=0.25 rows=0.05) (actual time=0.00217..0.00223 rows=0.8 loops=990)
            -> Single-row index lookup on w using PRIMARY (id=f.item_id)  (cost=0.25 rows=1) (actual time=0.00197..0.00199 rows=1 loops=990)

-> Aggregate: count(0)  (cost=460 rows=1) (actual time=2.56..2.56 rows=1 loops=1)
    -> Nested loop inner join  (cost=455 rows=49.5) (actual time=0.0322..2.52 rows=792 loops=1)
        -> Covering index lookup on f using PRIMARY (project_id=71001, field_id=405, opt='critical')  (cost=108 rows=990) (actual time=0.0267..0.299 rows=990 loops=1)
        -> Filter: ((w.del_flag = 0) and (w.type_code = 'bug') and (w.project_id = 71001))  (cost=0.25 rows=0.05) (actual time=0.00205..0.00211 rows=0.8 loops=990)
            -> Single-row index lookup on w using PRIMARY (id=f.item_id)  (cost=0.25 rows=1) (actual time=0.00185..0.00187 rows=1 loops=990)

-> Aggregate: count(0)  (cost=460 rows=1) (actual time=2.41..2.41 rows=1 loops=1)
    -> Nested loop inner join  (cost=455 rows=49.5) (actual time=0.0316..2.38 rows=792 loops=1)
        -> Covering index lookup on f using PRIMARY (project_id=71001, field_id=405, opt='critical')  (cost=108 rows=990) (actual time=0.026..0.324 rows=990 loops=1)
        -> Filter: ((w.del_flag = 0) and (w.type_code = 'bug') and (w.project_id = 71001))  (cost=0.25 rows=0.05) (actual time=0.0019..0.00196 rows=0.8 loops=990)
            -> Single-row index lookup on w using PRIMARY (id=f.item_id)  (cost=0.25 rows=1) (actual time=0.0017..0.00173 rows=1 loops=990)

-> Aggregate: count(0)  (cost=460 rows=1) (actual time=2.34..2.34 rows=1 loops=1)
    -> Nested loop inner join  (cost=455 rows=49.5) (actual time=0.0314..2.3 rows=792 loops=1)
        -> Covering index lookup on f using PRIMARY (project_id=71001, field_id=405, opt='critical')  (cost=108 rows=990) (actual time=0.026..0.304 rows=990 loops=1)
        -> Filter: ((w.del_flag = 0) and (w.type_code = 'bug') and (w.project_id = 71001))  (cost=0.25 rows=0.05) (actual time=0.00184..0.0019 rows=0.8 loops=990)
            -> Single-row index lookup on w using PRIMARY (id=f.item_id)  (cost=0.25 rows=1) (actual time=0.00162..0.00165 rows=1 loops=990)
```

</details>
