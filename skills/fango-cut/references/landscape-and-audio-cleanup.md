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


## 三、口播节奏精剪与综艺情绪音效库规范（`speech_edit` 与 `variety-emotion`）

### 1. 口播气口与句中卡顿精剪（先剪节奏，再对画面）

当成片存在大量句中卡顿（如连接词后 `0.5–1.0s` 停顿）或偏长的句子气口时，应在去咂巴嘴（`audio-clean`）之后、排分镜与对齐字幕之前，先做一次帧对齐的口播节奏精剪：

- **真声学静默检测**：按 `5ms` RMS 窗扫描实录波形（阈值 `max(noise_floor + 12 dB, -44 dB)`），不盲信 Whisper 词边界，绝不误切轻声辅音或词尾。
- **四档停顿节奏**：
  1. **句中/词中卡顿**：压到 **`0.067s`（2 帧）**，两端各留 `>= 26ms` 静默缓冲；
  2. **常规句间气口**：统一收紧到 **`0.200s`（6 帧）**；
  3. **大章节转折 / 设问留白**：保留 **`0.267–0.333s`（8–10 帧）**；
  4. **录屏动态交互保护**：屏蔽右下角人像小窗后检测像素变化 `> 4%` 的滚动/点击窗口，避免切在连续 UI 滚动中间。
- **零漂移拼接**：在静默内按 `30fps` 帧边界裁切视频，音频在切点静默区做原地 `10ms` `cos² / sin²` 淡出淡入，保证 150+ 刀后音画漂移 `< 10ms`；同步输出 `cut_map.json` 与重映射后的 `transcript_edited.json`，再跑 `subtitles.mjs align`。

### 2. 高信息密度视频 80/20 触觉音效规范（`sfxPack: "tactile-explainer"`，技术/录屏/白板讲解默认推荐）

借鉴 Ali Abdaal、Fireship、何同学、影视飓风等专业高信息密度知识/科技博主的混音铁律，把音效严格分为**双层结构**：

- **第一层（~80%）：触觉/物理底座（`tactile/*`，16 枚真实实录 CC0 / MIT / Mixkit 商用安全素材）**
  - 极短（`85–540ms`）、无旋律、高频干爽，音量压在人声下 `15–20 dB`（`-11.9 ~ -15.9 dBFS`），绝不抢中频人声与认知带宽；
  - 高频点击与按键自动启用 **Round-Robin 变体轮换**（`key-thock-01..04`、`click-mouse-01..02`、`pop-dry-soft / explainer-crisp`、`typing-burst-short / creamy`），防止连续触发产生机械听觉疲劳。
- **第二层（~20%）：综艺情绪彩蛋（`variety/*`，20 枚综艺情绪音）**
  - 在 `tactile-explainer` 中统一柔和衰减 `-2.0 dB`，**7 分钟长视频严格控制在 8–15 次（约 1.5 次/分）**，只打在开场 Hook、辟谣打叉、核心反转、高能揭晓、收束金句；
  - 配合 **2–3 处 `0.45–0.65s` BGM 短留白（`audio.muteRanges`）** 放在最核心论点句，制造高级纪录片感。

| # | 音效 ID | 中文名 | 许可 | `cues` 触发键 | 适用画面/语境 |
|---|---|---|---|---|---|
| 01–04 | `tactile/key-thock-01..04` | 温润机械单键 1–4（轮换） | CC0-1.0 | `keyAt` / `stepAt` / 编号 1-2-3 自动 | 流程步进、要点递进、编号步骤 |
| 05 | `tactile/key-space-settle` | 机械空格键落定 | CC0-1.0 | `enterAt` / `settleAt` / 章节页自动 | “按下回车”、发送 Prompt、分支落定、大标题定格 |
| 06 | `tactile/key-topre-soft` | 静电容轻润落键 | MIT | `softKeyAt` | 柔和概念切换 |
| 07 | `tactile/typing-burst-short` | 麻将音短连击（Rainy75, 0.38s） | CC0-1.0 | `typeAt` / `typingAt`（轮换） | Prompt 输入、工具调用、日志启动 |
| 08 | `tactile/typing-burst-creamy` | 奶油轴短连击（0.54s） | CC0-1.0 | `typeAt` / `typingAt`（轮换） | 多行文本/代码输入、任务重试 |
| 09–10 | `tactile/click-mouse-01..02` | 真实鼠标单击 1–2（轮换） | Mixkit Free | `clickAt`（轮换） | 录屏开启开关、点开诊断面板、展开日志行 |
| 11 | `tactile/click-ui-minimal` | 极简微交互轻点 | Mixkit Free | `spotlightAt` / `highlightAt` / `clickAt` | 红框聚光、列高亮、Apple 感微交互 |
| 12–13 | `tactile/pop-dry-soft` / `pop-explainer-crisp` | 干爽轻 Pop 1–2（轮换） | Mixkit Free | `popAt` / `cardAt` | 贴纸、概念徽章、工具返回结果弹出 |
| 14 | `tactile/whoosh-air-micro` | 轻空气微风转场（0.24s） | Mixkit Free | `whooshAt` | 短促视角切换、数据回传（绝不拖尾串镜） |
| 15 | `tactile/paper-slide-warm` | 暖手账轻翻纸（0.44s） | Mixkit Free | `paperAt` | 白板大卡片展开、手账总结页切入 |
| 16 | `tactile/shutter-focus` | 相机微快门定格（0.32s） | Mixkit Free | `shutterAt` / `focusAt` | 局部放大定格、代码/JSON 关键截图聚焦 |

