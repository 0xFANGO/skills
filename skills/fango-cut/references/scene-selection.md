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
