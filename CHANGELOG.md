# Changelog

本项目遵循 [语义化版本 2.0.0](https://semver.org/lang/zh-CN/)。在 `CHANGELOG.md` 中对应版本号标题下的说明会在推送标签时自动写入 GitHub Release。

## [1.0.2]

- 修复 `theme.tar.gz` 打包目录结构：将 `theme.json`、`preview.png` 与 `dist/` 直接置于归档根目录，符合极简探针 Hub `frontend::publish` 校验规范并输出标准 `theme.tar.gz.sha256`。
- 1:1 对齐极简探针后端真实字段（`/api/me` 的 `authed` / `history_days`、节点的 `month_rx` / `month_tx` / `expires_in` / `cpu_name`，以及从 `/api/nodes/:id/metrics?series=ping` 限流同步真实 18 格延迟与丢包记录）。
- 在 `README.md` 中补充主看板、多风格设置面板、极光融合及详情弹窗实机高清预览图。

## [1.0.1]

- 新增节点卡片「延迟 + 丢包」双栏 18 方格实时状态条，鼠标悬停零延迟（0ms）弹出精确数值与采样时间。
- 将顶栏风格预设、布局视图、渲染引擎与光学微调统一收纳至右上角纯图标「设置」弹出面板，并新增纯图标「管理后台」快捷入口。
- 解除顶栏固定定位，改为随页面自然滚动，保持通透一致的液态光学衬底质感。
- 添加 GNU GPL v3.0 开源协议与基于 Git Tag 自动构建发布的 GitHub Actions 工作流。

## [1.0.0]

- 基于 `@cruxgarden/plasma-ui` WebGL2 液态光学画布实现完整六种预设风格（`Lumen` / `Studio` / `Slate` / `Aqua` / `Neon` / `Entropy`）。
- 采用 `Surface-on-Plate` 双层光学结构，兼顾边缘液态融合折射与高对比等宽遥测读数。
- 支持机群聚落液态桥接、规整栅格、容器自适应紧凑表格与 24px 网格自由拖拽画布四种布局，并在窄屏与低功耗环境提供 `60fps Lite Glass` 自动降级。
- 内置双栏 18 方格「延迟 + 丢包」状态条（支持 0ms 零延迟悬停弹出精确数值与采样时间）以及资源与三网延迟历史抽屉。
- 顶栏精简为随页面自然滚动的胶囊栏，统一收纳外观与视图设置，并提供纯图标管理后台快捷入口。
