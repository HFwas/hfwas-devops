# 系统字段变更

> 日期：2026-12-14
> 版本：v0.2

### 变更记录

| 版本 | 日期 | 变更说明 |
|---|---|---|
| v0.1 | 2026-12-14 | 登记后端改造与回归 |
| v0.2 | 2026-12-14 | 补充实现与独立校验结果 |

---

## 计划与实现
设计 §1 新增 field/SystemFieldRegistry，接入 FieldDefinitionService、ProjectIssueTypeService、FieldSchemeService。§2 接入 FieldResolver、QueryEngine、StatusDefinitionService、TransitionConditionEvaluator、TransitionPostFunctionMetaService、TransitionValidatorExecutor、WorkItemWriteService、WorkItemChangeDetector、WorkItemFieldApplicator、WorkItemIoValueCodec。§3 新增 SystemFieldRegistryTest，更新 ProjectIssueTypeServiceTest。纯后端重构，豁免页面原型。

## 校验结果
通过。上述 16 个 Java 文件已按计划实现，无计划外偏差。注册中心声明 11 个布局字段，另含技术列，导入初态保持专用处理。原实现 TC01 保存 7 项，TC03 首项返回 9。修复后独立 agent 核对四份文档和实际变更，TC01–03 均通过，未发现阻断性差异。mvn -B -f backend/pom.xml -pl pm-core -am test 共 66 项，失败、错误、跳过均为 0。git diff --check backend/pm-core 通过。未做 HTTP 联调。
