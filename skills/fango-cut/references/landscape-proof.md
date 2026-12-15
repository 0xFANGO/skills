# Landscape commentary proofs

Review a portrait recording in a 1920×1080 composition before editing. Select a local portrait still with comfortable headroom. Supply your own JPEG or PNG images relative to the JSON file. Install the Playwright Chromium browser before running the command.

    node scripts/landscape-proof.mjs plan.json proofs

Each slide writes one numbered PNG. Use a fresh output folder. Existing files are protected, and a later slide error can leave earlier images in place. The renderer uses system fonts. Check the actual face crop, evidence readability and font fallback at viewing size. Shorten overflowing text or split the thought across slides.

~~~json
{
  "chapters": ["Opening", "Example"],
  "slides": [
    {"layout":"question","chapter":0,"progress":0,"portrait":"speaker.jpg","headline":"Output","question":"What changed?"},
    {"layout":"evidence","chapter":1,"progress":0.55,"portrait":"speaker.jpg","headline":"First run","image":"sample.png","note":"Check the total"},
    {"layout":"comparison","chapter":1,"progress":0.7,"headline":"Two runs","left":"a.png","right":"b.png","leftNote":"Before","rightNote":"After"},
    {"layout":"fork","chapter":1,"progress":0.9,"portrait":"speaker.jpg","headline":"Possible outcomes","input":"Request","first":"Accept","second":"Retry"}
  ]
}
~~~

Use one to six concise chapter names. Chapter indices start at zero. The chapter labels have equal space and progress is an independent fraction from 0 to 1. Set an optional top-level `avatar` to a square local image for the progress marker. Omit it for a simple dot. Each slide accepts an optional one-line `caption`. These stills illustrate the layout only. Keep final captions, chapter transitions and spoken timing in the edit.
