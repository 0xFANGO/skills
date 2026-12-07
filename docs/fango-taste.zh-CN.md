# fango-taste

基于真实浏览器实测和 **REA（Reverse Engineer Anything）** 运行时逆向拆解整理的前端审美参考库、在线画廊，以及可直接复用的 CSS Token 和微交互 Skill。

- **在线画廊（GitHub Pages）：** [https://0xfango.github.io/skills/](https://0xfango.github.io/skills/)（也可直接打开 [`docs/fango-taste/index.html`](fango-taste/index.html)）
- **在线 Demo：** [https://0xfango.github.io/skills/example/podcast.html](https://0xfango.github.io/skills/example/podcast.html)（或本地打开 [`docs/fango-taste/example/podcast.html`](fango-taste/example/podcast.html)，可实时切换 10 套预设并开启 Token / 规则透视）
- **Skill 入口：** [`skills/fango-taste/SKILL.md`](../skills/fango-taste/SKILL.md)

## 安装

```sh
npx skills add 0xFANGO/skills --skill fango-taste
```

或通过 Claude Code 插件市场安装：

```text
/plugin marketplace add 0xFANGO/skills
/plugin install fango-taste@0xFANGO-skills
```

## 上游 Skill 与工具依赖

`fango-taste` 站在两个开源项目之上。平时复用现有 10 套预设无需额外安装；需要吸收新网站时，建议先装好这两个上游工具：

| 上游项目 | Skill / CLI | 在 `fango-taste` 里的职责 | 许可证 | 安装方式 |
|---|---|---|---|---|
| [morluto/rea](https://github.com/morluto/rea) | `reverse-engineer-anything` / `rea-agents` | 抓取浏览器场景、通过 CDP 读取 DOM 与脚本源码（`capture-browser-scenario` / `inspect-web-page` / `export-web-scripts`），核验动效引擎、视觉分层与状态机 | MIT | `npm install -g rea-agents` / `npx skills add morluto/rea` |
| [ibelick/skills](https://github.com/ibelick/skills) | `extract-taste` | 提供 1:1 自由缩放画布运行时（`docs/fango-taste/taste/canvas.js`）与 7 块视觉标本的提取规范 | MIT | `npx skills add ibelick/skills --skill extract-taste` |

## 发给 Agent 的复用提示词

```text
用 $fango-taste 实现这个页面：从 templates/presets/<slug>.css 选一套预设（如 human-md、daylight、rauno 或 linear），搭配 templates/components.css，按 references/interactions.md 的原创复刻配方补齐交互与 prefers-reduced-motion 降级，只使用开源 Google Fonts，不复用原站图片或版权素材。
```

## 10 个实测站点与 REA 工艺拆解

每个站点都在真实 Chromium 里测过色板与字阶，并用 REA 导出过运行时脚本和资源清单。仓库不存原站截图，不存商业字体文件，也不拷贝原站图片或 3D 资产。

| 站点 | 原站 | 视觉原型 | 动效与视觉分层（REA 实测） | 1:1 画布 |
|---|---|---|---|---|
| **HUMAN.md** | https://www.human-md.ai/ | 克莱因蓝 Markdown 宣言 | GSAP + ScrollTrigger + Lenis + Matter.js；地板/墙面 WebP 阴影拆层 + 小人动作帧 Canvas 2D 转 WebGL 蒙版 | [打开画布](fango-taste/taste/human-md/index.html) |
| **Trevor Noah** | https://www.trevornoah.com/ | 剪纸拼贴舞台风 | GSAP 3.14.2 + ScrollTrigger + SplitText + Flip + Three.js 15 个 `.glb` 道具；4 态折角卡与 5 秒字体加载门控 | [打开画布](fango-taste/taste/trevor-noah/index.html) |
| **LAX SPACE** | https://www.laxspace.co/ | 粗犷清水混凝土网格 | Three.js `GLTFLoader` + `zoomToCursor` 阻尼相机 + `cutout.svg` 矢量遮罩 | [打开画布](fango-taste/taste/lax-space/index.html) |
| **ITom** | https://itomdev.com/ | 手绘纸本微缩场景 | Three.js `ShaderMaterial` + 射线点击 `THREE.Sprite`；线稿/上色成对 WebP 门贴图 + 8 个拟音文件 | [打开画布](fango-taste/taste/itom/index.html) |
| **Felix Rieseberg** | https://felixrieseberg.com/ | 复古 CRT 与 VHS 磁带档案 | 烘焙 AVIF PBR 桌面材质 + 深度图窗景视差 + VHS 频道切换 + `LO-FI` 纯净模式 | [打开画布](fango-taste/taste/felix-rieseberg/index.html) |
| **Lando Norris** | https://landonorris.com/ | 酸绿赛道遥测风 | GSAP + ScrollTrigger + Three.js PBR `.glb` + 8 个 Rive WASM `.riv` 状态机 + SVG 遮罩 | [打开画布](fango-taste/taste/lando-norris/index.html) |
| **Charles Leclerc** | https://charlesleclerc.com/en/ | 切角暗夜赛道奢华风 | GSAP + ScrollTrigger + SplitText + Lottie + 45° 切角 `clip-path` + 4 段 MP4 章节与车队语音 MP3 | [打开画布](fango-taste/taste/charles-leclerc/index.html) |
| **Rauno Freiberg** | https://rauno.me/ | 瑞士现代主义动态画廊 | Framer Motion 弹簧（`damping: 30, stiffness: 400`，对称邻近曲线）+ Display-P3 色域 + Web Audio 轻响 | [打开画布](fango-taste/taste/rauno/index.html) |
| **Linear** | https://linear.app/ | 黑曜石精密工程仪表风 | `startViewTransition` + 自研 roving-focus 键盘引擎（`highlightedIndex`、`loopFocus`）+ 全局减动效状态 | [打开画布](fango-taste/taste/linear/index.html) |
| **Daylight Computer** | https://daylightcomputer.com/ | 暖阳纸感硬件叙事风 | GSAP + ScrollTrigger + Canvas 2D `LoadPageCanvas` 驱动 43+ 预加载 WebP 序列帧 + HLS 视频 | [打开画布](fango-taste/taste/daylight/index.html) |

## 在线画廊里有什么

1. **16:10 实时渲染微型舞台**：每张卡片都直接跑真实字阶与悬停反馈，底下是按实测占比切分的色条，点击任意色块直接复制 Hex。
2. **REA 工艺详情抽屉**：点任意卡片的 **工艺详情**，就能展开动效引擎与分层技法，顺带查看状态机、原创复刻配方和实测证据，还能一键复制 Agent 提示词。
3. **1:1 画布与 Demo 直达**：每张卡都附带原站链接、7 块标本的 1:1 自由缩放画布，以及一键切到对应预设的 **Demo** 页面。
4. **白墙 / 暗房与快速检索**：支持明暗展厅切换、按氛围筛选，也可以按技术关键字检索（如 `GSAP` 或 `Rive`、`WebP`）。

## 在线 Demo 说明

直接双击打开 [`docs/fango-taste/example/podcast.html`](fango-taste/example/podcast.html) 或 [`skills/fango-taste/templates/podcast-example.html`](../skills/fango-taste/templates/podcast-example.html) 就能看效果，不用起本地服务器。

在顶部切换预设（原理只是改 `<html data-taste="...">` 一个属性），点 **Inspect Tokens & Rules** 可以看清每一块对应的设计规则：

- **页面底盘**：绑定 `--taste-ground`、`--taste-display`、`--taste-ink`，九成以上区域保持克制。
- **播放器卡片（`.ft-card`）**：主按钮复刻 Lando Norris 的垂直滚轮文字切换（`.ft-slot-label`），进度条复刻 Rauno Freiberg 的刻度游标（`.ft-ruler`）。
- **章节列表（`.ft-row`）**：复刻 Linear 和 LAX SPACE 的 1px 细线行、等宽时间戳和 6px 悬停轻推。
- **嘉宾卡片（`.ft-card.ft-peel`）**：复刻 Trevor Noah 的右下角折角，悬停时从 `22px` 掀开到 `38px`。
- **订阅按钮（`.ft-btn-primary.ft-chamfer`）**：复刻 Charles Leclerc 的右上角 45° 切角按钮。

## 吸收新网站为独立模板

看到喜欢的公开网站，直接让 Agent 执行吸收：

```text
用 $fango-taste 吸收 https://example.com（slug: example-site）。
```

或自己跑命令行（加上 `--rea` 开启脚本与资源深挖）：

```sh
node skills/fango-taste/scripts/absorb-taste.mjs probe "https://example.com" --rea --slug example-site --out /tmp/example-site.json
# 补全 /tmp/example-site.json 的色板占比（加总 100）、开源字体、REA 工艺与证据边界后执行：
node skills/fango-taste/scripts/absorb-taste.mjs add /tmp/example-site.json
node skills/fango-taste/scripts/validate-taste.mjs
```

执行完会自动产出：
- 独立预设 CSS：`skills/fango-taste/templates/presets/<slug>.css`（并同步写入 `templates/tokens.css`）
- 7 块标本的 1:1 缩放画布：`docs/fango-taste/taste/<slug>/index.html`
- 更新后的在线画廊卡片与 **Demo** 预设

在画廊右上角点 **+ 吸收新站**，贴入任意网址也能直接复制对应提示词和命令。

## 本地预览

```sh
open docs/fango-taste/index.html
# 或起静态服务
npx serve docs/fango-taste
```
