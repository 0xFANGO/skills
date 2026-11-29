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
| 竖版口播与横版 16:9 录屏全流程剪辑（Whisper 转写、去口腔杂音、21 套主题动效、避让字幕、混音响度归一、导出 MP4/SRT） | [`fango-cut`](skills/fango-cut/SKILL.md) | `npx skills add 0xFANGO/skills --skill fango-cut` | [完整说明与效果对比](docs/fango-cut.zh-CN.md) · [English](docs/fango-cut.md) · [21 套主题画廊](docs/fango-cut-themes.md) |
| 以首次访客视角检查并打磨开源仓库（README、API、CI、发版、社区文件与质量自检） | [`open-source-polish`](skills/open-source-polish/SKILL.md) | `npx skills add 0xFANGO/skills --skill open-source-polish` | [说明](skills/open-source-polish/README.md) · [检查清单](skills/open-source-polish/references/checklist.md) |

### 认识 `fango-cut`

`fango-cut` 是一套面向 AI Agent 的全流程视频剪辑技能，覆盖**竖版 9:16 口播**与**横版 16:9 实机录屏**两条产线。它基于声明式 JSON、HyperFrames、Whisper 和 FFmpeg，把人脸黄金构图、人像虚化包装、气口与口腔杂音清理、录屏输入区聚光、锁定圆角画中画、定制字体避让字幕、21 套内置动效主题，以及 EBU R128 响度混音串成一条可复现的流水线，全程不用手动拉时间轴。

- 完整能力说明、**横版与竖版前后对比动图**及快速上手：**[`docs/fango-cut.zh-CN.md`](docs/fango-cut.zh-CN.md)**（[English](docs/fango-cut.md)）
- 全部 21 套内置动效与图解主题预览：**[`docs/fango-cut-themes.md`](docs/fango-cut-themes.md)**

> 展示动图（`assets/`）与长文档（`docs/`）均存放在 `skills/` 目录之外，安装 `fango-cut` 时只下载轻量运行文件（约 1.8 MB），不会把演示动图带进你的本地项目。

---

## 商业合作与定制

本仓库代码与文档按 MIT 协议开源。如果你有品牌定制视频主题包、团队级 Agent Skill 工作流落地、自动化内容生产管线定制或方格 IP 形象商业授权需求，欢迎直接联系沟通：

- 邮箱：[silencerichard@163.com](mailto:silencerichard@163.com)
- GitHub：[@0xFANGO](https://github.com/0xFANGO)

---

## 许可证

代码与文档采用 [MIT 许可证](LICENSE)。创作者 IP 形象与对比演示素材（`assets/fango-mascot.png`、`assets/fango-cut/before-after-portrait.gif`、`assets/fango-cut/before-after-landscape.gif` 及 `skills/fango-cut/themes/framed-ip/assets/` 中的默认示例素材）版权归 0xFANGO 所有，仅用于仓库展示与默认示例渲染，详见 [LICENSE](LICENSE) 中的 Artwork Notice。

---

由 [0xFANGO](https://github.com/0xFANGO) 维护
