# PlasmaProbe · 极简探针液态光学主题

基于 [`@cruxgarden/plasma-ui`](https://cruxgarden.github.io/plasma-ui/#playground) 共享 WebGL2 液态光学画布开发的 **极简探针（[`monitor-probe/monitor`](https://github.com/monitor-probe/monitor)）** 主题，完整复刻并深度适配官方 Playground 的全部六种视觉预设。

## 界面预览

### 主看板总览（默认 `Lumen` 预设 · 机群液态聚落）

![PlasmaProbe Lumen 主看板预览](./docs/screenshots/lumen-overview.jpg)

### 多风格切换、极光融合与节点遥测详情

| `Neon` 余烬霓虹风格 + 统一设置面板 | `Entropy` 极光熵流大融合 + 游离液滴 |
| :---: | :---: |
| ![Neon 风格与设置面板](./docs/screenshots/neon-settings.jpg) | ![Entropy 极光融合风格](./docs/screenshots/entropy-aurora.jpg) |

| 节点历史资源与多线 TCP Ping 详情抽屉 | 六大预设风格同节点视觉矩阵 |
| :---: | :---: |
| ![节点历史遥测详情弹窗](./docs/screenshots/node-detail.jpg) | ![六种预设风格对比](./docs/screenshots/six-presets-matrix.jpg) |

## 六种预设风格

1. **`Lumen`（流光原境 · 默认）**：`mood="tidal"`，零雾度高折射液态水晶 + 全光谱彩虹折射边缘。
2. **`Studio`（暗房亚克力）**：`mood="tidal"`，高雾度黑曜烟熏磨砂玻璃，专为 7×24h 运维大屏长驻盯盘降噪设计。
3. **`Slate`（岩板极简）**：`mood="tidal"`（静默流场），100% 不透明哑光深灰蓝实体岩板，零折射零色散。
4. **`Aqua`（清泉透镜）**：`mood="tidal"`（零颗粒），纯水光学弯曲透镜与 `0.35` 极细水痕轮廓。
5. **`Neon`（余烬霓虹）**：`mood="ember"`，深绯红熔岩等高线搭配暗紫梅玻璃与 `#ff2d95` 洋红霓虹发光边。
6. **`Entropy`（极光熵流）**：`mood="aurora"`，极光绿紫流场、`56px` 宽距有机液态大融合与游离环境液滴。

## 核心特性

- **Surface-on-Plate 双层可读性光学结构**：外层 `<Plasma>` 承载液态融合与边缘折射，内层 `.pp-plate` 深色消光衬底确保等宽遥测读数达到 WCAG AAA 高对比度。
- **双栏 18 方格「延迟 + 丢包」状态条**：按探测周期聚合多线路延迟与丢包率并按阈值分色，鼠标悬停零延迟（0ms）弹出各探测任务分线路延迟/丢包明细与采样时间。
- **四种机群视图与统一设置收纳**：支持 `聚落`（同分组/同地域卡片自动液态桥接）、`栅格`、`紧凑`（容器查询自适应排序表）与 `画布`（24px 网格自由拖拽融合），管理员登录状态下支持直接在设置面板一键保存为全站默认外观。
- **完整对齐极简探针官方主题规范**：
  - 同源对接 `/api/me`、`/api/nodes`、`/api/nodes/{id}/metrics`、`/api/ws?gzip`（串行 `DecompressionStream('gzip')` 解码 + 10s 静默看门狗 + 5s HTTP 轮询自动降级 + 标签页切出暂停）与 `/api/themes/plasma-probe/config`（`GET` / `PUT`）。
  - 精确处理「未接入」、「刚连上采集中」、「离线（`last_seen_ago`）」三态，兼容 `expires_in`、`month_used`、`traffic_base`（`1000` / `1024`）及 `history_days` 动态历史窗口，内置 `/favicon.svg` 与 `/apple-touch-icon.png` 供服务端自定义图标替换与 ETag 戳记。
- **60fps Lite Glass 自动降级**：窄屏移动端（`< 768px`）或手动切换时自动卸载 WebGL2 着色器，改用同色系 CSS 液态拟态层实现满帧低功耗浏览。

## 客户端路由说明

极简探针未命中的前端路径（除 `/api/*` 与 `/admin/*` 外）均回退到主题 `index.html`，本主题支持以下客户端路由与参数：

- `/`：监控状态页主看板。
- `/node/{id}`：直接打开指定节点 ID 的历史资源与多线延迟详情抽屉（支持浏览器前进/后退与链接分享）。
- `/?preset=lumen|studio|slate|aqua|neon|entropy`：临时指定打开时的光学预设风格。

## 安装与本地开发

### 极简探针安装

1. **后台从 GitHub 在线安装（推荐）**：登录极简探针 `/admin/` 管理后台，在「主题」页面填入仓库地址：
   ```text
   https://github.com/Gongsc/Theme-PlasmaUI
   ```
2. **后台上传安装包**：从 [Releases](https://github.com/Gongsc/Theme-PlasmaUI/releases) 下载 `theme.tar.gz`（切勿下载 Source code），在后台「主题」页点击上传安装。

### 本地开发与打包

```bash
# 安装依赖
pnpm install

# 启动本地实时预览（自动启用多节点动态演示流，也可通过 ?preset=neon 直达指定风格）
pnpm dev

# 构建生产静态产物并打包 theme.tar.gz
pnpm pack:theme
```

## 开源协议

本项目基于 [GNU General Public License v3.0 (GPL-3.0)](./LICENSE) 协议开源。

Copyright (C) 2026 gongsichao
