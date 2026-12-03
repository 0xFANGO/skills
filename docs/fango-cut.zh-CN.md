# fango-cut

> 把口播原片或 16:9 桌面录屏交给 AI Agent，通过声明式 JSON、HyperFrames、Whisper 和 FFmpeg 一键产出可发布的 `.mp4` 成片与 `.srt` 字幕。

[English](fango-cut.md) · 简体中文 · [← 返回 0xFANGO/skills](../README.zh-CN.md)

`fango-cut` 可以剪竖版 9:16 口播和横版 16:9 桌面录屏。Agent 把转写、分镜和字幕写入工程，处理人声、构图和混音。想剪掉一句口误或改字幕，可以打开本机的[剪辑工作台](#在浏览器里试剪)。

---

## 前后对比效果：竖版口播 & 横版录屏

### 1. 竖版 9:16：一键剪口播成片（`framed-ip` 底盘）

把手机或相机直出的口播原片（左）交给 `fango-cut`，直接产出可直接发布的带字幕成片（右）：

<p align="center">
  <img src="../assets/fango-cut/before-after-portrait.gif" alt="竖版 9:16 口播原片与 fango-cut 成片对比" width="600" />
</p>

一条口播原片如何一步剪成成片：

- **人像黄金构图与背景虚化**：基于 Apple Vision 人脸检测自动裁切头顶杂物、居中人像，用暖调演播室虚化替换凌乱实景，套上圆角画框、手绘蜡笔进度条与单行封面标题。支持 8 套配色（`Y1`–`Y8`）与选择性自然美颜（原片已有美颜时用 `--no-beauty` 关闭）。
- **节奏与镜头版式**：自动清理长停顿与气口，并按口播语义切换 `cornerNote`、`cornerChars`、`tiltAside`、`splitStage`、`splitWipe`、`frostedBeat`、`circleAvatar`、`framePullback`、`irisSignoff` 等镜头与图卡模板，避开抖音/小红书顶部状态栏、右侧互动栏和底部文案区。
- **竖版口播 + 桌面界面联动（`splitStage` + `broadcast-chime`）**：支持在画框上半区展示像素对齐的高清 UI 截图（`image`）或外挂动态录屏（`clip`，支持平滑 `crop` → `cropTo` 推拉与柔化 `redactions`），搭配按语音卡点的 `clipAnnotations`（`scanRow`、`spotlight`、`callout`）与下窗真人口播同屏联动，并内置 `broadcast-chime` 口播音效包，为 1-2-3 列举和界面框选提供清脆提示音。
- **词级对齐避让字幕**：本机 `whisper.cpp` 词级转写，结合语义断句与术语纠偏表，自动避让弹窗卡片与分屏窗口，同时产出 `.srt` 外挂字幕。
- **口腔杂音清理与广播级混音**：用真实底噪采样 + 30ms 余弦交叉淡化替换口水声和吞咽杂音，配合人声避让 EQ、侧链闪避压低 BGM，最终做两遍 EBU R128 响度归一（竖版 `-14 LUFS`）。

### 2. 横版 16:9：实机录屏语义聚焦与聚光灯

把未裁剪的 16:9 桌面录屏原片（左）交给 `fango-cut`，自动产出 1920×1080 清晰教程成片（右）：

<p align="center">
  <img src="../assets/fango-cut/before-after-landscape.gif" alt="横版 16:9 桌面录屏原片与 fango-cut 语义聚光成片对比" width="840" />
</p>

软件演示录屏最容易字太小、边栏杂乱或者缩放看晕，这条管线主要处理四件事。

- **静态优先裁剪与缓动运镜**：自动裁掉系统状态栏和多余浏览器边栏，镜头默认保持稳定可读，只在真正切换操作步骤时做平滑缓动推进。
- **语义聚光灯高亮**：自动压暗周围干扰界面，只打亮当前正在操作的输入框或配置面板，让观众一眼锁定焦点。
- **锁定圆角人像画中画**：把原片角落的摄像头单独裁成锁定尺寸的圆角卡片，推进缩放或打聚光灯时人像始终清晰不被放大或压暗，同时无缝修补原位置背景。
- **章节胶囊与横版响度标准**：自动叠加左上角步骤胶囊、定制字体避让字幕，并按横版长视频标准做两遍 `-16 LUFS` 响度归一（适配 B 站与 YouTube）。

---

## 完整能力总览

`fango-cut` 把剪辑流程拆成 6 个既能端到端串联、也能单独调用的模块：

| 阶段 | 解决什么问题 | 对应脚本与核心能力 |
|---|---|---|
| **1. 语音转写与校对** | 词级时间戳对齐、专业术语纠偏 | [`scripts/transcribe.mjs`](../skills/fango-cut/scripts/transcribe.mjs)（本机 `whisper.cpp` 或 ElevenLabs）+ `fixes.json` 词表替换 |
| **2. 人声清理与气口剪辑** | 去掉口水声/吞咽杂音、收紧冷场停顿 | [`scripts/clean-mouth-noise.py`](../skills/fango-cut/scripts/clean-mouth-noise.py)（真实底噪采样 + 30ms 余弦交叉淡化，支持 `audio-clean` 无跳切清理与 `breath-cut` 气口裁剪） |
| **3. 竖版口播导演与合成** | 黄金构图、背景虚化、配色与镜头版式、安全区避让 | [`scripts/init-talking-head.mjs`](../skills/fango-cut/scripts/init-talking-head.mjs) + [`scripts/compose.mjs`](../skills/fango-cut/scripts/compose.mjs) + [`scripts/cutout.swift`](../skills/fango-cut/scripts/cutout.swift) |
| **4. 横版 16:9 录屏聚焦** | 去桌面杂边、输入区聚光、锁定圆角画中画、章节胶囊 | [`scripts/screencast-focus.py`](../skills/fango-cut/scripts/screencast-focus.py)（OpenCV + Pillow 确定性帧级合成） |
| **5. 定制字体避让字幕** | 语义断句、避开图卡和画中画、浅深底自动反色 | [`scripts/subtitles.mjs`](../skills/fango-cut/scripts/subtitles.mjs)（3 套预设，支持 MP4 烧录、ProRes 4444 透明通道 MOV 与 SRT 导出） |
| **6. 质检、混音与出片** | DOM 对比度/遮挡自检、音效版权拦截、响度归一、自定义动效渲染 | [`scripts/compose.mjs`](../skills/fango-cut/scripts/compose.mjs)（Playwright QA + 联系表）+ [`scripts/audio-mix.mjs`](../skills/fango-cut/scripts/audio-mix.mjs) + [`scripts/render-anim.mjs`](../skills/fango-cut/scripts/render-anim.mjs) |

### 三道质量闸门（先验再染）

Agent 执行 `fango-cut` 时不会盲目直接出片，而是按 [`skills/fango-cut/SKILL.md`](../skills/fango-cut/SKILL.md) 走三道闸门：

1. **转写和分镜**。先按原声校对词句，再逐段决定画面。讲经历时留真人，演示操作时留实录，讲步骤、数字差异或组成关系时选对应的图。同一期可以换画法。[分镜选型](../skills/fango-cut/references/scene-selection.md)
2. **Gate 2（代码质检与人工目检）**：先跑 `--check` 检查 DOM 对比度、文字溢出、安全区和音频版权，核对原片美颜档位和个人形象配置，再输出带真实人像与字幕的联系表 `sheet.jpg` 做目检。
3. **Gate 3（听感试听与终版渲染）**：先花 1-2 秒导出 `--audio-preview` 检查人声与配乐比例，确认无误再跑 `--render` 出终版 MP4 和 SRT。后续微调配乐支持 `--remux-video` 无损秒级重混，也支持 `--dry-audio` 导出纯干声回剪辑软件精修。

[看同一段讲解里怎么切换流程图、数值比较和组成图](../assets/fango-cut/scene-selection.gif)

---

## 安装与环境依赖

```sh
npx skills add 0xFANGO/skills --skill fango-cut
npm --prefix .agents/skills/fango-cut install
npx --prefix .agents/skills/fango-cut playwright-chromium install chromium
```

系统前置依赖：

- **Node.js 22+**
- **FFmpeg 与 ffprobe**（在 `PATH` 中可用）
- **whisper.cpp**（`whisper-cli` / `whisper-cpp` 及 `~/.cache/whisper-cpp/` 或 `$WHISPER_MODEL` 下的 `ggml-*.bin`）用于本机转写，或配置 `ELEVENLABS_API_KEY`
- **Python 3**：口腔杂音清理需要 `numpy` + `scipy`，16:9 录屏聚焦需要 `opencv-python` + `Pillow`

---

## 最小运行示例

### 在浏览器里试剪

![播放器、可选的图片与字幕，以及下方的三条元素轨道](../assets/fango-cut/editor.webp)

```sh
SKILL=.agents/skills/fango-cut
node "$SKILL/scripts/init-talking-head.mjs" talk.mp4 --title "我的口播" --edit
```

打开终端打印的本机地址，点播放就能看试剪、听声音。点「片中元素」里的一行或下方轨道上的片段，播放器会跳到对应位置，画面中的图片、字幕会随之选中。点「改字」修改字幕，点「移除」拿掉这一处配图或音效。「恢复」和「撤销」可以改回。

「背景音乐」可以给全片配乐。点曲目旁的播放键试听素材，点「应用并播放」听它与人声的搭配。某处音效要换，点那条音效旁的「更换」。选音器显示工程配置的本地音频库，并标出已同步到 Eagle 的素材。

工程自动保存，修改直接反映在播放器里。需要视频文件时点「导出 MP4」，合成完成后开始下载。同一版成片可以直接点「下载 MP4」。配套的 SRT 字幕可在顶部点「下载字幕」获取，两个文件也保存在 `episode.json` 旁的 `editor-exports/` 目录中。

保留原片和分层素材。只有压制好的 MP4 时，画面里的图片和声音已经合在片中，字幕修改可导出为 SRT。

在底部时间线拖动整条配乐、音效或字幕可移动位置。选中后拖左端或右端可调整时长。拉长音效超过素材长度时会循环。相邻字幕紧贴时，移动边界会同步收短相邻字幕，每句至少保留一帧。

工程已有同一版成片时，可以用以下命令直接打开。

```sh
node "$SKILL/scripts/editor-server.mjs" "output/我的口播/_work/episode.json" --preview "output/我的口播/我的口播.mp4"
```

### 口播一键起工程与渲染

```sh
SKILL=.agents/skills/fango-cut

# 1. 生成口播工程（原片已有美颜加 --no-beauty，关闭示例 IP 形象加 --no-mascot）
node "$SKILL/scripts/init-talking-head.mjs" talk.mp4 --title "把一件事跑通"

# 2. 质检版式、对比度、音频授权与时间轴
node "$SKILL/scripts/compose.mjs" "output/把一件事跑通/_work/episode.json" --check

# 3. 渲染带真实人像与字幕的联系表做人工目检
node "$SKILL/scripts/compose.mjs" "output/把一件事跑通/_work/episode.json" \
  --sheet "output/把一件事跑通/_work/sheet.jpg"

# 4. 2 秒音频试听 + 终版 MP4 与 SRT 渲染
node "$SKILL/scripts/compose.mjs" "output/把一件事跑通/_work/episode.json" \
  --audio-preview "output/把一件事跑通/_work/audio-preview.mp3"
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

# 仅渲染自定义 HTML/Canvas 动效片段（任意实现 window.render(t) 的页面）
node "$SKILL/scripts/render-anim.mjs" custom-scene.html --out clip.mp4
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

> **内置示例形象与使用说明**：`fango-cut` 的全部脚本、画框布局和进度条动效采用 [CC BY-NC 4.0](../LICENSE) 非商业许可，个人学习、研究和其他非商业用途可直接使用。商业使用（含售卖、付费产品或服务内使用，以及客户交付和公司内部营利用途）须事先取得 0xFANGO 书面确认。`framed-ip` 附带的方格贴纸与头像（`themes/framed-ip/assets/`）属于作者 0xFANGO 的个人 IP，仅用于首次跑通演示。正式出片或二次创作时，请在 `.fango-cut.json` 里换成你自己的形象/Logo，或直接传 `--no-mascot`（将 `"sticker"` 与 `"avatar"` 设为 `false`）关闭，保留纯文字进度条。

---

## 边界说明

- 依赖本机 FFmpeg 与 Node.js 22+。Apple Vision 人脸黄金构图与人像抠图仅在 macOS 上生效。Linux 和 Windows 可正常使用全部模板渲染、字幕管线，以及录屏聚焦、混音与出片流程。
- 定位于口播、实机录屏和知识讲解类视频的自动化剪辑，不替代多轨非线性调色或复杂关键帧特效。
- 不附带商业版权字体、配乐与音效素材。配乐库通过 `FANGO_CUT_AUDIO_LIBRARY` 或 `.fango-cut.json` 指向你自己的合规目录（仅允许 `CC0-1.0`、`Apache-2.0`、`MIT` 或已验证商用素材，自动拦截 `CC-BY-NC`）。

---

## 致谢

工作台的分镜选中、播放头联动和版本导出参考了 [video-talkcraft 的工作台](https://github.com/Vincentwei1021/video-talkcraft/tree/a2580bc56047870ea7a292c325055c875eb3ac50/workbench)。

`fango-cut` 的能力建立在以下开源项目与生态工具之上：

- **[HyperFrames](https://github.com/heygen-com/hyperframes)**（Apache-2.0）：HTML 转视频确定性渲染引擎与 Studio 时间线预览底座。
- **[whisper.cpp](https://github.com/ggml-org/whisper.cpp)**（MIT）：本机高速词级语音转写。
- **[FFmpeg](https://ffmpeg.org/)**：音视频编解码、滤镜处理与 EBU R128 响度归一。
- **[Playwright](https://playwright.dev/)**（Apache-2.0）与 **[GSAP](https://gsap.com/)**：自动化 DOM 排版/对比度质检与动效基础。
- **[OpenCV](https://opencv.org/)**、**[SciPy](https://scipy.org/)**、**[NumPy](https://numpy.org/)** 与 **[Pillow](https://python-pillow.org/)**：16:9 录屏语义聚焦与口腔杂音 DSP 清理。
- **Apple Vision 与 CoreImage**：macOS 人脸构图与人像分割能力。
- **SIL OFL 1.1 开源字体**：[Noto CJK](https://github.com/notofonts/noto-cjk)、[资源圆体（Resource Han Rounded）](https://github.com/CyanoHao/Resource-Han-Rounded)、[霞鹜漫黑（LXGW Marker Gothic）](https://github.com/lxgw/LxgwMarkerGothic)、[Maple Mono](https://github.com/subframe7536/maple-font)。

## 测试

```sh
npm --prefix skills/fango-cut test
```

## 许可证

代码与文档采用 [CC BY-NC 4.0](../LICENSE) 非商业许可（商业使用须事先取得 0xFANGO 书面确认）。IP 形象版权归 0xFANGO 所有，支持通过配置替换或关闭。详见 [`LICENSE`](../LICENSE)。
