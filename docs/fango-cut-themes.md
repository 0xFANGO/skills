# fango-cut 主题画廊（21 套内置主题 · 全 15 品类覆盖）

[← fango-cut 中文说明](fango-cut.zh-CN.md) · [English](fango-cut.md) · [← 0xFANGO/skills](../README.zh-CN.md)

`fango-cut` 目前内置 **21 套主题**：3 套基础底盘主题（`framed-ip`、`editorial-zine`、`warm-grid`）+ **8 套原理/图解动画主题** + **10 套 Character / IP 全品类动画主题**（完整覆盖 15 个视觉品类）。

所有主题均同时支持 **9:16 竖屏口播** 与 **16:9 横屏录制（`1920×1080` / `1280×720`）**：
1. **声明式卡片体系（`scripts/compose.mjs`）**：`theme.json` + `theme.css` + `scenes.js`，在 `episode.json` 中切换 `"theme": "<id>"` 与 `"orientation": "portrait" | "landscape"` 即可整期换肤与横竖屏自适应，全部过 Playwright 对比度与安全区自动 QA。
2. **确定性 Canvas 动画体系（`scripts/render-anim.mjs`）**：`demo.html` + 公共缓动库 [`scripts/motion.js`](../skills/fango-cut/scripts/motion.js) + 内置角色模块 [`scripts/fango-actor.js`](../skills/fango-cut/scripts/fango-actor.js)（还原大号透明方框眼镜 + 大黑椭圆眼 + 100% 无嘴 6 套微表情 + 二狗 + 16-bit 像素 Fango），按固定帧率步进 `window.render(t)`，可一键导出 16:9 / 9:16 无抖动 MP4、GIF 与抽帧质检条。

---

## 总览速查

| 分组 | Theme ID | 中文名 | 视觉品类 | 动画原生画幅 | 典型适用场景 |
|---|---|---|---|---|---|
| **基础底盘（竖屏默认）** | `framed-ip` | 手札体画框 | 彩框口播 + IP 进度条 | 9:16 & 16:9 | 竖屏真人口播默认皮肤：8 套年轻色板、手札体、站姿小方格蜡笔进度条、轻美颜与 8 招镜头调度 |
| **基础底盘（横屏默认）** | `editorial-zine` | 纸质杂志 | 杂志排版 | 9:16 & 16:9 | 强品牌感口播、人像画中画、横屏 16:9 录屏聚焦脱敏 |
| **基础底盘** | `warm-grid` | 暖调方格 | 极简方格 | 9:16 & 16:9 | 日常复盘、聊天口播、通用百搭默认皮肤 |
| **图解与板书** | `sketchnote` | 视觉笔记 | 03 Sketch & Board | 9:16 竖屏 | 原理科普、机制推演、手绘感口播 |
| **图解与板书** | `ipad-sketch` | 平板速写 | 03 Sketch & Board | 16:9 横屏 | 叠真人口播上半屏浮卡、边聊边画概念 |
| **图解与板书** | `assembly-line-diagram` | 流水线图解 | 07 Line Diagrams | 9:16 竖屏 | 单/多 Agent 工作流拆解、工序损耗对比 |
| **图解与板书** | `instruction-manual` | 宜家说明书 | 07 Line Diagrams | 9:16 竖屏 | 小白 3 步教程、操作指南、避坑红蓝标 |
| **图解与板书** | `iso-infographic` | 等距积木图解 | 07 Line Diagrams | 16:9 横屏 | 系统架构分层、Agent 组件拆解 |
| **图解与板书** | `living-screencast` | 活体录屏 | 11 Screens & Interfaces | 16:9 横屏 | 工具演示、Skill/MCP 界面操作、光标缩放 |
| **图解与板书** | `briefing-board` | 工程简报白板 | 14 Instruments & Evidence | 9:16 竖屏 | 误区纠偏、证据推演、高密度知识总结 |
| **图解与板书** | `risograph` | 孔版套印印刷 | 05 Print & Printmaking | 9:16 竖屏 | 反常识观点、数据反差、前 5 秒高钩子 |
| **IP 全品类** | `cel-anime` | 赛璐璐卡通 | 08 Cartoons | 16:9 横屏 | 单/多 Agent 分工、角色微表情轻喜剧科普 |
| **IP 全品类** | `pixel-rpg` | 16-bit 像素 RPG | 09 Games | 16:9 横屏 | `git commit` 存档回滚、工程状态机闯关 |
| **IP 全品类** | `crayon-book` | 暖色绘本水粉 | 02 Painting & Illustration | 16:9 横屏 | RAG 查资料、温和故事科普（含二狗搭档） |
| **IP 全品类** | `swiss-motion` | 国际瑞士网格 | 06 Graphic & Type | 16:9 横屏 | Prompt 减法、方法论硬约束与观点声明 |
| **IP 全品类** | `paper-lantern` | 背光纸雕光盒 | 04 Traditional Crafts | 16:9 横屏 | Agent 四层护栏、层层过滤与纵深架构 |
| **IP 全品类** | `ascii-crt` | 曲面荧光 CRT | 10 Film & Tape | 16:9 横屏 | 死循环熔断 `CTRL+C`、CLI 排障与告警 |
| **IP 全品类** | `circuit-board` | 祖母绿电路板 | 12 Light & Lines | 16:9 横屏 | MCP 统一接口、API 集成与数据总线 |
| **IP 全品类** | `paper-popup` | 3D 立体书 | 13 3D & Miniature | 16:9 横屏 | Vibe Coding 3 步成稿、阶段拆解 |
| **IP 全品类** | `split-compare` | 纪录片分屏对比 | 01 Edit & Documentary | 16:9 横屏 | 凭感觉 vs 先写规范、A/B 实测对照 |
| **IP 全品类** | `pip-simulation` | 并发小人仿真 | 15 Data & Maps | 16:9 横屏 | Git Worktree 并行提速、队列瓶颈仿真 |

