# Visual Grammar & Restraint Contract

Engineering rules for talking-head and screencast video composition in `fango-cut`: safe zones, contrast thresholds, pacing, audio loudness, and studio framing.

## 1. Visual Restraint & Accessibility

1. **Scene length**: Leave the result visible long enough to read at playback speed. Return to the speaker or the actual screen once the explanation is complete. See [scene selection](scene-selection.md).
2. **Typography & contrast**: Use `font-variant-numeric: tabular-nums` for counters, metrics, and timers, and `font-synthesis: none` on CJK headings. Enforce WCAG AA contrast (`>= 4.5:1` for body text, `>= 3.0:1` for large text), verified automatically by `--check`.
3. **Safe zones**: Keep titles and overlays clear of platform UI chrome (top status bar, right-edge action icons on 9:16 feeds, and bottom caption area).
4. **On-demand knowledge cards & frameless whiteboard craft**: Keep clear screencasts and self-explanatory camera footage **card-free** by default. Only introduce a knowledge graphic or B-roll when the frame cannot carry the explanation on its own (pure talking-head without visual proof, hidden logic behind a UI click, or measured comparison figures). Avoid sterile box-inside-box SaaS/Notion card templates (rounded white panels, 1px gray borders, pill badges, green-checkbox lists, dark CTA buttons, or bouncy springs). Prefer frameless sketchnote whiteboard grammar matching `sketchnote-engine.js`: warm cream dot-grid notebook paper (`#F8F4E8` with low-contrast warm-gray dots and `>= 45%` open whitespace), fine charcoal ink (`#1B212A`), semantic two-ink coding (cobalt `#22529A` for what to do / baseline, persimmon coral `#C93E1C` for what to stop / struck through, plus at most one restrained warm highlighter stroke `#F4B62A`), left-to-right writing reveal, and crisp hard cuts on picture cuts. Keep whiteboard typography consistent across both short overlays and full sketchnotes: `Hannotate SC` (bold/regular on macOS, SIL OFL rounded fallback cross-platform) for hand-lettered headings and key words, `PingFang SC` / clean sans for readable supporting notes, and `Maple Mono NF CN` (`tabular-nums`) for numbers—avoid coarse jagged brush-marker fonts or thin spiky cursive scripts.
5. **Zero-AI-slop copywriting (intros, outros, chapter slates & cards)**: Keep every on-screen word restrained, concrete, and accurate—written the way a real teacher speaks.
   - Cut hollow buzzword soup and marketing clichés (e.g., "赋能 / 沉淀 / 闭环 / 工业化流水线 / 工程组件 / 爆款 / 留存翻倍" or decorative meaningless English eyebrow labels).
   - Never invent unverified metrics, episode runtimes, or speedup multipliers in template defaults or finished cuts; use explicitly labeled neutral placeholders or source-verified figures only.
   - Prefer omission over filler: leave subtitles, eyebrows, roadmaps, and margin notes blank whenever the primary title or live footage already communicates the point.

## 2. Portrait Chassis: `framed-ip`