### 3. 纯口播 20 枚综艺情绪音效库规范（`sfxPack: "variety-emotion"`）

告别平庸机械的泛用素材，统一沉淀并替换为 20 枚按**口播情绪与叙事功能**精准分工的 `variety/*` 音效（全部峰值限幅 `≤ -3.0 dBFS`、实测 `lufs` 与防爆头 `defaultMixGainDb` 校准，且在 PR #8 本地工作台中可直接中文检索与试听）：

| # | 情绪/场景 | 音效 ID | 原名 | `cues` 触发键 | 适用剪辑语境 |
|---|---|---|---|---|---|
| 01 | 钩子 | `variety/hook-sparkle` | 高音闪亮转场 | `hookAt` | 开场黄金 3 秒钩子、亮眼转场 |
| 02 | 重点信息 | `variety/key-drip-eerie` | 诡异的滴水声 | `keyAt` / `spotlightAt` | 重点聚光、核心概念点出（`< 1.8s` 自动去重） |
| 03 | 疑问 | `variety/question-knock` | 综艺清脆敲声 | `questionAt` | 抛出反问、设问、引导思考 |
| 04 | 问题出现 | `variety/problem-dingdong` | 叮咚（紧张） | `problemAt` | 痛点暴露、问题浮现、关键隐患 |
| 05 | 提示 | `variety/tip-system-start` | 综艺开始系统音 | `tipAt` / `clickAt` | 步骤 1-2-3 弹出、操作提示、UI 点击 |
| 06 | 激动时刻 | `variety/excite-heartbeat` | 沉重心跳 | `exciteAt` | 高能时刻、揭晓前蓄力 |
| 07 | 反转 | `variety/twist-spring` | 卡通弹簧拉伸 | `twistAt` / `contrastAt` | 打破误区、观点反转、出乎意料 |
| 08 | 拉起注意力 | `variety/attention-gong` | 综艺开头-咚（空旷） | `attentionAt` / `chapterAt` | 大章节切换、重点提醒拉回注意力 |
| 09 | 正确知识点 | `variety/correct-chime` | 正确 | `correctAt` / `resolveAt` | 正确结论、任务跑通、总结收束 |
| 10 | 错误知识点 | `variety/wrong-dagger` | 匕首 | `wrongAt` / `strikeAt` | 辟谣纠错、错误示范打叉、避坑 |
| 11 | 马赛克 | `variety/censor-beep` | 哔 短消音 | `censorAt` | 打码遮罩、吐槽消音 |
| 12 | 崩溃 | `variety/breakdown-scream` | 土拨鼠尖叫音效 | `breakdownAt` | 灾难现场、崩溃吐槽（慎用、低增益） |
| 13 | 莫名其妙 | `variety/confused-dizzy` | 转晕声 | `confusedAt` | 术语绕晕、黑盒看不懂 |
| 14 | 悬疑氛围 | `variety/suspense-waterdrop` | 一滴水滴声 | `suspenseAt` | 关键留白、拆解底层前的神秘停顿 |
| 15 | 问题铺垫 | `variety/setup-glissando` | 解密类综艺悬疑滑音 | `setupAt` | 准备拆解原理/打开底层日志前的铺垫 |
| 16 | 异样感 | `variety/weird-charming` | 优雅迷人音效 | `weirdAt` | 微妙反差、轻松调侃 |
| 17 | MVP | `variety/mvp-drop` | Se Acabo bgm特效音 | `mvpAt` | 全场高光、关键成果/封神演示 |
| 18 | 无奈 | `variety/helpless-down` | 失落 | `helplessAt` | 能力局限、遗憾做不到（如纯模型不知实时汇率） |
| 19 | 惊讶 | `variety/shock-gasp` | 吃惊 | `shockAt` | 颠覆认知、意外事实（如 1 次对话后台竟跑 4 步） |
| 20 | 鬼点子生成 | `variety/idea-thinking` | 大脑思考音效 | `ideaAt` | 模型推理思考、思路打通、灵光一闪 |

**克制与质感原则**：
- 干货知识视频中，情绪音效是「标点符号」而非「背景噪音」：按真实语义触发，平均控制在 **4–7 次/分钟**；纯 A-roll 跳切永远 **0 音效**；
- 强情绪/高能量音效（`censor-beep`、`breakdown-scream`、`mvp-drop`、`excite-heartbeat`）仅在真正对应的戏剧点出现，且保持低混音增益防止压过人声；
- 渲染前务必跑 `compose.mjs --audio-preview` 检查每条触发事件与实际 `gainDb`，确认全片平稳在 `-16 LUFS`（横屏）/ `-14 LUFS`（竖屏）、True Peak `≤ -1.4 dBTP`。
