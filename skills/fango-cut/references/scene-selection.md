# Choosing animation for a passage

Start with the corrected words and the footage. What does the viewer need to see to follow this sentence? A change of subject may need only a cut to the speaker. One subject can need several views: the steps in a repair, the inside of the part, then the measured result.

| What the speaker is explaining | What to show | Scene or tool |
|---|---|---|
| An opinion, story or conclusion | Stay with the speaker. Add a short label only if a name needs spelling. | `speaker`, optionally `cornerNote` |
| Where to click, what changed on screen | Use the real recording. Lead the eye to the actual control, then hold on the result. Use stills for a before/after comparison when the change matters more than the gesture. | `screenFocus`, `splitStage`, `splitWipe` |
| What happens next | Build a sequence in reading order. Reveal one illustrated step on each spoken action and keep preceding steps in view. | `visualFlow` |
| Why something happens | Draw the missing link between cause and effect. Hold the camera while drawing, move between explanations and keep the finished relationship visible. | [Sketchnote engine and framing guide](sketchnote-motion-rules.md) |
| How much two or more measurements differ | Draw bars against a shared zero baseline. Use measurements with the same unit and scope; if the source contains no values, show the observed difference in words or footage. | `metricCompare` |
| What a whole contains | Keep the name of the whole fixed; reveal and connect its parts as they are named. Use the actual photo or a cutaway when physical position matters. | `partsDiagram` |

Keep subtitle placement, names and color meanings consistent across cuts. A screen capture can give way to ink on paper or a data graphic when that helps the next explanation. Stay with one view while it still answers the same question. After the cut, check that the detail is visible when named and that the viewer can read the result before it disappears.

## Writing the project

Set each built-in template on its own scene in `episode.json`. The planning agent makes the choice during storyboarding. Replace the scaffold's duration-based placeholders with the scenes the passage calls for. The workbench plays the saved timeline. Custom sketchnote passages use the linked Canvas authoring and rendering workflow.

For example, after a process diagram for picking and packing, compare measured packing times, then identify the contents of the parcel. These illustrative numbers belong to this example. Replace them with source values for a real edit. Both diagrams accept two to four short labels. Give each item a distinct, increasing cue time in seconds on the edited episode timeline, at or after the scene start. Leave at least one frame after the last cue for its reveal. Comparisons accept non-negative numbers in a single unit. For a larger set, group it by meaning or use a chart that shows the full series.

```json
[
  {
    "id": "times", "from": 6, "to": 11, "mode": "broll-full",
    "template": "metricCompare", "title": "Packing time", "unit": "min",
    "items": [
      { "label": "Single item", "value": 4, "at": 6.3 },
      { "label": "Gift set", "value": 7, "at": 8.1 }
    ]
  },
  {
    "id": "contents", "from": 11, "to": 16, "mode": "broll-full",
    "template": "partsDiagram", "title": "Gift set",
    "items": [
      { "label": "Cup", "at": 11.3 },
      { "label": "Lid", "at": 12.7 },
      { "label": "Sleeve", "at": 14.2 }
    ]
  }
]
```

For visual references, Lemomo's Lemo-Opuscar gallery includes examples of [sequential assembly](https://github.com/lemomo-ai/lemo-opuscar/tree/main/styles/assembly-line-diagram), [ink sketches](https://github.com/lemomo-ai/lemo-opuscar/tree/main/styles/sketchnote), [data graphics](https://github.com/lemomo-ai/lemo-opuscar/tree/main/styles/dataviz) and [teardowns](https://github.com/lemomo-ai/lemo-opuscar/tree/main/styles/teardown).

## Focus-box discipline and dynamic camera showcases