---

## 真人口播实贴效果（`warm-grid` 浮卡 + `ipad-sketch` 动画）

> 直接贴入真人口播上半屏空白区的成片效果（9:16 竖屏）；横屏录屏中可直接全屏切入或画中画叠入。

<img src="../assets/fango-cut/previews/ipad-sketch-on-aroll.gif" width="320" alt="ipad-sketch-on-aroll" />

---

## 一、Character / IP 全品类动画主题（16:9 横屏原生 · 均支持 1920×1080 导出与 9:16 声明式卡片）

> 这 10 套主题统一调用 [`scripts/fango-actor.js`](../skills/fango-cut/scripts/fango-actor.js)，彻底跳出单一风格限制，遵循「**用图说话 + 精简关键标签**」原则，横屏录屏可直接 `--width 1920 --height 1080` 全屏切入，竖屏口播也可叠入上半屏浮卡。

### 1. `cel-anime` — 赛璐璐卡通（`08 Cartoons`）
- **演示**：单 Agent 过载冒烟 → Fango 无语 `一_一` 打响指拆分成 3 专职 Bot → 开心 `^ ^` 喝冰美式
- **源码**：[`themes/cel-anime/demo.html`](../skills/fango-cut/themes/cel-anime/demo.html)

<img src="../assets/fango-cut/previews/cel-anime.gif" width="600" alt="cel-anime" />

### 2. `pixel-rpg` — 16-bit 像素 RPG（`09 Games`）
- **演示**：真 `320×180 ×4` 像素 Fango + 36×36 像素头像，`git commit` 水晶存档与 `-999 HP` 一键回档
- **源码**：[`themes/pixel-rpg/demo.html`](../skills/fango-cut/themes/pixel-rpg/demo.html)

<img src="../assets/fango-cut/previews/pixel-rpg.gif" width="600" alt="pixel-rpg" />

### 3. `crayon-book` — 暖色绘本水粉（`02 Painting & Illustration`）
- **演示**：Fango 与 **二狗** 一起发问，Bot 冲向 `RAG 书架` 抽出发光金页点亮金色 `✓`
- **源码**：[`themes/crayon-book/demo.html`](../skills/fango-cut/themes/crayon-book/demo.html)

<img src="../assets/fango-cut/previews/crayon-book.gif" width="600" alt="crayon-book" />

### 4. `swiss-motion` — 国际瑞士网格（`06 Graphic & Type`）
- **演示**：Fango 推着瑞士红刮刀把满屏灰色废话扫出画面，对齐 `01 角色 / 02 目标 / 03 边界`
- **源码**：[`themes/swiss-motion/demo.html`](../skills/fango-cut/themes/swiss-motion/demo.html)

<img src="../assets/fango-cut/previews/swiss-motion.gif" width="600" alt="swiss-motion" />

