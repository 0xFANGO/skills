# fango-taste

一套基于真实浏览器实测的网页审美参考库、可交互在线图谱，以及可直接复用的 CSS Token 与微交互组件技能。

- **在线审美图谱（GitHub Pages）：** [https://0xfango.github.io/skills/](https://0xfango.github.io/skills/)（也可直接用浏览器打开 [`docs/fango-taste/index.html`](fango-taste/index.html)）
- **独立播客实战示例：** [https://0xfango.github.io/skills/example/podcast.html](https://0xfango.github.io/skills/example/podcast.html)（或本地打开 [`docs/fango-taste/example/podcast.html`](fango-taste/example/podcast.html)）（支持实时切换 10 套站点审美 + 开启 Token/规则透视标注）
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

## 直接发给 Agent 复用

```text
用 $fango-taste 帮我设计和实现这个页面。
先从 templates/tokens.css 里选最贴合产品气质的预设（例如 human-md、daylight、rauno 或 linear），复用 templates/components.css 里的基础组件，从 references/interactions.md 中挑一个签名交互并补齐 prefers-reduced-motion 降级，只使用开源 Google Fonts。
```

## 图谱收录的 10 个实测站点

所有站点都在真实 Chromium 里实测过色彩占比与字阶，同时核验了技术栈证据和签名交互。仓库内不保存原站截图，也不提交商业版权字体文件。

| 站点 | 原站链接 | 来源分类 | 视觉原型 | 独立画布 |
|---|---|---|---|---|
| **HUMAN.md** | https://www.human-md.ai/ | 主理人点名 | 克莱因蓝 Markdown 宣言 | [打开画布](fango-taste/taste/human-md/index.html) |
| **Trevor Noah** | https://www.trevornoah.com/ | 视频案例 #1 | 剪纸拼贴舞台风 | [打开画布](fango-taste/taste/trevor-noah/index.html) |
| **LAX SPACE** | https://www.laxspace.co/ | 视频案例 #2 | 粗犷清水混凝土网格 | [打开画布](fango-taste/taste/lax-space/index.html) |
| **ITom** | https://itomdev.com/ | 视频案例 #3 | 手绘纸本微缩场景 | [打开画布](fango-taste/taste/itom/index.html) |
| **Felix Rieseberg** | https://felixrieseberg.com/ | 视频案例 #4 | 复古 CRT 与 VHS 磁带档案 | [打开画布](fango-taste/taste/felix-rieseberg/index.html) |
| **Lando Norris** | https://landonorris.com/ | 评论区推荐 | 酸绿赛道遥测风 | [打开画布](fango-taste/taste/lando-norris/index.html) |
| **Charles Leclerc** | https://charlesleclerc.com/en/ | 评论区推荐 | 切角暗夜赛道奢华风 | [打开画布](fango-taste/taste/charles-leclerc/index.html) |
| **Rauno Freiberg** | https://rauno.me/ | 审美标杆 | 瑞士现代主义动态画廊 | [打开画布](fango-taste/taste/rauno/index.html) |
| **Linear** | https://linear.app/ | 审美标杆 | 黑曜石精密工程仪表风 | [打开画布](fango-taste/taste/linear/index.html) |
| **Daylight Computer** | https://daylightcomputer.com/ | 审美标杆 | 暖阳纸感硬件叙事风 | [打开画布](fango-taste/taste/daylight/index.html) |

## 你能在 Fango Taste Atlas 里直接做什么

1. **直观看到每个站点的审美效果**：每张卡片顶部都是 16:10 实时渲染的微型审美舞台（带真实字体与悬停交互），紧接着是按实测比例切分的色条（点击任意色块直接复制 Hex）和原站直达链接。
2. **白墙 / 暗房双视图切换**：亮色白墙适合看色板对比，暗房视图适合观察黑底仪表与高饱和霓虹细节。
3. **打开 1:1 自由缩放画布**：每个站点都有独立的 `extract-taste` 画布（共 7 块可交互标本，涵盖色板字阶、签名视觉、按钮微交互及落地样例）。
4. **并排对比与个人筛选（Keep / Weaken / Drop）**：最多选 3 个站点横向对比，或者按个人偏好标记「保留 / 弱化 / 淘汰」，一键导出成可直接发给 Agent 的审美规则提示词。

## 独立播客单集实战示例（如何复用）

直接双击打开 [`skills/fango-taste/templates/podcast-example.html`](../skills/fango-taste/templates/podcast-example.html) 或 [`docs/fango-taste/example/podcast.html`](fango-taste/example/podcast.html) 即可体验，不需要启动本地服务器。

点击顶部 **Inspect Tokens & Rules** 可以直接看到页面每一块复用了哪条规则和组件：

- **标题与页面底盘**：绑定 `--taste-ground`、`--taste-display`、`--taste-ink`，90% 以上保持克制底色，去掉标题上方的装饰性小标签。
- **播放器卡片（`.ft-card`）**：主播放按钮复用 Lando Norris 的垂直滚轮文字切换（`.ft-slot-label`），进度条复用 Rauno Freiberg 的刻度游标（`.ft-ruler` + `.ft-tick`，当前刻度自动撑开成空心取景框）。
- **章节列表（`.ft-row`）**：复用 Linear 与 LAX SPACE 的 1px 细线行、等宽数字时间戳与悬停轻推反馈。
- **嘉宾卡片（`.ft-card.ft-peel`）**：复用 Trevor Noah 的右下角掀纸折角（悬停时从 `22px` 掀开到 `36px`）。
- **订阅按钮（`.ft-btn-primary.ft-chamfer`）**：复用 Charles Leclerc 的右上角 45° 切角按钮。
- **零改动换肤**：只改 `<html data-taste="...">` 一个属性，整页 11 套审美体系即时切换。

## 吸收新网站为独立模板（Absorb 指令）

以后在网上刷到喜欢的站点，直接发给 Agent 一句话即可沉淀进 `fango-taste`：

```text
用 $fango-taste 吸收 https://example.com（slug: example-site）。
```

也可以直接运行内置 CLI：

```sh
node skills/fango-taste/scripts/absorb-taste.mjs probe "https://example.com" --slug example-site --out /tmp/example-site.json
# 核对并微调 /tmp/example-site.json 后执行吸收：
node skills/fango-taste/scripts/absorb-taste.mjs add /tmp/example-site.json
node skills/fango-taste/scripts/validate-taste.mjs
```

执行完成后会自动生成 4 项资产：
- 独立可复用 CSS 模板 `skills/fango-taste/templates/presets/<slug>.css`，同时同步到 `templates/tokens.css`
- 7 块可交互标本的 1:1 自由缩放画布 `docs/fango-taste/taste/<slug>/index.html`
- 在线图谱 **Fango Taste Atlas** 上的新卡片（带实时 16:10 预览与原站链接）
- 播客实测页顶部可直接切换的新预设

在在线图谱右上角点击 **+ 吸收新站**，也能粘贴任意网址直接复制对应指令。

## 本地预览

```sh
open docs/fango-taste/index.html
# 或起静态服务
npx serve docs/fango-taste
```

## 致谢

自由缩放画布运行时（`docs/fango-taste/taste/canvas.js`）及画布检查方法改编自 [ibelick/skills](https://github.com/ibelick/skills) 的 `extract-taste`（MIT License）。