- **Do not draw redundant spotlight boxes**: `spotlight` on `screenFocus` is optional. When `focus.crop` already frames the entire table, document, README, or grid the speaker is discussing, show it cleanly with **no** spotlight rectangle. Only draw a `spotlight` when guiding the eye to a specific sub-region occupying **< 40%** of the cropped frame (e.g., a single toolbar button + tooltip, or a narrow right-hand description column next to a large image).
- **Detect enlarged webcam / physical prop showcases**: Never assume a single fixed corner-PiP crop holds for the entire recording. Before finalizing `cameraPip.source`, scan the raw recording for moments where the speaker enlarges their OBS camera window or holds a physical device/object up to the lens. Promote those exact frame spans to a **center-stage hero camera shot** (cropping the enlarged webcam bounds cleanly and hiding the small corner PiP so there is zero double-face or cropped shoulder).
- **Verify headline spoken numbers in rendered stills**: Whenever the hook or a key takeaway cites a concrete number (e.g., `30 条`, `100 个`), inspect the rendered still at that exact spoken timestamp to verify the counter/badge actually appeared on screen.
- **Pixel-exact spotlight measurement (never eyeball from contact sheets)**: Before rendering ANY `spotlight`, run `python3 scripts/measure-spotlight.py <video> <t> --box x,y,w,h --crop cx,cy,cw,ch --out verify.png` on the full-resolution frame and inspect the 1:1 zoomed PNG to verify `top/bottom/left/right` border collisions are clean (zero sliced letters, avatars, or panel edges).
- **Editorial focus aesthetic & true 1:1 brightness**: Never apply `scale=in_range=full:out_range=tv` onto an `rgba` stream before `format=yuv420p` (causes double limited-range compression and grays out white screens from 255 down to ~217). Always keep `rgba` untouched through compositing and convert once at output with `scale=out_color_matrix=bt709:out_range=tv,format=yuv420p`. On non-spotlighted `screenFocus` clips, preserve 100% original screen brightness with zero dimming. On spotlighted clips, prefer subtle adaptive corner brackets (`#22529A` on light UI, `#F5B82E` on dark UI) + hairline trace + a single gentle entrance glint over thick solid QA rectangles, keeping the focused target at 100% original brightness.
- **Opening spoiler discipline (comparison / PK / reveal videos)**: Never show the final side-by-side comparison card or PK result during the opening hook (0–5s). Open directly on the real triggering subject (e.g., the inspiring post, tweet, or live app being discussed) and reserve the dual-card comparison verdict for the payoff climax at the end.

## Long course focus

Use these rules for long lessons. When a presenter is recorded, they take precedence over the general webcam showcase and classic comparison defaults.

1. Separate the recorded inset from the lesson. Keep one synchronized presenter above both zoom and dimming, at a stable size, position and brightness, including during full-screen comparisons. Keep `keepPip` enabled when using the inset compositor. Follow any changes in the recorded camera bounds. Use a clean crop or the same unobstructed source diagram to prevent a duplicate face. Preserve live actions.
2. Start wide to establish the layout. Test the smallest detail the viewer needs at delivery size. Choose a view for each passage on the edited speech clock.

   | Viewer task | Framing |
   | --- | --- |
   | Compare paths, follow arrows, see a whole table | Keep the full relationship visible. Restore this view when the comparison resumes. |
   | Locate a readable item among peers | Keep the scale. A soft 12–15% shade outside the measured target is enough. Leave the target at source brightness. |
   | Read a command, argument, code branch or result, or follow a small control | **Magnify the live recording.** Dimming alone leaves the text the same size. Keep a nearby anchor such as the function name, input label or column header. |

3. For each close view, record the spoken cue, source region, action, resulting state and return point. Measure the usable lesson area after reserving space for the presenter, captions and chapter rail. Fit the smallest rectangle containing the action and its context into that area, preserving aspect ratio. Compare a letter or button with its size in the overview. If it is still too small, split the input and result into two readable views. Skip the spotlight when framing already directs the eye.
4. On a stable page, ease in once over about 0.4–0.5 seconds so the view settles by the action. Hold through the click, execution or selection and leave time to read the result. Preserve meaningful motion when cutting silent waits. Share one view across nearby steps and ignore idle cursor movement. Cut directly on window changes. Remeasure after scrolling, reflow or an expanding panel.
5. Check the overview, moving frame, settled action, result and return after every timing change. Inspect the actual composite for clipped arguments, arrows, returned values, duplicate content during a move, desktop edges and missing caption backing on bright screens. Recheck the same frames after corrections. Verify presenter sync and progress against final speech.

Example: establish the editor, enlarge a function and its arguments, then cut to the terminal when the window changes. Hold the command through execution, reframe the output if it scrolls, and return wide when comparing runs. A passing review can read the input and identify its corresponding output without pausing.

## Course captions