1. **Cold hook**: Open directly on the speaker's first sentence. Omit title plates and summary cards unless explicitly configured via `scenes[0].opening`.
2. **Rounded viewport, full-screen safe area & progress chrome**: On `1080×1920`, reserve balanced outer margins (`left/right: 84px`, `top: 136px`, `bottom: 392px`) and cut an `evenodd` rounded inner window (`x=84, y=136, w=912, h=1188, r=36`, ~3:4). Place the crayon progress track (`100px` horizontal inset, clearing `19.5:9`'s ~`97px` per-side cover crop), optional customizable mascot (`episode.sticker`, set to `false` to hide), and single-line cover title (`episode.coverTitle || episode.title`, `156px` horizontal inset, clearing even `20:9`'s `108px` crop) in the footer band (`y=1332–1528px`), leaving `y=1528–1920px` (`392px`) clear for short-video captions and bottom bars. Anchor `cornerNote` at `left: 142px, top: 164px` (clear of status bar, top-left back button, `20:9` side crop, and eye line) and `h1-hannotate-soft` subtitles at `yRatio=0.585` (`0.588` on `splitStage`/`framePullback`/`cornerChars`).
3. **Fonts & subtitle avoidance**: Prefer local `Hannotate SC` on macOS (extracted at runtime into `~/.cache/fango-fonts/hannotate/`, never committed to Git) and fall back to SIL OFL rounded fonts on Linux/CI. Automatically hide regular bottom subtitles during full-screen kinetic text scenes, and anchor subtitles to the lower viewport during `splitStage`.
4. **Auto-reframing & selective beauty finishing**: On macOS, Apple Vision (`VNDetectFaceRectanglesRequest`) estimates the speaker's crown from the detected face box, keeps target headroom (default `6.8%`) while cropping ceiling fixtures, and guards chin framing in `splitStage` lower windows (centering vertically on the face if face height exceeds the lower crop height). `framed-ip` defaults to subtle beauty (`beauty: "natural"`, anchoring black levels `0/0`, `0.11/0.102`) for raw unretouched camera footage; when the source footage already has sufficient in-camera or app beauty smoothing, set `beauty: "off"` (or `--no-beauty`) to skip redundant smoothing and preserve facial detail. Optional `backgroundBokeh` softens room clutter behind the speaker.

## 3. Color continuity

Keep recurring subjects recognizable across scene changes. Reuse their accent colors, the caption type and its position. The surface can change with the material: a screen capture keeps the application's colors and a sketched figure can use paper and ink.

## 4. Opening Rules & Optional Key-Point Card

When an episode explicitly configures `scenes[0].opening`:

- `titlePlate`: optional top-left episode tag and full title.
- `keyPoints`: optional 1–3 concise viewer takeaways (verb-first, ~10 CJK chars each), timed via `card.from` / `card.to` to the sentence right after the opening hook.
- Run `--opening-frames` (captures 1s, 3s, and card midpoint) and `--opening-review` before final render, then record `openingApproval` in `episode.json`.

## 5. Audio Restraint & Loudness

1. **Dry opening hook**: Hold back background music for the first `1.8–2.5s` until the first hook sentence ends (`bgmEnterAt` is computed automatically by `init-talking-head.mjs`).
2. **Vocal pocket & sidechain ducking**: Attenuate competing midrange frequencies (`220Hz / 2.4kHz / 4.5kHz`), roll off harsh highs above `9.8kHz`, keep the bed roughly `21dB` under speech, and apply gentle sidechain ducking (`attack 22ms / release 400ms`).
3. **Silence before emphasis**: Before a `frostedBeat` key statement, pull music out briefly (`0.85s`) rather than blasting loud alert chimes.
4. **Zero SFX on plain jump cuts**: Reserve subtle organic foley for genuine layout transitions (`circleAvatar`, `tiltAside`, `splitStage`, `splitWipe`). `framed-editorial` caps automatic SFX at `<= 5/min` with `>= 0.85s` minimum spacing.
5. **Commercial-safe audio & loudness normalization**: `audio-mix.mjs` allows only verified commercial-safe licenses (`CC0-1.0`, `Apache-2.0`, `MIT`, and documented royalty-free packs) and rejects `CC-BY-NC` or non-commercial tracks. Final output runs two-pass EBU R128 normalization (`-14 LUFS` portrait, `-16 LUFS` landscape, true peak `<= -1.0 dBTP`).
6. **Course & dense-explainer BGM restraint**: Avoid busy drum-and-bass groove beds (funk, heavy lo-fi percussion) under dense explanations or long-form 16:9 courses—they compete with vocal clarity and cause listener fatigue. Default 16:9 long courses to **clean dry voice (zero BGM)** during technical walkthroughs, reserving minimal drumless felt piano or quiet ambient beds for intros, chapter transitions, and outros (or `-24 to -28 dB` under voice only when a continuous bed is explicitly wanted).

## 6. Animation & Shooting Guidelines

- When filming at a desk: keep `1.0–1.6m` separation from the background wall, angle any monitor `30°–45°` off-center with dark UI at 25%–35% brightness, and pair a soft key light with a warm `2700K–3000K` practical accent lamp.
