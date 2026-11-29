# fango-cut

> 把口播原片和 16:9 实机录屏交给 AI Agent，用声明式 JSON、HyperFrames、Whisper 和 FFmpeg 直接产出可发布的成片与字幕。

[English](fango-cut.md) · 简体中文 · [← 0xFANGO/skills](../README.zh-CN.md)

`fango-cut` 是一套端到端的视频剪辑 Skill，覆盖**竖版 9:16 口播**与**横版 16:9 实机录屏**两条主产线，同时自带 **21 套 HTML/Canvas 动效与图解主题**。你把原片交给 Agent，从语音转写、人声清理，到人像包装、录屏聚焦与避让字幕，再到质量自检和响度混音，整套流程都按声明式工程自动跑完，不需要在剪辑软件里手动拖时间轴。

---

## 效果对比：竖版口播 & 横版录屏

### 1. 竖版 9:16｜口播一键成片

把一段手机直出的口播原片（左）交给 `fango-cut`，自动产出可直接发布的成片和 `.srt` 字幕（右）：

<p align="center">
  <img src="../assets/fango-cut/before-after-portrait.gif" alt="竖版 9:16 口播原片与 fango-cut 成片对比" width="600" />
</p>

整条视频从 `2:43` 原始直出精剪到 `2:24` 成片，流水线自动处理了这几件事：

- **人像构图与画框包装**：macOS 上用 Apple Vision 做人脸黄金构图并抠出人像，把杂乱实拍背景换成暖调景深虚化，再叠上高对比度杂志边框和底部 IP 进度条。如果原片在拍摄 App 里已经带美颜，支持直接关闭二次磨皮。
- **气口收紧与导演版式**：自动裁掉长停顿和冗余气口（`2:43 -> 2:24`），再按语句结构切出倾斜强调页（`tiltAside`）、角落要点卡（`cornerNote`）、上下分屏图卡（`splitStage`）和章节毛玻璃停顿（`frostedBeat`），所有元素避开短视频平台的底栏与右侧互动区。
- **词级定制字幕**：本机 `whisper.cpp` 生成词级时间戳，按语义断句并自动避开画面里的卡片和主视觉。
- **人声清理与出版级混音**：DSP 采样真实底噪抹除口水声与吞咽杂音，配乐自动侧链闪避人声，最后做两遍扫描 EBU R128 响度归一（竖屏 `-14 LUFS`）。

### 2. 横版 16:9｜实机录屏精剪

把一段未裁切的 16:9 桌面实机录屏（左）交给 `fango-cut`，自动完成画框裁切与操作聚光，同时锁定右下角人像并补齐章节包装（右）：

<p align="center">
  <img src="../assets/fango-cut/before-after-landscape.gif" alt="横版 16:9 录屏原片与 fango-cut 语义聚光成片对比" width="840" />
</p>

面向软件演示和桌面教程，横屏流水线重点处理画面字太小、镜头乱晃和重点发散，自动完成下面四步：

- **静态优先构图与平滑运镜**：自动裁掉系统顶部菜单栏与无关浏览器边框，把主工作区放进干净画幅里，只在话题切换时用三次缓动平滑推进，不搞让人头晕的全程跟随缩放。
- **语义聚光（Spotlight）**：讲到具体输入框或关键界面时，自动压暗周围非焦点区域并点亮目标卡片，让观众一眼锁定当前操作。
- **锁定圆角人像画中画**：把原录屏右下角的摄像头单独提取并锁定在圆角人像框里，无论主画面放大还是压暗，人像始终清晰且不被裁切，原位底图自动无缝修补。
- **章节胶囊与横屏混音**：按节奏在左上角弹出章节标签，搭配定制字体字幕和两遍扫描 `-16 LUFS` 响度归一，直接适配 B 站和 YouTube 横屏规范。

### 3. 21 套内置 HTML/Canvas 动效主题

