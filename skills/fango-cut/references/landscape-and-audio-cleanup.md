# 横屏录屏静镜头聚焦与口播去咂巴嘴清理规范

本规范面向 `16:9`（`1920x1080`）带角落人像小窗的实操录屏、白板讲解以及带近距麦录音的口播成片，配套脚本为 `scripts/screencast-focus.py` 与 `scripts/clean-mouth-noise.py`。

## 一、横屏录屏静镜头聚焦（`scripts/screencast-focus.py`）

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
