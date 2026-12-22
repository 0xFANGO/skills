# 横屏录屏静镜头聚焦与口播去咂巴嘴清理规范

本规范面向 `16:9`（`1920x1080`）带角落人像小窗的实操录屏、白板讲解以及带近距麦录音的口播成片，配套脚本为 `scripts/screencast-focus.py` 与 `scripts/clean-mouth-noise.py`。


> **最新审美同步（2026-12）**：`compose.mjs` 的 `screenFocus` 模板已默认采用**编辑台克制聚光审美**——暖米点阵纸底板（`#F8F4E8`）、圆角浮窗（`r=16`）、非聚光片段保持 `100%` 原屏亮度零压暗；聚光仅用于占比 `< 40%` 的子区域（渲染前必须用 `scripts/measure-spotlight.py` 1:1 量测防切边），以自适应建筑 L 型角标（浅色 UI `#22529A` / 深色 UI `#F5B82E`）+ 细发丝线 + 单次扫光 + 极轻框外压暗（`dimOpacity: 0.12–0.15`）+ 极简角标胶囊替代粗实线框；输出统一走 `scale=out_color_matrix=bt709:out_range=tv,format=yuv420p` 避免白屏发灰。详见 `references/scene-selection.md`。

## 一、横屏录屏静镜头聚焦（`scripts/screencast-focus.py`）