Keep spoken captions when reducing annotations, cutaways or chapter graphics. Follow the approved subtitle treatment. For a 16:9 course without a prior style, use the existing `s3-contrast` preset or a matching single line of white sans-serif text on a fitted charcoal background. Reserve space below the lesson, clear of the presenter, diagrams and controls. In a timeline editor, set shared appearance and placement on the caption track.

- Use the final dialogue once. Exclude duplicate webcam audio and silent screen overlays. Align the transcript to the retained ranges and playback rates. Check technical names against the slide and speech. Keep a name or unit together when splitting phrases.
- After a trim or rate change, verify that visible cues cover the retained speech in every chapter. Check the first and last words, both sides of chapter cuts, the widest mixed-language lines and bright screens during zooms. Look for duplicate lines, truncated words, missing backing and overlap with slide text. Inspect the actual composite before delivery.

## Classic inset for 16:9 commentary

For a landscape recording with a small webcam already in the picture, keep the original aspect ratio and use the measured camera crop. A half-screen enlargement makes compression and tight headroom more visible. Dedicated camera footage and deliberate enlarged demonstrations can still use the larger speaker layout.

Example for a 1920×1080 source with a 448×252 camera at (1440, 80). Replace the example source rectangle with the actual camera bounds in input pixels.

```json
{
  "orientation": "landscape",
  "cameraPip": { "preset": "classic-inset", "source": [1440, 80, 448, 252] }
}
```

- **Explanation** — keep the camera visible. The preset reserves the upper right below the chapter rail, about 22% of the output width. Place the main question and one supporting note on the left. Keep any existing progress avatar and subtitle band clear. A custom `cameraPip.dest` takes precedence.
- **Full-screen board or comparison** — set `"keepPip": false` on that scene. This hides the overlay only. Use a clean slide or crop the original camera out of the underlying recording too. Resume the inset on the next explanation. Keep live actions in motion.
- **Review** — preview a short passage including a cut to the full-screen view and back. Check both sides of the cut for a second face, clipped hair, visible desktop edges and covered labels. When editing an existing timeline, retain its source trims, playback rates, dialogue, captions and music. Apply the approved placement to the remaining explanation shots only.

## Format-specific restraint (long course vs. clip vs. talking-head)

Do not copy loud talking-head framing onto long-form technical lessons, and do not stack knowledge cards on top of footage that already explains itself:

| Delivery format | Default visual posture | When to bring in graphics / whiteboard |
|---|---|---|
| **16:9 Long-Form Course** | Keep the screen, dry voice, [spoken captions](#course-captions), a thin progress rail and a short chapter title. Follow [long course focus](#long-course-focus) for the presenter and diagram. | Prefer the original diagram. Use a brief frameless illustration only for a missing explanation and retain the presenter. |
| **9:16 Course Clip** | Seat 16:9 screen footage cleanly inside a centered cutout window on warm cream dot-grid paper (`#F8F4E8`, no black bars, no rounded UI callout boxes). Leave the lower margin blank whenever the screen speaks for itself; respect right-edge icons and the bottom `390px` feed safe zone. | Use brief frameless `Hannotate SC` / clean sans notes or a clean 3-point summary at the end, avoiding fake runtimes or hype claims. |
| **3:4 / 9:16 Talking-Head** | Keep the speaker as the visual anchor inside `framed-ip` or clean full-frame cuts. | Place transparent whiteboard ink directly on open wall/frame space (`old habit struck → arrow → circled answer`) rather than floating opaque cards over the speaker. |

### Lightweight whiteboard patterns vs. full Living Sketchnote

- **Single-beat explanations (3–6s)**: Use lightweight, frameless hand-drawn patterns on `#F8F4E8` warm cream dot-grid paper (`>= 45%` whitespace, `Hannotate SC` + clean sans, fine `#1B212A` ink, no card boxes, no filler doodles)—transparent `strike → arrow → circle` ink over talking-head footage, a 2-word contrast or 3-step pen-arrow flow, a felt-tip marker bar chart for verified numbers, or a 3–4 branch gapped-line concept map.
- **Multi-beat concept walkthroughs (30–180s)**: Escalate to the deterministic Canvas `Living Sketchnote` engine (`sketchnote-motion-rules.md`) with locked-camera holds, breath-gap whip pans, strict zone isolation, and automated `sketchnote-audit.mjs` checks.