### 5. `paper-lantern` — 背光纸雕光盒（`04 Traditional Crafts`）
- **演示**：狂躁折线依次穿过 `输入 / 规则 / 权限 / 校验` 四层纸雕拱门逐渐平缓，照亮发光眼镜剪影 Fango
- **源码**：[`themes/paper-lantern/demo.html`](../skills/fango-cut/themes/paper-lantern/demo.html)

<img src="../assets/fango-cut/previews/paper-lantern.gif" width="600" alt="paper-lantern" />

### 6. `ascii-crt` — 曲面荧光 CRT（`10 Film & Tape`）
- **演示**：`LOOP!` 狂烧 Token 触发红警，荧光线稿 Fango 猛拍 `CTRL+C` 键帽碎裂回绿
- **源码**：[`themes/ascii-crt/demo.html`](../skills/fango-cut/themes/ascii-crt/demo.html)

<img src="../assets/fango-cut/previews/ascii-crt.gif" width="600" alt="ascii-crt" />

### 7. `circuit-board` — 祖母绿电路板（`12 Light & Lines`）
- **演示**：Fango 接 1 根金线入 `MCP` 芯片，45° 铜线光脉瞬间点亮 `文件 / 网页 / 数据 / 日历` 并回传绿光
- **源码**：[`themes/circuit-board/demo.html`](../skills/fango-cut/themes/circuit-board/demo.html)

<img src="../assets/fango-cut/previews/circuit-board.gif" width="600" alt="circuit-board" />

### 8. `paper-popup` — 3D 立体书（`13 3D & Miniature`）
- **演示**：橡木桌翻开硬壳立体书，依次折起 `01 画草图` → `02 AI 拼装` → `03 一键跑通` 撒纸屑
- **源码**：[`themes/paper-popup/demo.html`](../skills/fango-cut/themes/paper-popup/demo.html)

<img src="../assets/fango-cut/previews/paper-popup.gif" width="600" alt="paper-popup" />

### 9. `split-compare` — 纪录片分屏对比（`01 Edit & Documentary`）
- **演示**：左红乱线 `68% 返工率` vs 右绿三步流 `12%`，居中 Fango 先朝左 `一_一`，再转右 `^ ^` 端冰美式
- **源码**：[`themes/split-compare/demo.html`](../skills/fango-cut/themes/split-compare/demo.html)

<img src="../assets/fango-cut/previews/split-compare.gif" width="600" alt="split-compare" />

### 10. `pip-simulation` — 并发小人仿真（`15 Data & Maps`）
- **演示**：上方 1 车道小人堵车冒汗 vs Fango 拨动 `1 → 3` 开关打开 `wt-1/2/3` 三车道并行提速 `2.6×`
- **源码**：[`themes/pip-simulation/demo.html`](../skills/fango-cut/themes/pip-simulation/demo.html)

<img src="../assets/fango-cut/previews/pip-simulation.gif" width="600" alt="pip-simulation" />

---

## 二、全屏原理图解主题（9:16 竖屏 · `broll-full`）

### 11. `sketchnote` — 视觉笔记
- **源码**：[`themes/sketchnote/demo.html`](../skills/fango-cut/themes/sketchnote/demo.html)

<img src="../assets/fango-cut/previews/sketchnote.gif" width="320" alt="sketchnote" />

### 12. `assembly-line-diagram` — 流水线图解
- **源码**：[`themes/assembly-line-diagram/demo.html`](../skills/fango-cut/themes/assembly-line-diagram/demo.html)

<img src="../assets/fango-cut/previews/assembly-line-diagram.gif" width="320" alt="assembly-line-diagram" />

### 13. `instruction-manual` — 宜家说明书
- **源码**：[`themes/instruction-manual/demo.html`](../skills/fango-cut/themes/instruction-manual/demo.html)

<img src="../assets/fango-cut/previews/instruction-manual.gif" width="320" alt="instruction-manual" />

### 14. `briefing-board` — 工程简报白板
- **源码**：[`themes/briefing-board/demo.html`](../skills/fango-cut/themes/briefing-board/demo.html)

<img src="../assets/fango-cut/previews/briefing-board.gif" width="320" alt="briefing-board" />

### 15. `risograph` — 孔版套印印刷
- **源码**：[`themes/risograph/demo.html`](../skills/fango-cut/themes/risograph/demo.html)

<img src="../assets/fango-cut/previews/risograph.gif" width="320" alt="risograph" />

