# fango-cut

> 用声明式 JSON、HyperFrames、Whisper 与 FFmpeg 完成口播与录屏视频全流程剪辑。

[English](README.md) · 简体中文 · [← 0xFANGO/skills](../../README.zh-CN.md)

`fango-cut` 把手机直出的口播原片或 16:9 实机录屏，按声明式 JSON 和 HTML/Canvas 主题直接合成可发布的 `.mp4` 与 `.srt` 字幕，不需要手动拉时间轴。

## 效果预览

把一段手机直出的口播原片（左）交给 `fango-cut`，一条流水线自动剪成可直接发布的成片与 `.srt` 字幕（右）：

<p align="center">
  <img src="../../assets/fango-cut-before-after.gif" alt="口播原片与 fango-cut 一键成片效果对比" width="600" />
</p>

整条视频从 `2:43` 原始口播直出到 `2:24` 成片，自动完成了这几件事：

- **构图与画面包装**：人脸自动黄金构图，人像抠图换成暖调虚化背景，再叠上杂志边框和带 IP 形象的底部进度条。
- **节奏剪辑与版式切换**：自动收紧气口和停顿（`2:43 -> 2:24`），按语句节奏切出 `tiltAside`、`cornerNote`、`splitStage` 等版式，不用手动拉时间轴。
- **定制字体字幕**：本机 `whisper.cpp` 做词级时间对齐并按语义断句，自动避让画面里的要点卡和主视觉。
- **人声清理与混音**：DSP 清理口水声和吞咽杂音，配乐自动闪避人声，最后做两遍扫描 EBU R128 响度归一（竖屏 `-14 LUFS` / 横屏 `-16 LUFS`）。

如果视频中间需要插入数据图解、流程动效或录屏特写，`fango-cut` 还内置了 21 套基于 [HyperFrames](https://github.com/heygen-com/hyperframes) 的 HTML/Canvas 主题，全部预览见 [`THEMES.md`](THEMES.md)。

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
- **Python 3**，按需安装 `numpy` + `scipy`（口腔杂音清理）和 `opencv-python` + `Pillow`（16:9 录屏语义聚焦）

## 最小运行示例

在你的内容仓库里一键建工程、质检、出联系表并渲染成片：

```sh
SKILL=.agents/skills/fango-cut

# 1. 生成口播工程（若原片本身美颜已足够，可加 --no-beauty 关闭 FFmpeg 轻美颜）
node "$SKILL/scripts/init-talking-head.mjs" talk.mp4 --title "把一件事跑通"

# 2. 质检版式、对比度与时间轴
node "$SKILL/scripts/compose.mjs" "output/把一件事跑通/_work/episode.json" --check

# 3. 渲染带真实人像与字幕的联系表做人工目检
node "$SKILL/scripts/compose.mjs" "output/把一件事跑通/_work/episode.json"   --sheet "output/把一件事跑通/_work/sheet.jpg"

# 4. 渲染终版 MP4 与 SRT 字幕
node "$SKILL/scripts/compose.mjs" "output/把一件事跑通/_work/episode.json" --render
```

## 统一产出目录与配置

单集视频的所有文件收拢在一个目录里：成片 `.mp4` 和字幕 `.srt` 落在目录顶层，工程中间文件放在同目录下的 `_work/`（传 `--flat` 可扁平输出）：

```text
output/把一件事跑通/
├── 把一件事跑通.mp4   # 可发布成片
├── 把一件事跑通.srt   # 对应字幕
└── _work/             # 剪辑中间文件
    ├── episode.json
    ├── transcript.json
    ├── fixes.json
    ├── sheet.jpg
    └── assets/
```

在内容仓库根目录放一份 `.fango-cut.json`，可以指定输出目录、替换账号落款与形象图，或调整默认美颜档位：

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

把 `"sticker"` 和 `"avatar"` 设为 `false` 即可关闭内置示例形象；如果原片在相机或拍摄 App 里已经有足够美颜，可设为 `"beauty": "off"`（或在单集 `episode.json` 中关闭）避免重复磨皮。配置优先级：命令行参数 > `FANGO_CUT_*` 环境变量 > `.fango-cut.json` > 默认值（`./output`）。

## 包含能力

- **口播合成引擎**（`scripts/compose.mjs`、`scripts/init-talking-head.mjs`）：21 套内置主题（见 [`THEMES.md`](THEMES.md)）、Playwright DOM 对比度与安全区质检、macOS Apple Vision 人脸构图与抠图（`scripts/cutout.swift`）、HyperFrames Studio 预览。
- **定制字体字幕管线**（`scripts/subtitles.mjs`、`presets/`）：Whisper 词级时间戳、语义断句对齐（`align`）、自动避让画中画与图卡、浅深底自动反色、MP4 烧录、ProRes 4444 透明通道 MOV 与 SRT 导出。
- **16:9 录屏语义聚焦**（`scripts/screencast-focus.py`）：静态优先聚光、平滑运镜、圆角锁定画中画与章节胶囊。
- **口腔杂音 DSP 清理**（`scripts/clean-mouth-noise.py`）：用真实底噪采样 + 30ms 余弦交叉淡化替换口水声与吞咽声（`audio-clean`），或收紧长停顿（`breath-cut`）。
- **混音与响度归一**（`scripts/audio-mix.mjs`）：人声频段抽让、轻度侧链闪避、商用授权校验（自动拦截 `CC-BY-NC`）与两遍扫描 EBU R128 归一（竖屏 `-14 LUFS` / 横屏 `-16 LUFS`）。

## 边界说明

- 依赖本机 FFmpeg 与 Node.js 22+。Apple Vision 人脸黄金构图与人像抠图仅在 macOS 上生效；其他系统可正常使用全部 HTML/Canvas 主题、字幕、混音与渲染流程。
- 不替代多轨非线性调色或复杂关键帧特效。
- 不附带商业版权字体、配乐与音效素材，配乐库通过 `FANGO_CUT_AUDIO_LIBRARY` 或 `.fango-cut.json` 指向你自己的合规目录（仅允许 `CC0-1.0`、`Apache-2.0`、`MIT` 或已验证商用素材，自动拦截 `CC-BY-NC`）。

## 致谢

`fango-cut` 离不开以下开源项目与工具：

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

代码与文档采用 MIT 协议；默认示例 IP 形象与对比素材版权归 0xFANGO 所有，可通过配置替换或关闭。详见 [`../../LICENSE`](../../LICENSE)。