当口播或录屏中间需要插入概念拆解、数据对比或流程示意图时，`fango-cut` 内置了 21 套基于 [HyperFrames](https://github.com/heygen-com/hyperframes) 的确定性渲染主题（3 套核心视频底盘 + 18 套图解与动效主题）。下方为部分预览：

| Living Screencast | Swiss Motion | Paper Popup |
|---|---|---|
| <img src="../assets/fango-cut/previews/living-screencast.gif" alt="living-screencast 预览" width="260" /> | <img src="../assets/fango-cut/previews/swiss-motion.gif" alt="swiss-motion 预览" width="260" /> | <img src="../assets/fango-cut/previews/paper-popup.gif" alt="paper-popup 预览" width="260" /> |

全部 21 套主题的适用场景与动图预览见 [`docs/fango-cut-themes.md`](fango-cut-themes.md)。

---

## 这个 Skill 完整能干什么

`fango-cut` 把一条视频从“原始素材”到“可发布成片”拆成了 6 个可独立调用、也可串联执行的模块：

| 阶段 | 解决什么问题 | 对应脚本与核心能力 |
|---|---|---|
| **1. 语音转写与校对** | 词级时间戳对齐、专业术语纠偏 | [`scripts/transcribe.mjs`](../skills/fango-cut/scripts/transcribe.mjs)（本机 `whisper.cpp` 或 ElevenLabs）+ `fixes.json` 词表替换 |
| **2. 人声清理与气口剪辑** | 去掉口水声/吞咽杂音、收紧冷场停顿 | [`scripts/clean-mouth-noise.py`](../skills/fango-cut/scripts/clean-mouth-noise.py)（真实底噪采样 + 30ms 余弦交叉淡化，支持 `audio-clean` 无跳切清理与 `breath-cut` 气口裁剪） |
| **3. 竖版口播导演与合成** | 黄金构图、背景虚化、版式切换、安全区避让 | [`scripts/init-talking-head.mjs`](../skills/fango-cut/scripts/init-talking-head.mjs) + [`scripts/compose.mjs`](../skills/fango-cut/scripts/compose.mjs) + [`scripts/cutout.swift`](../skills/fango-cut/scripts/cutout.swift) |
| **4. 横版 16:9 录屏聚焦** | 去桌面杂边、输入区聚光、锁定圆角画中画、章节胶囊 | [`scripts/screencast-focus.py`](../skills/fango-cut/scripts/screencast-focus.py)（OpenCV + Pillow 确定性帧级合成） |
| **5. 定制字体避让字幕** | 语义断句、避开图卡和画中画、浅深底自动反色 | [`scripts/subtitles.mjs`](../skills/fango-cut/scripts/subtitles.mjs)（3 套预设，支持 MP4 烧录、ProRes 4444 透明通道 MOV 与 SRT 导出） |
| **6. 质检、混音与出片** | DOM 对比度/遮挡自检、音效版权拦截、响度归一 | [`scripts/compose.mjs`](../skills/fango-cut/scripts/compose.mjs)（Playwright QA + 联系表）+ [`scripts/audio-mix.mjs`](../skills/fango-cut/scripts/audio-mix.mjs)（EBU R128） |

### 三道质量闸门（先验再染）

Agent 执行 `fango-cut` 时不会盲目直接出片，而是按 [`skills/fango-cut/SKILL.md`](../skills/fango-cut/SKILL.md) 走三道闸门：

1. **Gate 1（转写与分镜）**：先拿原声转写和术语纠偏表，再排分镜节奏。口播保持 75% 以上时间留给真人出镜，只在真正切换观点时切卡片或图解。
2. **Gate 2（代码质检与人工目检）**：先跑 `--check` 检查 DOM 对比度、文字溢出、安全区和音频版权，核对原片美颜档位和个人形象配置，再输出带真实人像与字幕的联系表 `sheet.jpg` 做目检。
3. **Gate 3（听感试听与终版渲染）**：先花 1-2 秒导出 `--audio-preview` 检查人声与配乐比例，确认无误再跑 `--render` 出终版 MP4 和 SRT。后续微调配乐支持 `--remux-video` 无损秒级重混，也支持 `--dry-audio` 导出纯干声回剪辑软件精修。

---

## 安装与环境依赖

```sh
npx skills add 0xFANGO/skills --skill fango-cut
npm --prefix .agents/skills/fango-cut install
npx --prefix .agents/skills/fango-cut playwright-chromium install chromium
```

系统依赖：

- **Node.js 22+**
- **FFmpeg 与 ffprobe**（在 `PATH` 中可用）
- **whisper.cpp**（`whisper-cli` / `whisper-cpp` 及 `~/.cache/whisper-cpp/` 或 `$WHISPER_MODEL` 下的 `ggml-*.bin`）用于本机转写，或配置 `ELEVENLABS_API_KEY`
- **Python 3**：口腔杂音清理需要 `numpy` + `scipy`，16:9 录屏聚焦需要 `opencv-python` + `Pillow`

---

## 最小运行示例

### 口播一键起工程与渲染

```sh
SKILL=.agents/skills/fango-cut

# 1. 生成口播工程（原片已有美颜加 --no-beauty，关闭示例 IP 形象加 --no-mascot）
node "$SKILL/scripts/init-talking-head.mjs" talk.mp4 --title "把一件事跑通"

# 2. 质检版式、对比度、音频授权与时间轴
node "$SKILL/scripts/compose.mjs" "output/把一件事跑通/_work/episode.json" --check

# 3. 渲染带真实人像与字幕的联系表做人工目检
node "$SKILL/scripts/compose.mjs" "output/把一件事跑通/_work/episode.json"   --sheet "output/把一件事跑通/_work/sheet.jpg"

# 4. 2 秒音频试听 + 终版 MP4 与 SRT 渲染
node "$SKILL/scripts/compose.mjs" "output/把一件事跑通/_work/episode.json"   --audio-preview "output/把一件事跑通/_work/audio-preview.mp3"
node "$SKILL/scripts/compose.mjs" "output/把一件事跑通/_work/episode.json" --render
```

### 独立子命令（按需单用）

```sh
# 仅跑定制字体避让字幕（烧录 MP4 或导出 ProRes 4444 透明字幕轨）
node "$SKILL/scripts/subtitles.mjs" align transcript.json lines.txt --preset s2-clean-shadow --out subtitles.json --srt subtitles.srt
node "$SKILL/scripts/subtitles.mjs" render talk.mp4 subtitles.json out.mp4 --preset s2-clean-shadow

# 仅跑口腔杂音 DSP 清理（不改变画面节奏）
python3 "$SKILL/scripts/clean-mouth-noise.py" --input raw.mp4 --output clean.mp4 --mode audio-clean

# 仅跑 16:9 实机录屏语义聚焦
python3 "$SKILL/scripts/screencast-focus.py" --spec shots.json --output screencast_final.mp4
```

---

## 统一产出目录与配置

单集视频的所有文件收拢在一个目录里：可发布成片 `.mp4` 和 `.srt` 落在目录顶层，工程中间文件放在同目录下的 `_work/`（传 `--flat` 可扁平输出）：

```text
output/把一件事跑通/
├── 把一件事跑通.mp4   # 可发布成片
├── 把一件事跑通.srt   # 对应字幕
└── _work/             # 剪辑中间文件
    ├── episode.json
    ├── transcript.json
    ├── fixes.json
    ├── sheet.jpg
    ├── audio-preview.mp3
    └── assets/
```

在内容仓库根目录放一份 `.fango-cut.json`，可以指定默认输出目录、账号落款、形象图与美颜档位：

```json
{
  "outputDir": "~/Movies/待发布",
  "handle": "@你的账号",
  "cta": "下期见",
  "beauty": "natural",
  "sticker": "./brand/mascot.png",
  "avatar": "./brand/avatar.jpg"
}
```

把 `"sticker"` 和 `"avatar"` 设为 `false`（或传 `--no-mascot`）即可关闭内置示例形象。如果原片在相机或拍摄 App 里已经有足够美颜，可设为 `"beauty": "off"`（或在单集 `episode.json` 中关闭）避免重复磨皮。配置优先级：命令行参数 > `FANGO_CUT_*` 环境变量 > `.fango-cut.json` > 默认值（`./output`）。

> **内置示例形象与二创说明**：`fango-cut` 的全部脚本和 21 套主题（含边框与进度条动效）均按 MIT 协议开源，可自由二创和商用。`framed-ip` 附带的方格贴纸与头像（`themes/framed-ip/assets/`）属于作者 0xFANGO 的个人 IP，仅用于首次跑通演示。正式出片或二次创作时，请在 `.fango-cut.json` 里换成你自己的形象/Logo，或直接传 `--no-mascot`（将 `"sticker"` 与 `"avatar"` 设为 `false`）关闭，保留纯文字进度条。

---

## 边界说明

- 依赖本机 FFmpeg 与 Node.js 22+。Apple Vision 人脸黄金构图与人像抠图仅在 macOS 上生效。Linux 和 Windows 可正常使用全部 HTML/Canvas 主题、字幕管线，以及录屏聚焦、混音与渲染流程。
- 定位于口播、实机录屏和知识讲解类视频的自动化剪辑，不替代多轨非线性调色或复杂关键帧特效。
- 不附带商业版权字体、配乐与音效素材。配乐库通过 `FANGO_CUT_AUDIO_LIBRARY` 或 `.fango-cut.json` 指向你自己的合规目录（仅允许 `CC0-1.0`、`Apache-2.0`、`MIT` 或已验证商用素材，自动拦截 `CC-BY-NC`）。

---

## 致谢

`fango-cut` 的能力建立在以下开源项目与生态工具之上：

- **[HyperFrames](https://github.com/heygen-com/hyperframes)**（Apache-2.0）：HTML 转视频确定性渲染引擎与 Studio 时间线预览底座。
- **[whisper.cpp](https://github.com/ggml-org/whisper.cpp)**（MIT）：本机高速词级语音转写。
- **[FFmpeg](https://ffmpeg.org/)**：音视频编解码、滤镜处理与 EBU R128 响度归一。
- **[Playwright](https://playwright.dev/)**（Apache-2.0）与 **[GSAP](https://gsap.com/)**：自动化 DOM 排版/对比度质检与动效基础。
- **[OpenCV](https://opencv.org/)**、**[SciPy](https://scipy.org/)**、**[NumPy](https://numpy.org/)** 与 **[Pillow](https://python-pillow.org/)**：16:9 录屏语义聚焦与口腔杂音 DSP 清理。
- **Apple Vision 与 CoreImage**：macOS 人脸构图与人像分割能力。
- **SIL OFL 1.1 开源字体**：[Noto CJK](https://github.com/notofonts/noto-cjk)、[资源圆体（Resource Han Rounded）](https://github.com/CyanoHao/Resource-Han-Rounded)、[霞鹜漫黑（LXGW Marker Gothic）](https://github.com/lxgw/LxgwMarkerGothic)、[Maple Mono](https://github.com/subframe7536/maple-font)。
- **[Lemo-Opuscar](https://github.com/lemomo-ai/lemo-opuscar)**：分层导演节奏与物理媒材风格的参考灵感来源（本仓库规则与代码均为独立编写）。

## 测试

```sh
npm --prefix skills/fango-cut test
```

## 许可证

代码与文档采用 MIT 协议。默认示例 IP 形象与对比素材版权归 0xFANGO 所有，可通过配置替换或关闭，详见 [`LICENSE`](../LICENSE)。
