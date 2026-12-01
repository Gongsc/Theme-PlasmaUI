# Changelog

本项目遵循 [语义化版本 2.0.0](https://semver.org/lang/zh-CN/)。在 `CHANGELOG.md` 中对应版本号标题下的说明会在推送标签时自动写入 GitHub Release。

## [1.0.0]

- 基于 `@cruxgarden/plasma-ui` WebGL2 液态光学画布实现完整六种预设风格（`Lumen` / `Studio` / `Slate` / `Aqua` / `Neon` / `Entropy`）。
- 采用 `Surface-on-Plate` 双层光学结构，兼顾边缘液态融合折射与高对比等宽遥测读数。
- 支持机群聚落液态桥接、规整栅格、容器自适应紧凑表格与 24px 网格自由拖拽画布四种布局，并在窄屏与低功耗环境提供 `60fps Lite Glass` 自动降级。
- 内置双栏 18 方格「延迟 + 丢包」状态条（支持 0ms 零延迟悬停弹出精确数值与采样时间）以及资源与三网延迟历史抽屉。
- 顶栏精简为随页面自然滚动的胶囊栏，统一收纳外观与视图设置，并提供纯图标管理后台快捷入口。
