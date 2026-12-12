# Semantic Editing-Asset Taxonomy & NLE Handoff

Organize reusable media by **timeline role**, not by where a file was downloaded or which agent created it. Keep production editing assets, cover/thumbnail materials, and reference/benchmark teardowns strictly separated so agents never drop unlicensed music or reference artwork into a publishable cut.

## 1. Six Canonical Editing-Asset Bins

Map your local folders, Eagle library, or NLE media pool (such as ChatCut Desktop) to the same six timeline-oriented bins. Configure optional local roots in `.fango-cut.json` under `assets`:

| Config key (`assets.*`) | Suggested bin name | What belongs here | What does NOT belong here |
|---|---|---|---|
| `intros` / `outros` | 片头片尾 (Intros & Outros) | Reusable cold-open bumpers, channel intros, end-cards, CTA stingers | Episode-specific raw A-roll |
| `broll` | B-roll 与空镜 (B-roll & Backgrounds) | Reusable ambient shots, process loops, paper/studio textures, clean motion beds | Reference videos saved only for pacing study |
| `overlays` | 包装与贴纸 (Overlays & Stickers) | Transparent PNG/SVG callouts, IP character poses, concept icons, tape/brush accents — merge IP poses and concept stickers in one bin and separate by tags instead of splitting folders | Live-action presenter portrait cutouts meant only for thumbnails |
| `transitions` | 动效与转场 (Motion & Transitions) | Transparent ProRes 4444 / WebM motion overlays, wipes, animated diagrams, light leaks | Unrendered project source zips |
| `bgm` | 配乐 BGM (Production Music) | Royalty-free / cleared background music tracks with verified license metadata | Commercial songs saved only as sonic inspiration |
| `sfx` | 音效 SFX (Production Sound Effects) | Royalty-free foley, tactile UI clicks, subtle air whooshes | Loud variety-show clips unless explicitly requested |

### `mascot` vs. `overlays`

In `framed-ip`, the small character riding the bottom progress bar is configured via `mascot` (CLI `--mascot <path|false>`, legacy alias `sticker` / `--sticker`). Keep `mascot` distinct from scene-level `overlays` (stickers and callout graphics placed inside talking-head or screencast scenes) so agents never confuse progress-bar chrome with inline visual callouts.

### Reuse an Eagle asset in ChatCut

When the editor uses Eagle as the master library, archive reusable originals there. Each ChatCut project keeps a working copy of the assets it uses.

1. Check the current project's media pool for the requested asset and version. Reuse a match. If two files share a name, check their source or contents before choosing.
2. If the project needs a copy, find the original in the corresponding Eagle category and import that file into the matching project bin. For example, bring the selected outro into **片头片尾**.
3. For a cut using existing media, if the requested original is missing, ask which file to use. Keep any media generation or library-wide sync as a separate request.

## 2. Keep Non-Timeline Buckets Separate

- **Covers & Thumbnails (封面与图文素材)**: Live-action portrait cutouts (`transparent PNG` / high-res stills), finished covers, and static illustrations belong in a dedicated cover/editorial bucket. Creators who record live talking-head footage rarely place static portrait cutouts on the video timeline.
- **Reference & Benchmark Teardowns (对标拆解库)**: Store study videos (`.mp4` / links), websites & UI captures (`.url` / screenshots), layout references, and sonic references separately from production bins. Tag each item by craft dimension (e.g., hook, pacing, caption motion, screencast focus, color) and write a one-line note stating *what* to learn. Agents may inspect this bucket for inspiration or recreation, never drop its raw files directly into a master render.
- **Archive / Misc (其他)**: Keep legacy unsorted imports in a single flat archive folder instead of nesting vague inspiration folders.

## 3. Hybrid Workflow with Visual Timeline NLEs (e.g., ChatCut)

`fango-cut` does not lock you out of interactive timeline editing. Use each layer where it is strongest:

1. **Programmatic preprocessing in `fango-cut`**: Word-level ASR, acoustic mouth-noise cleanup (`clean-mouth-noise.py`), 16:9 screencast semantic spotlighting (`screencast-focus.py`), deterministic Canvas/Sketchnote animation (`sketchnote-engine.js`), and batch checks (`compose.mjs --check`).
2. **Visual fine-tuning & brand persistence in an NLE**: Export clean masters with `--dry-audio` or transparent overlays with `--alpha broll.mov` (ProRes 4444) into ChatCut Desktop or another NLE for interactive timeline trimming, brand design styles, captions, and final export.
3. **Upstream feedback loop**: Keep private personal media (portraits, cloned voices, paid sound libraries) in your local library / NLE assets, and flow validated general rules, palettes, subtitle presets, or motion improvements back into `fango-cut`.
