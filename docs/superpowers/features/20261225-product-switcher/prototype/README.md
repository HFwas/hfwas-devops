# 产品与服务原型评审

> 日期：2026-12-25
> 版本：v0.3

### 变更记录

| 版本 | 日期 | 变更说明 |
|------|------|----------|
| v0.1 | 2026-12-25 | 初版：产品与服务原型评审 |
| v0.2 | 2026-12-25 | 调整分类与文字目录，增加会话收藏和快捷入口 |
| v0.3 | 2026-12-25 | 产品行悬停和聚焦使用 8% 主色，当前项使用 15% 主色，混合卡片底色，记录冻结依据 |

---

双击 index.html，默认 O01_Catalog_Dialog 覆盖 P01_Pipelines_Desktop。?state=default&overlay=catalog&capture=1#/pipeline/pipelines 可直达，overlay=none 关闭，theme=dark 暗色。URL hash 等于目标 path，跳转只模拟标题。ASSUMPTION：分类重置搜索；校验及异常属于演示。
## 画板
在 prototype 目录执行以下命令，替换 state 和输出名。
```bash
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless --hide-scrollbars --force-device-scale-factor=2 --window-size=1440,900 --screenshot=shots/01-catalog-default.png "file://$PWD/index.html?capture=1&state=default#/pipeline/pipelines"
```
- 01-catalog-default.png → state=default
- 02-catalog-category.png → state=category
- 03-catalog-search.png → state=search
- 04-catalog-empty.png → state=empty
- 05-catalog-loading.png → state=loading
- 06-catalog-error.png → state=error
- 07-catalog-network.png → state=network
- 08-catalog-permission.png → state=permission
- 09-catalog-invalid.png → state=invalid
- 10-catalog-dense.png → state=dense
- 11-catalog-long.png → state=long
- 12-catalog-dark.png → state=dark
- 13-catalog-closed.png → state=closed
## 评审记录
|版本|日期|评审人|结论|冻结提交|备注|
|---|---|---|---|---|---|
|v0.1|2026-12-25|产品、前端、测试待评|待评审|无|未冻结|

## v0.2 目录交互
侧栏 240px，右侧浅色底、标题说明、下划线搜索和无边框三列分组。产品名下展示说明，流水线和工作流附已有配置入口。悬停或键盘聚焦显示星标，触屏常显。我的收藏只保存本页会话中的可用产品，刷新重置，不发请求。搜索限定当前收藏视图或全部目录。
评审记录：v0.2 待产品、前端、测试评审，未冻结。新增 14-catalog-hover.png、15-catalog-favorites.png、16-catalog-unstarred.png，state 同文件名末段。

## v0.3 冻结记录
2026-12-25 用户确认按此实施。前端核对 Dialog、Button、Input 与路由，测试核对 16 态，静态目录的加载与请求错误仅演示。冻结 v0.3，基线 dfbcbe6，未提交，HTML SHA256 d184b70017016125e06fcfdba326a65e8d9b0f68a7b62e14921b80760c69a275。
