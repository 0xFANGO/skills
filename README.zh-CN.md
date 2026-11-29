<p align="center">
  <img src="assets/fango-mascot.png" alt="0xFANGO IP 形象" width="132" />
</p>

<h1 align="center">0xFANGO/skills</h1>

<p align="center">
  面向 Claude Code、Codex 及 Agent Skills 客户端的视频剪辑与开源项目打磨技能库。
</p>

<p align="center">
  <a href="README.md">English</a> · 简体中文
</p>

---

## 安装

使用 [Agent Skills CLI](https://github.com/vercel-labs/skills) 安装全部或单个 skill（支持 Claude Code、Codex、Cursor、GitHub Copilot 等客户端）：

```sh
# 安装仓库内全部 skill
npx skills add 0xFANGO/skills

# 或按需安装单个 skill
npx skills add 0xFANGO/skills --skill fango-cut
npx skills add 0xFANGO/skills --skill open-source-polish
```

**Claude Code 插件市场安装：**

```text
/plugin marketplace add 0xFANGO/skills
/plugin install fango-cut@0xFANGO-skills
/plugin install open-source-polish@0xFANGO-skills
```

**直接发给 Agent 安装：**

```text
读取 https://github.com/0xFANGO/skills/blob/main/index.json，帮我安装我需要的 skill。
```

> Agent 浏览本仓库时可先读取机器可读索引 [`index.json`](index.json)。

### 更新

```sh
npx skills update
```

---

## Skill 目录

| 你想做什么 | Skill | 安装命令 | 文档 |
|---|---|---|---|
| 口播与录屏视频全流程剪辑（Whisper 转写、去口腔杂音、21 套主题动效、定制字体避让字幕、混音响度归一、导出 MP4/SRT） | [`fango-cut`](skills/fango-cut/SKILL.md) | `npx skills add 0xFANGO/skills --skill fango-cut` | [说明](skills/fango-cut/README.md) · [21 套主题](skills/fango-cut/THEMES.md) |
| 以首次访客视角检查并打磨开源仓库（README、API、CI、发版、社区文件与质量自检） | [`open-source-polish`](skills/open-source-polish/SKILL.md) | `npx skills add 0xFANGO/skills --skill open-source-polish` | [说明](skills/open-source-polish/README.md) · [检查清单](skills/open-source-polish/references/checklist.md) |

---

## 效果预览：`fango-cut`

`fango-cut` 内置 21 套主题（3 套核心视频底盘 + 18 套图解与 Canvas 动效主题），基于 [HyperFrames](https://github.com/heygen-com/hyperframes) 与 FFmpeg 实现确定性渲染。下方预览均由 [`skills/fango-cut/themes/`](skills/fango-cut/themes/) 直接渲染生成：

| Living Screencast | Swiss Motion | Paper Popup |
|---|---|---|
| <img src="skills/fango-cut/docs/previews/living-screencast.gif" alt="living-screencast 预览" width="260" /> | <img src="skills/fango-cut/docs/previews/swiss-motion.gif" alt="swiss-motion 预览" width="260" /> | <img src="skills/fango-cut/docs/previews/paper-popup.gif" alt="paper-popup 预览" width="260" /> |

| Risograph | Iso Infographic | Sketchnote |
|---|---|---|
| <img src="skills/fango-cut/docs/previews/risograph.gif" alt="risograph 预览" width="260" /> | <img src="skills/fango-cut/docs/previews/iso-infographic.gif" alt="iso-infographic 预览" width="260" /> | <img src="skills/fango-cut/docs/previews/sketchnote.gif" alt="sketchnote 预览" width="260" /> |

完整 21 套主题清单与预览见 [`skills/fango-cut/THEMES.md`](skills/fango-cut/THEMES.md)。

### 最小运行示例

安装 `fango-cut` 后，在 skill 目录装一次 Node 运行依赖（`hyperframes`、`gsap`、`playwright-chromium`）：

```sh
npm --prefix .agents/skills/fango-cut install
npx --prefix .agents/skills/fango-cut playwright-chromium install chromium
```

在你的内容仓库里一键建工程、质检、出联系表并渲染成片：

```sh
SKILL=.agents/skills/fango-cut

node "$SKILL/scripts/init-talking-head.mjs" talk.mp4 --title "把一件事跑通"
node "$SKILL/scripts/compose.mjs" "output/把一件事跑通/_work/episode.json" --check
node "$SKILL/scripts/compose.mjs" "output/把一件事跑通/_work/episode.json" --sheet "output/把一件事跑通/_work/sheet.jpg"
node "$SKILL/scripts/compose.mjs" "output/把一件事跑通/_work/episode.json" --render
```

### 统一产出目录配置

单集视频的所有文件收拢在一个目录里：成片 `.mp4` 和字幕 `.srt` 落在目录顶层，工程中间文件放在同目录下的 `_work/`。在内容仓库根目录放一份 `.fango-cut.json`，剪辑完成后成片就会直接落到你的待发布目录，同时可替换成你自己的账号名和形象图：

```json
{
  "outputDir": "~/Movies/待发布",
  "handle": "@你的账号",
  "cta": "下期见",
  "sticker": "./brand/mascot.png",
  "avatar": "./brand/avatar.jpg"
}
```

把 `"sticker"` 和 `"avatar"` 设为 `false` 即可关闭内置示例形象。配置优先级：命令行参数 > `FANGO_CUT_*` 环境变量 > `.fango-cut.json` > 默认值（`./output`）。

---

## 边界说明

- `fango-cut` 依赖本机 FFmpeg 与 Node.js 22+。Apple Vision 人脸黄金构图与人像抠图仅在 macOS 上生效。其他系统可正常使用全部 HTML/Canvas 主题、字幕、混音与渲染流程。
- 仓库不附带商业版权字体、配乐与音效素材，配乐库通过 `FANGO_CUT_AUDIO_LIBRARY` 指向你自己的合规目录（仅允许 `CC0-1.0`、`Apache-2.0`、`MIT` 或已验证商用素材，自动拦截 `CC-BY-NC`）。
- `open-source-polish` 为纯文档与工作流规范，未经确认不执行公开推送或仓库设置变更。

---

## 致谢（站在巨人的肩膀上）

本仓库的能力离不开以下开源项目与生态工具：

- **[HyperFrames](https://github.com/heygen-com/hyperframes)**（Apache-2.0）：`fango-cut` 的 HTML 转视频确定性渲染引擎与 Studio 时间线预览底座。
- **[whisper.cpp](https://github.com/ggml-org/whisper.cpp)**（MIT）：本机高速词级语音转写。
- **[FFmpeg](https://ffmpeg.org/)**：音视频编解码、滤镜处理与 EBU R128 响度归一。
- **[Playwright](https://playwright.dev/)**（Apache-2.0）与 **[GSAP](https://gsap.com/)**：自动化 DOM 排版/对比度质检与动效基础。
- **[OpenCV](https://opencv.org/)**、**[SciPy](https://scipy.org/)**、**[NumPy](https://numpy.org/)** 与 **[Pillow](https://python-pillow.org/)**：16:9 录屏语义聚焦与口腔杂音 DSP 清理。
- **Apple Vision 与 CoreImage**：macOS 人脸构图与人像分割能力。
- **SIL OFL 1.1 开源字体**：[Noto CJK](https://github.com/notofonts/noto-cjk)、[资源圆体（Resource Han Rounded）](https://github.com/CyanoHao/Resource-Han-Rounded)、[霞鹜漫黑（LXGW Marker Gothic）](https://github.com/lxgw/LxgwMarkerGothic)、[Maple Mono](https://github.com/subframe7536/maple-font)。
- **[Lemo-Opuscar](https://github.com/lemomo-ai/lemo-opuscar)**：分层导演节奏与物理媒材风格的参考灵感来源（本仓库规则与代码均为独立编写）。
- **`open-source-polish` 资料出处**：按主题逐项列在 [`skills/open-source-polish/references/sources.md`](skills/open-source-polish/references/sources.md)。

---

## 商业合作与定制

本仓库代码与文档按 MIT 协议开源。如果你有品牌定制视频主题包、团队级 Agent Skill 工作流落地、自动化内容生产管线定制或方格 IP 形象商业授权需求，欢迎直接联系沟通：

- 邮箱：[silencerichard@163.com](mailto:silencerichard@163.com)
- GitHub：[@0xFANGO](https://github.com/0xFANGO)

---

## 相关项目

- [`0xFANGO/codex-zen`](https://github.com/0xFANGO/codex-zen)：Codex 与 ChatGPT 双代理工程与写作协作流。
- [`0xFANGO/fetchy`](https://github.com/0xFANGO/fetchy)：社媒视频本地保存工具（浏览器扩展、CLI、Node API）。
- [`0xFANGO/agent-inbox`](https://github.com/0xFANGO/agent-inbox)：Claude Code 与 Codex 会话提醒与快速回跳工具。

## 许可证

代码与文档采用 [MIT 许可证](LICENSE)。创作者 IP 形象图片（`assets/fango-mascot.png` 及 `skills/fango-cut/themes/framed-ip/assets/` 中的默认示例素材）版权归 0xFANGO 所有，仅用于仓库展示与默认示例渲染，详见 [LICENSE](LICENSE) 中的 Artwork Notice。

---

由 [0xFANGO](https://github.com/0xFANGO) 维护