---

## 三、上半屏浮卡与系统图解主题（16:9 横屏 · `conceptFloat` / 横屏全屏）

### 16. `ipad-sketch` — 平板速写
- **源码**：[`themes/ipad-sketch/demo.html`](../skills/fango-cut/themes/ipad-sketch/demo.html)

<img src="../assets/fango-cut/previews/ipad-sketch.gif" width="540" alt="ipad-sketch" />

### 17. `living-screencast` — 活体录屏
- **源码**：[`themes/living-screencast/demo.html`](../skills/fango-cut/themes/living-screencast/demo.html)

<img src="../assets/fango-cut/previews/living-screencast.gif" width="540" alt="living-screencast" />

### 18. `iso-infographic` — 等距积木图解
- **源码**：[`themes/iso-infographic/demo.html`](../skills/fango-cut/themes/iso-infographic/demo.html)

<img src="../assets/fango-cut/previews/iso-infographic.gif" width="540" alt="iso-infographic" />

---

## 四、横屏（16:9）与竖屏（9:16）通用命令

### 1. 声明式成片（`episode.json` 一行切换主题与横竖屏）

```json
{
  "title": "你的标题",
  "theme": "cel-anime",
  "orientation": "landscape",
  "video": "./raw.mp4",
  "scenes": []
}
```

> `orientation` 设为 `"landscape"`（或 `"16:9"`）即自动切换 `1920×1080` 横屏布局；默认 `"portrait"`（`1080×1920`）。**全部 21 套主题均已内置横竖屏自适应布局并通过 Playwright DOM QA。**

### 2. Canvas 动画导出（横屏 1080p / 720p 或竖屏 9:16）

用 [`scripts/render-anim.mjs`](../skills/fango-cut/scripts/render-anim.mjs) 把演示页面、本地字体、`/motion.js` 和 `/fango-actor.js` 打包为 HyperFrames 工程。预览和导出按同一时间调用 `window.render(t)`。给命令加 `--project 目录` 可保留工程，随后用 `npx --no-install hyperframes preview 目录` 打开时间线。

```bash
# 横屏 16:9（1920×1080，直接切入横屏录屏成片）
node .agents/skills/fango-cut/scripts/render-anim.mjs \
  .agents/skills/fango-cut/themes/cel-anime/demo.html \
  --width 1920 --height 1080 --fps 30 \
  --out ./out/cel-anime-1080p.mp4 --strip ./out/cel-anime-strip.jpg

# 竖屏 9:16 原理动画
node .agents/skills/fango-cut/scripts/render-anim.mjs \
  .agents/skills/fango-cut/themes/sketchnote/demo.html \
  --width 1080 --height 1920 --fps 30 \
  --out ./out/sketchnote.mp4 --strip ./out/sketchnote-strip.jpg
```

---

## 五、基础三底盘说明（`framed-ip`、`editorial-zine` 与 `warm-grid`）

- **`framed-ip`（手札体彩框 · 9:16 竖屏默认）**：圆角口播内窗（`912×1188`，适配全面屏左右 `84px`、顶 `136px` 与底 `392px` 平台安全区）+ 8 套年轻低饱和色板（`Y1` 芥末奶黄至 `Y8` 水洗丹宁）+ 底部双层蜡笔进度条与缩小版站姿插兜小角色 / IP + 底部单行视频封面标题，联动 `Hannotate SC` 手札体粗体、Apple Vision 黄金人脸重构图、FFmpeg 轻美颜（默认 `natural`，原片自带美颜足够时设为 `beauty: "off"`）与 8 招镜头调度（`circleAvatar`、`cornerChars`、`framePullback`、`tiltAside`、`frostedBeat`、`splitStage`、`splitWipe`、`irisSignoff`）。
- **`editorial-zine`（纸质杂志 · 16:9 横屏默认）**：暖米纸底 + 朱红强调色，去掉假胶带与倾斜印章装饰，支持竖屏人像抠图画中画（`broll-pip`）与横屏 16:9 录屏聚焦脱敏（`screen-focus`、`cameraPip`、`redactions`、`spotlight`）。
- **`warm-grid`（暖调方格）**：暖燕麦方格纸 + 干净白卡，去掉左侧色条与正负交替错位卡片，其余 18 套主题的声明式卡片均复用该底盘并自动兼容 16:9 横屏与 9:16 竖屏。
