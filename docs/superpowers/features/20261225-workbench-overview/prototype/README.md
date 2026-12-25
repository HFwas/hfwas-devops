# 工作台原型评审

> 日期：2026-12-25
> 版本：v0.2

### 变更记录

| 版本 | 日期 | 变更说明 |
|------|------|----------|
| v0.1 | 2026-12-25 | 初版：工作台原型评审 |
| v0.2 | 2026-12-25 | 登记 v0.1 原型冻结与数据口径 |

---

P01_Workbench_Desktop 对应 /workbench，双击 index.html。查询参数放在 #/workbench 前，state 对应画板末段，overlay=task 打开 O01_Task_Dialog，theme=dark 切换主题，capture=1 隐藏标识。产品 hash 对应现有路径，只演示跳转和返回。所有统计为示例。
## 画板与截图
在 prototype 目录运行，替换状态名和输出文件。
```bash
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless --hide-scrollbars --window-size=1440,900 --force-device-scale-factor=2 --screenshot=shots/01-workbench-default.png "file://$PWD/index.html?capture=1&state=default#/workbench"
```
- 01-workbench-default.png
- 02-workbench-category.png
- 03-workbench-search.png
- 04-workbench-empty.png
- 05-workbench-loading.png
- 06-workbench-error.png
- 07-workbench-network.png
- 08-workbench-permission.png
- 09-workbench-invalid.png
- 10-workbench-dense.png
- 11-workbench-long.png
- 12-workbench-dark.png
- 13-workbench-detail.png
- 14-workbench-destination.png
- 15-workbench-missing.png
## 评审记录
|版本|日期|评审人|结论|冻结提交|备注|
|---|---|---|---|---|---|
|v0.1|2026-12-25|产品、前端、测试待评|待评审|无|确认侧栏收起、统计范围与入口|

## 冻结记录与数据决策
2026-12-25 用户确认实施 v0.1，前端核对现有组件与路由，测试核对 15 态。基线 66e6c17，HTML 未单独提交，SHA256 4c16c7c62570a592221cdfe3d34ea23fffa454de7bf9482a3995ae6fdbb7ea92。原型内容版本 v0.1 不变。
正式版按登录用户和租户记录本次标签页最近六个产品。事项按 assignee_id EQ 当前用户查询租户内最新 60 项，状态在结果内过滤，项目名用项目列表映射，缺失显示项目编号。流水线列表按更新时间取前 20 条，每条取末次结果，按运行时间倒序取最近 7 条成功或失败，其他状态只在最近记录展示。标明样本范围，不推断全部运行。各区独立加载与重试，不改接口。真实跳转使用原有路由。