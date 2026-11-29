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
| 口播与录屏视频全流程剪辑（Whisper 转写、去口腔杂音、21 套主题动效、定制字体避让字幕、混音响度归一、导出 MP4/SRT） | [`fango-cut`](skills/fango-cut/SKILL.md) | `npx skills add 0xFANGO/skills --skill fango-cut` | [中文说明](skills/fango-cut/README.zh-CN.md) · [English](skills/fango-cut/README.md) · [21 套主题](skills/fango-cut/THEMES.md) |
| 以首次访客视角检查并打磨开源仓库（README、API、CI、发版、社区文件与质量自检） | [`open-source-polish`](skills/open-source-polish/SKILL.md) | `npx skills add 0xFANGO/skills --skill open-source-polish` | [README](skills/open-source-polish/README.md) · [检查清单](skills/open-source-polish/references/checklist.md) |

每个 skill 的详细用法、效果预览、依赖说明与致谢都在各自目录下独立维护。

---

## 商业合作与定制

本仓库代码与文档按 MIT 协议开源。如果你有品牌定制视频主题包、团队级 Agent Skill 工作流落地、自动化内容生产管线定制或方格 IP 形象商业授权需求，欢迎直接联系沟通：

- 邮箱：[silencerichard@163.com](mailto:silencerichard@163.com)
- GitHub：[@0xFANGO](https://github.com/0xFANGO)

---

## 许可证

代码与文档采用 [MIT 许可证](LICENSE)。创作者 IP 形象与对比演示素材（`assets/fango-mascot.png`、`assets/fango-cut-before-after.gif`、`assets/fango-cut-landscape-before-after.gif` 及 `skills/fango-cut/themes/framed-ip/assets/` 中的默认示例素材）版权归 0xFANGO 所有，仅用于仓库展示与默认示例渲染，详见 [LICENSE](LICENSE) 中的 Artwork Notice。

---

由 [0xFANGO](https://github.com/0xFANGO) 维护