长课优先遵循[长课聚焦检查](scene-selection.md#long-course-focus)。讲整体关系时回全图，目标已清楚但难定位时可将周围轻压暗 12%–15%。需要跟做或读小字时，实际放大录屏操作区，保留相邻标签和操作结果。讲师小窗始终可见，大小、位置和亮度保持稳定。下文较强的压暗、装饰和静止白板的默认处理适用于其他录屏。

默认保持画面静止，先按讲解主题和真实操作定构图，再决定是否动镜头；画面只保留当前主题所需信息，裁掉无关浏览器栏、工具条和侧栏噪音。

1. **白板纯净构图（`whiteboardBox`）**：
   - 白板页面（Ryugi、Excalidraw 等）直接按白板内框的精确 `16:9` 坐标向内裁 `2px`（`wb_clean_16x9`），裁掉浏览器标签页、地址栏、白板顶部工具条、画框外灰字、系统状态栏与底部 Dock。
   - 底部留 `24–28px` 纯白留白，把白板底部总结条抬高到字幕安全区之上。
   - 白板讲解期间保持完全静止；只有作者实际缩放或拖动画板换视角时，才做一次 `0.40–0.45s` 平滑跟正，到位后锁死。
2. **静镜头优先与语义触发运镜**：
   - 口播解释概念或读屏期间，即使鼠标小幅移动，镜头也保持完全静止，不做连续鼠标跟随。
   - 只在四类真实节点做单次 `0.40–0.55s` 缓动（`cut: false`），到位后锁死：
     - 进入输入框打字或回看提示词；
     - 鼠标悬停或点击关键功能按钮、菜单项、下拉框（如 `Explore`、`Sort by`、`Star / Fork / Watch / Sponsor`、`Code`、`Releases`）；
     - 口播明确指向画面中的某个语义区域（如最近提交时间线、中英文切换条、安装包列表中的 `.dmg` / `.msi` 行、新弹出的桌面应用窗口）；
     - 窗口布局变化（如关闭无关侧栏）或切入高信息密度区块（如重点表格），完整包住上下文锚点。
   - 跨应用或跨页面跳转一律用精确到帧的硬切（`cut: true`），禁止切换前后提前漂移。
3. **干扰裁切与悬浮窗口净化**：
   - 裁掉 `16:10` 录屏两侧黑边与顶部系统菜单栏。
   - 编辑器内与当前讲解无关的边栏（如右侧 Git 面板）直接裁出取景框；悬浮窗口背景露出无关聊天列表或杂乱桌面时，按悬浮窗精确内边界裁切，居中浮在暖米纸底板（`#F4F1EA -> #E7E2D8`）上，加 `14px` 圆角和柔阴影（`fit: "card"`）。
4. **语义聚光聚焦（`spotlight` 与相邻滑移 `glide`）及完整信息红线**：
   - 适用于三类聚焦对象：输入框打字、鼠标悬停/点击的功能按钮与下拉菜单、口播明确指向的页面区块。推近到目标居中构图（Retina 录屏推近时优先贴近 `1:1` 原始像素，缩小用 `INTER_AREA`、放大用 `INTER_CUBIC` 保持文字锐利），周围平滑压暗（炭黑透明度 `0.38–0.48`，入场 `0.35–0.50s`、退场 `0.20–0.28s`），按目标实际圆角矩形精确挖空并加细光环，讲解期间保持静止并完整保留上下文标题与操作栏。
   - **相邻元素聚光滑移（`glide: true`）**：在同一静止页面连续讲解相邻按钮、展开下拉菜单或逐行拆解列表时（如 `All4 -> Star -> Fork -> Watch -> Sponsor`、`Code -> Clone 下拉框`、`Assets -> .dmg -> .msi`），后续分镜设 `"glide": true`，聚光挖空框与圆角按 `ease_in_out_cubic`（`0.30–0.38s`）平滑滑移到下一个目标，周围压暗层保持恒定、不闪亮。
   - 从原片单独提取角落人像小窗，做圆角、暖白细框和投影，固定叠在最顶层（高于缩放层与聚光压暗层）；底层原小窗区域用 `1/2` 尺度 `cv2.inpaint(..., INPAINT_TELEA)` 局部修复填平，避免重影或色块突兀。

用法示例：

```bash
# 先出 16 帧质检接触表
python3 .agents/skills/fango-cut/scripts/screencast-focus.py \
  --config output/demo/_work/shots.json \
  --preview output/demo/_work/gate2-sheet.jpg

# 渲染全片并自动执行音频去咂巴嘴清理 + BGM/交互音效混音
python3 .agents/skills/fango-cut/scripts/screencast-focus.py \
  --config output/demo/_work/shots.json \
  --out output/demo/_work/final.mp4 \
  --clean-mouth-noise \
  --audio-mix \
  --audio-report output/demo/_work/audio-mix-plan.json

# 仅重混音（无损复制视频流，秒级迭代 BGM/交互音效，同时可出纯音频 MP3 试听）
python3 .agents/skills/fango-cut/scripts/screencast-focus.py \
  --config output/demo/_work/shots.json \
  --remux-audio output/demo/_work/final_dry.mp4 \
  --out output/demo/_work/final.mp4 \
  --audio-preview output/demo/_work/audio-preview.mp3

# 单独校验混音与音效计划（不渲染视频）
node .agents/skills/fango-cut/scripts/audio-mix.mjs screencast output/demo/_work/shots.json --check
```

### 横屏录屏配乐与桌面交互音效（`audio` 与 `interactions`）

`shots.json` 可选配置 `audio` 与 `interactions`，由 `scripts/audio-mix.mjs screencast` 自动完成商业授权校验、人声闪避（sidechain ducking）、`-16 LUFS / -1.2 dBTP` 响度标准化和桌面操作提示音混音：

- **`audio`**：支持 `bgm` / `mood`、`bgmEnterAt`、`bgmFadeInSec`、`bgmFadeOutSec`、`bgmUnderVoiceDb`、`bgmSoloDb`、`targetLufs`、`truePeakDb`、`muteRanges`（例如演示自带原声的成片片段时彻底静默背景 BGM）及 `autoSfx`（默认 `true`，自动为章节胶囊加 `tick`、为 `spotlight` 聚焦加 `zoom`、为 `glide: true` 加 `glide`）。
- **`interactions`**：声明式帧同步桌面交互音效数组（`{ "at": 12.4, "type": "click", "reason": "open-panel" }`），支持 13 种语义预设：
  - `pop`（窗口/面板弹出）、`click`（按钮点击）、`drop`（文件拖入/落位）
  - `type`（连贯键盘打字）、`key`（单键敲击）、`return`（回车发送/确认）
  - `zoom`（聚光/放大）、`glide`（聚光滑移）、`switch`（切屏/切换）、`shutter`（截屏/画面定格）
  - `reveal`（成片效果揭晓）、`thump`（重点强调）、`tick`（章节/条目轻点）
- 单个分镜也可通过 `shot.sfx` 覆盖或追加音效（`sfx: false` 可关闭该分镜自动音效）；显式交互音效优先级高于邻近自动音效，`muteRanges` 区间内会自动跳过非显式自动提示音。

## 二、口播去咂巴嘴与气口精剪（`scripts/clean-mouth-noise.py`）

近距麦克风在低底噪录音环境下，容易放大非语音停顿中的咂巴嘴（`2.4–10 kHz` 尖锐瞬态脉冲）和咽口水/重气口（`70–1000 Hz` 非周期闷响）。脚本通过三重防误切保护人声：

- 声学 VAD（`140–3400 Hz` 频带 RMS `> -32 dB`）结合基频周期自相关检测（`80–380 Hz`，保护轻声韵母）；
- 合并 `< 140 ms` 词内停顿，并在人声前后外扩 `±75 ms` 辅音保护边界；
- 传入 `--transcript`（Whisper 逐词 JSON）时，停顿内落有真实词中点则跳过处理。

支持两种模式：

1. **音频净化模式（`--mode audio-clean`，默认）**：
   - 适用于横屏录屏与带 B-roll 动效的口播成片，保持视频帧数与时间轴完全一致（`-c:v copy`，零跳帧）。
   - 采集本片最安静区间作为真实房间底噪，将停顿内的咂巴嘴与咽口水按 `-26 dB` 衰减并混入自然底噪，两端加 `30 ms` 余弦淡入淡出，避免硬静音造成的抽真空感。
2. **气口精剪模式（`--mode breath-cut`）**：
   - 适用于竖屏纯口播前置粗剪：先执行音频净化消除短停顿里的咂巴嘴，再将超过 `--min-cut-sec`（默认 `0.45s`）的咽口水/长停顿物理裁短至 `--keep-pause-sec`（默认 `0.16s`），按帧边界对齐并输出 `cut_map.json` 供后续字幕重映射。

用法示例：

```bash
# 横屏录屏或成片音频净化（无损视频流 + 声谱对照图）
python3 .agents/skills/fango-cut/scripts/clean-mouth-noise.py \
  --input output/demo/_work/final_raw.mp4 \
  --output output/demo/_work/final.mp4 \
  --mode audio-clean \
  --transcript output/demo/_work/transcript.json \
  --report output/demo/_work/mouth_noise_report.json \
  --qa-img output/demo/_work/mouth_noise_before_after.jpg

# 竖屏纯口播前置气口精剪
python3 .agents/skills/fango-cut/scripts/clean-mouth-noise.py \
  --input output/demo/_work/talk_raw.mp4 \
  --output output/demo/_work/talk_trimmed.mp4 \
  --mode breath-cut \
  --min-cut-sec 0.45 --keep-pause-sec 0.16 \
  --cut-map output/demo/_work/cut_map.json
```


## 三、口播节奏精剪与纯触觉音效规范（`speech_edit` 与 `tactile-explainer`）

<a id="speech-review"></a>

### 先逐句检查口误与重说

1. 结合原声和校正稿通读每一章，连读相邻句尾与句首。查找结巴、重复起头、半句放弃、说错后改口和跨句重录。区分识别错误、刻意强调、举例补充与口误。单凭重复字词或停顿不能决定删除。
2. 优先保留完整且正确的一遍。两遍同样完整时优先保留后一次，前一句独有的前提、限定、转折和步骤编号要留住。若后一遍只重复了完整句的末尾，保留原句。避免跨两遍拼半句话。无可靠改口或听不清时保留原声并标记待核。
3. 通读剪后的实际讲稿，检查断句、缺主语、漏步骤、残留半句和重复。再处理气口，保留阅读图表和操作演示的时间。回听每个改口接缝前后完整语句，检查吞字、重音突变和呼吸。无法试听时明确说明，单独记录已做的文字和电平检查。
4. 每次改变剪点或倍速后，按同一时间映射更新讲稿、课件、讲师、字幕与章节进度。对照最终成片检查开头、各章边界和片尾有无漂移。指定语速时按剪后口播量和含停顿的成片时长复算，变速保留音高。

### 1. 口播气口与句中卡顿精剪（先剪节奏，再对画面）

当成片存在大量句中卡顿（如连接词后 `0.5–1.0s` 停顿）或偏长的句子气口时，应在去咂巴嘴（`audio-clean`）之后、排分镜与对齐字幕之前，先做一次帧对齐的口播节奏精剪：

- **真声学静默检测**：按 `5ms` RMS 窗扫描实录波形（阈值 `max(noise_floor + 12 dB, -44 dB)`），不盲信 Whisper 词边界，绝不误切轻声辅音或词尾。
- **四档停顿节奏**：
  1. **句中/词中卡顿**：压到 **`0.067s`（2 帧）**，两端各留 `>= 26ms` 静默缓冲；
  2. **常规句间气口**：统一收紧到 **`0.200s`（6 帧）**；
  3. **大章节转折 / 设问留白**：保留 **`0.267–0.333s`（8–10 帧）**；
  4. **录屏动态交互保护**：屏蔽右下角人像小窗后检测像素变化 `> 4%` 的滚动/点击窗口，避免切在连续 UI 滚动中间。
- **零漂移拼接**：在静默内按 `30fps` 帧边界裁切视频，音频在切点静默区做原地 `10ms` `cos² / sin²` 淡出淡入，保证 150+ 刀后音画漂移 `< 10ms`；同步输出 `cut_map.json` 与重映射后的 `transcript_edited.json`，再跑 `subtitles.mjs align`。

### 2. 默认干净人声策略与高码率导出规范

- **音效默认关闭（opt-in）**：`framed-ip` 主题与 `compose.mjs` 默认 `sfxPack: "off"`、`sfxDensity: "off"`，优先保留干净人声 + 克制低铺 BGM，避免高频 UI/转场音效抢人声或引起听觉疲劳；仅当明确需要音效点缀时，在 `episode.json` 中显式指定 `audio.sfxPack`（如 `"tactile-explainer"` / `"framed-editorial"`）或 `audio.sfx: true`。
- **平台友好视频码率（默认 VBV ABR + 1s GOP）**：静态录屏若直接用默认长 GOP 的 CRF 18 编码，容易塌陷到 `0.9–1.7 Mbps`，上传抖音 / 小红书 / B 站后二次转码细节劣化明显。`compose.mjs` 与 `screencast-focus.py` 默认按分辨率面积缩放 VBV ABR（1080p 默认 `10000k` 目标、`16000k` 峰值、`20000k` 缓冲、`-g <fps> -keyint_min <fps>`），静态段仍稳定维持高码率且无 CBR 填充浪费；如需自定义，可在 `episode.json` 中通过 `videoEncode` 覆盖（支持 `mode: "abr" | "crf"`、`bitrateKbps`、`maxrateKbps`、`bufsizeKbps`、`crf`、`gop`、`preset`）。

### 3. 可选 16 枚纯触觉实录音效库规范（opt-in `sfxPack: "tactile-explainer"`）

高信息密度知识/科技/录屏视频**拒绝吵闹的综艺音效**（弹簧、匕首、锣声、惊呼等会干扰人声与注意力），统一使用 16 枚真实录制的 CC0 / MIT / Mixkit 商用安全物理与交互拟音（`sfx/tactile/`）：

- **短促无旋律**：全部控制在 `85–540ms`、48 kHz 立体声 WAV、峰值 `≤ -2.0 dBFS`、混音自然压在人声下 `15–20 dB`；
- **变体轮换防疲劳**：高频机械单键、鼠标点击、轻弹 Pop、短打字连击全部自动 Round-Robin 轮换，绝不机械重复；
- **留白替代重音效**：在最核心论点句前插入 **2–3 处 `0.45–0.65s` BGM 短留白（`audio.muteRanges`）**，制造干净的高级感；
- **硬规则**：纯 A-roll 口播跳切永远 **0 音效**；短镜头不配长拖尾音效；渲染前确认平稳在 `-16 LUFS`（横屏）/ `-14 LUFS`（竖屏）、True Peak `≤ -1.4 dBTP`。

| # | 音效 ID | 中文名 | 许可 | `cues` 触发键 | 适用画面/语境 |
|---|---|---|---|---|---|
| 01–04 | `tactile/key-thock-01..04` | 温润机械单键 1–4（轮换） | CC0-1.0 | `keyAt` / `stepAt` / 编号 1-2-3 自动 | 流程步进、要点递进、编号步骤 |
| 05 | `tactile/key-space-settle` | 机械空格键落定 | CC0-1.0 | `enterAt` / `settleAt` / 章节页自动 | “按下回车”、发送 Prompt、重要论点落定 |
| 06 | `tactile/key-topre-soft` | 静电容轻润落键 | MIT | `softKeyAt` | 柔和概念切换、温和收束 |
| 07 | `tactile/typing-burst-short` | 麻将音短连击（Rainy75, 0.38s） | CC0-1.0 | `typeAt` / `typingAt`（轮换） | Prompt 输入、工具调用、日志启动 |
| 08 | `tactile/typing-burst-creamy` | 奶油轴短连击（0.54s） | CC0-1.0 | `typeAt` / `typingAt`（轮换） | 多行文本/代码输入、任务重试 |
| 09–10 | `tactile/click-mouse-01..02` | 真实鼠标单击 1–2（轮换） | Mixkit Free | `clickAt`（轮换） | 录屏开启开关、点开诊断面板、展开日志行 |
| 11 | `tactile/click-ui-minimal` | 极简微交互轻点 | Mixkit Free | `spotlightAt` / `highlightAt` / `clickAt` | 红框聚光、列高亮、Apple 感微交互 |
| 12–13 | `tactile/pop-dry-soft` / `pop-explainer-crisp` | 干爽轻 Pop 1–2（轮换） | Mixkit Free | `popAt` / `cardAt` | 贴纸、概念徽章、工具返回结果弹出 |
| 14 | `tactile/whoosh-air-micro` | 轻空气微风转场（0.24s） | Mixkit Free | `whooshAt` | 短促视角切换、数据回传（绝不拖尾串镜） |
| 15 | `tactile/paper-slide-warm` | 暖手账轻翻纸（0.44s） | Mixkit Free | `paperAt` | 白板大卡片展开、手账总结页切入 |
| 16 | `tactile/shutter-focus` | 相机微快门定格（0.32s） | Mixkit Free | `shutterAt` / `focusAt` | 局部放大定格、代码/JSON 关键截图聚焦 |

## 四、Living Sketchnote 知识动画穿插规范

当横屏录屏讲解需要穿插大段机制原理动画（而非静态 PPT 贴图）时，必须遵循 [`references/sketchnote-motion-rules.md`](./sketchnote-motion-rules.md) 中的四大硬铁律：

- **讲解死锁**：口播讲解期间摄影机绝对静止（`vx = vy = vz = 0`），禁止边讲边平移或边讲边拉远；
- **气口甩镜**：镜移只发生在两段知识点之间的自然停顿气口（`0.50–0.65s`）；
- **分区严格隔离**：讲解单镜中仅当前分区可见（`0%` 无关白板侵入），仅在全景海报拉远镜头（`POSTER`）中统一盛开且避让右上角 Live PiP；
- **渲染前全量机检 + 同规格拼接**：先通过 `scripts/sketchnote-audit.mjs` 全时间轴 0 违规检查，再与录屏段统一按 `yuv420p / BT.709 / tv range / 30fps` 整数帧边界无损拼接。
