# Portrait commentary

Use only for a 1080×1920 framed speaker with the chapter rail above the video.
Keep other orientations, course excerpts and long lectures on their own layouts.

## Speech budget

Use plain UTF-8 text containing the edited speech once, without headings, timestamps, shot notes or repeated caption graphics. Count each Han character and each contiguous ASCII letter/digit token once. Include pauses in the finished running time. For example, a 9-minute edit at 280 units/minute has room for roughly 2520 units. The target is adjustable.

    node scripts/portrait-plan.mjs speech.txt 540 280

Read the measured rate and estimated duration before cutting. Keep each argument intact. Remove redundant takes first. Do not force a speed multiplier to hit a quota. After any timing changes, verify pitch, sync, breathing room, caption cues, illustrations, final duration and chapter starts again.

## Top wave and caption guide

    node scripts/init-talking-head.mjs talk.mp4 --top-wave chapters.json --no-mascot

Replace the last flag with approved mascot and avatar paths when available. Use a square prepared headshot for the progress marker. Never substitute demo artwork in a release. Start from the final chapter boundaries in seconds, including zero. Use one to six short labels. For example:

    [{"at":0,"label":"问题"},{"at":42.5,"label":"例子"},{"at":93,"label":"建议"}]

The scaffold creates one continuous speaker scene. The rail tracks elapsed time, highlights the current chapter and replaces the footer. Add illustrations after confirming the cut. For existing edits, set topWave to the array, select s4-top-wave, review existing audio overrides and run compose --check. Use a separate layout for splitStage. Full-screen inserts can intentionally hide the chrome.

The working guide is approximate. Verify the intended app preview and device crop. Keep essential content within x 108–907 and y 231–1440. Decorative areas may bleed. The speaker opening is (84,364), 912×1188, radius 36. The wave runs from x 158 to 859 at y 321 ±4. Keep the 68 px avatar and its 2 px ring inside the guide. Keep key diagram text within x 120–895 and y 400–1310. Reserve x 120–895 and y 1330–1436 for one backed caption line. Use up to 14 full-width characters as a starting point. Check rendered bounds including padding, long English words and PiP. Split at a semantic boundary if a cue wraps. Check first, last and chapter changes. Do not scale this layout onto a 3:4 output.

## Continuous, quiet music

Select a licensed instrumental with simple acoustic guitar fingerpicking. Avoid singing, humming, electronic textures, dominant percussion and slow pads. Keep the voice clear. The scaffold starts dry until a track has been chosen. Set audio.bgm to its licensed library ID. The profile uses no automatic mood fallback, starts at zero, disables automatic chapter mutes, and targets about 21 dB below narration with gentle ducking. Explicit overrides win. Do not copy the relative target into a raw gain control. Measure the actual mix.

For shorter music, join steady phrases on the beat with a short crossfade. Inspect the intro, all joins, chapter changes, pauses and the tail for audible gaps or surges. Check the combined bed across lanes. A clip rectangle may contain silence. Trim silent heads and tails before joining. Verify again after mixing.

Optional audit input uses measured audible intervals in seconds and rendered key-content boxes in pixels. Add the following as audit.json and pass it as the fourth argument after the target. Any gap or out-of-guide box produces exit code 1. Omit music for intentionally dry edits.

    {"music":[[0,271],[269,540]],"boxes":[{"left":120,"top":1340,"right":895,"bottom":1426}]}
