<p align="center">
  <img src="assets/fango-mascot.png" alt="0xFANGO IP 形象" width="132" />
</p>

<h1 align="center">0xFANGO/skills</h1>

<p align="center">
  Fango 的技能库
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
npx skills add 0xFANGO/skills --skill fango-taste
npx skills add 0xFANGO/skills --skill open-source-polish
```

**Claude Code 插件市场安装：**

```text
/plugin marketplace add 0xFANGO/skills
/plugin install fango-cut@0xFANGO-skills
/plugin install fango-taste@0xFANGO-skills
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
| 竖版口播与横版 16:9 录屏全流程剪辑（Whisper 转写、去口腔杂音、`framed-ip` 画框底盘、录屏聚光、避让字幕、混音响度归一、导出 MP4/SRT） | [`fango-cut`](skills/fango-cut/SKILL.md) | `npx skills add 0xFANGO/skills --skill fango-cut` | [完整说明与效果对比](docs/fango-cut.zh-CN.md) · [English](docs/fango-cut.md) |
| 13 套高审美预设（3 套产品原创 + 10 个实测网站）、反 AI 味红线、中文排版、14 组件与 8 微交互库及 AI 原创视觉工坊 | [`fango-taste`](skills/fango-taste/SKILL.md) | `npx skills add 0xFANGO/skills --skill fango-taste` | [在线审美图谱](https://0xfango.github.io/skills/) · [使用指南](docs/fango-taste.zh-CN.md) · [English](docs/fango-taste.md) |
| 以首次访客视角检查并打磨开源仓库（README、API、CI、发版、社区文件与质量自检） | [`open-source-polish`](skills/open-source-polish/SKILL.md) | `npx skills add 0xFANGO/skills --skill open-source-polish` | [说明](skills/open-source-polish/README.md) · [检查清单](skills/open-source-polish/references/checklist.md) |

### 认识 `fango-cut`

[在本地工作台调整声音和字幕的时间、导出成片](docs/fango-cut.zh-CN.md#在浏览器里试剪)

`fango-cut` 是一套面向 AI Agent 的全流程视频剪辑技能，聚焦**竖版 9:16 口播**与**横版 16:9 实机录屏**两条高频产线。它基于声明式 JSON、HyperFrames、Whisper 和 FFmpeg，把 `framed-ip` 画框底盘（配色与逐段编排的镜头版式）、人脸黄金构图与背景虚化、气口与口腔杂音清理、录屏输入区聚光与锁定圆角画中画、定制字体避让字幕，以及 EBU R128 响度混音串成一条可复现的流水线，全程不用手动拉时间轴。

- 完整能力说明、**横版与竖版前后对比动图**及快速上手：**[`docs/fango-cut.zh-CN.md`](docs/fango-cut.zh-CN.md)**（[English](docs/fango-cut.md)）

> 展示动图（`assets/`）与长文档（`docs/`）均存放在 `skills/` 目录之外，安装 `fango-cut` 时只下载运行所需文件。

---

### 认识 `fango-taste`

[打开在线画廊 Fango Taste Atlas](https://0xfango.github.io/skills/) · [v2 组件与微交互 Showcase](https://0xfango.github.io/skills/showcase.html) · [打开在线 Demo](https://0xfango.github.io/skills/example/podcast.html)

`fango-taste` 基于真实 Chromium 实测与 **REA** 运行时逆向拆解，沉淀了 10 个高审美站点（HUMAN.md、Trevor Noah、LAX SPACE、ITom、Felix Rieseberg、Lando Norris、Charles Leclerc、Rauno Freiberg、Linear、Daylight Computer）的独立 CSS 预设（`templates/presets/<slug>.css`、`templates/tokens.css`）、无障碍组件（`templates/components.css`）、动效与视觉分层复刻配方，并提供在线视觉画廊、1:1 缩放画布与内置「吸收」命令（`$fango-taste 吸收 <url>`）。

- 上游工具依赖：[morluto/rea](https://github.com/morluto/rea)（`rea-agents` / `reverse-engineer-anything`，MIT，负责脚本与资源深挖）与 [ibelick/skills](https://github.com/ibelick/skills)（`extract-taste`，MIT，提供 1:1 自由缩放画布格式）。
- 完整指南、10 站 REA 工艺表与上游工具安装说明：**[`docs/fango-taste.zh-CN.md`](docs/fango-taste.zh-CN.md)**（[English](docs/fango-taste.md)）
---

## 商业合作与定制

本仓库代码与文档采用 [CC BY-NC 4.0](LICENSE) 非商业许可，个人学习、研究和其他非商业用途可直接使用。商业使用（含售卖、付费产品或服务内使用，以及客户交付和公司内部营利用途）或商业授权须事先取得 0xFANGO 书面确认。如果你有商业授权、品牌定制视频主题包，或者团队级 Agent Skill 工作流落地与自动化内容生产管线定制需求，欢迎直接联系沟通：

- 邮箱：[silencerichard@163.com](mailto:silencerichard@163.com)
- GitHub：[@0xFANGO](https://github.com/0xFANGO)

---

## 许可证

代码与文档采用 [CC BY-NC 4.0](LICENSE) 非商业许可。IP 形象版权归 0xFANGO 所有，详见 [LICENSE](LICENSE)。

---

由 [0xFANGO](https://github.com/0xFANGO) 维护
