# Pipeline detail

Read this while building a video from the [starter template](../assets/template/README.md).
The steps match the core skill.

```mermaid
flowchart LR
  A[Scene list] --> B[Capture: numbered frames + meta.js]
  B --> C[Scenes: index.html]
  C --> D["Timeline: seek(t)"]
  D --> E[Render: 30 fps frames, ffmpeg]
  N[Narration: clips per sentence] -.-> D
  F[Music: WAV timed to cuts] --> G[Mux]
  N -.-> F
  N -.-> G
  E --> G --> H[MP4, poster, contact sheet, captions]
```

## 1. Story

Write the scene list first: scene id, job, duration, and the on-screen text. Use the
structure and lengths in [brand feel](brand-feel.md#pacing-and-structure). Keep a table of
every number on screen with its source (a file and line, a log entry with its timestamp,
a query and when it ran). Quoted chat or log text must be word for word from its source.
When a script builds that text, make it throw if a line is not found verbatim. Mark trims
on screen ("trimmed", "3 rows trimmed").

## 2. Capture

`capture-lib.mjs` opens headless Chromium at 1440x900 with a device scale factor of 2. It
draws an SVG cursor and a click ripple, because headless browsers draw no pointer. Mouse
moves follow an eased path, and screenshots loop as JPEG at quality 90, each with its
timestamp in `meta.js`. Call `mark('name')` at key moments; the edit keys cuts to these
names, so a new take stays in sync.

Make each `record-*.mjs` safe before it runs against a real app:

- Let only `GET`, `HEAD` and `OPTIONS` through. Abort every other request and log it.
  Request routing does not cover WebSockets; if the app writes over one, block it too or
  film against sample data.
- Answer event, analytics and telemetry posts locally with `204`, so the take adds no
  views or usage.
- Open confirmation dialogs, then cancel them. Never confirm a write.
- Blur people's names, emails and customer data with an init script before they render.
- Sign in beforehand and pass a saved storage state. Read keys from the environment or
  the OS secret store and never print them. Ask the user for access; never guess.

Prefer a test or staging environment with sample data. Report the blocked-request log
with the capture.

## 3. Scenes

`index.html` holds one absolutely positioned `<section class="scene" id="s-...">` per
scene on a 1920x1080 stage. Footage scenes hold an `<img class="shot">` inside a
`.card`, and its `src` swaps to the frame for the current time.

## 4. Timeline

`timeline.js` turns time into state:

- `SCENES` lists durations, and start times are computed from them, so changing one
  scene shifts everything after it. A footage scene takes its duration from its clip.
  With narration, `fit` stretches a scene to its speech, rounded up to whole bars of
  `BAR`, which `render.mjs` passes to `music.mjs` in `out/scenes.json`.
- `window.DURATION`, `window.SCENES` and `window.ready` are read by the renderer.
- `window.seek(t)` sets the opacity, transform and text of every element in the active
  scene from its local time. Never use CSS transitions, animations or timers: the
  renderer does not wait for them.
- `appear` fades and rises, `draw` grows a rule, `clip` plays capture segments at chosen
  speeds (1x for a click, 4x for a page load) and holds the last frame, and `frameCard`
  with `camera` zooms into regions of the capture.

## 5. Stills while editing

`node render.mjs --stills 2,8` writes single frames to `out/stills/`. Check layout, copy
and timing on stills; render the full video only when they look right.

## 6. Render

`render.mjs` loads the page at 1920x1080, waits for `window.ready` and the fonts, then
seeks and screenshots every frame at 30 fps. ffmpeg encodes with `libx264`, CRF 16,
`yuv420p` and `+faststart`, so the file plays everywhere and streams. It also writes a
poster frame from the demo scene and prints each scene's start and end.

## 7. Music

`music.mjs` writes a WAV with plain Node math: no samples and no packages, so there is
nothing to license.

- `render.mjs` writes the scene starts to `out/scenes.json`, and `music.mjs` reads its
  cuts from there, so a timing change needs no hand edit. The `T` map at the top is the
  fallback before the first render.
- Pick `BAR` so bar lines land on the cuts, in `timeline.js`. For cuts at 4, 10 and 14 s a 2 s bar
  (120 BPM) works. For an uneven cut such as 38.9 s, use `BAR = 38.9 / 16`.
- One chord loop, ending on a held chord under the end card.
- Layers enter by section: pad alone under the title, then bass and arpeggio, then kick
  and hats, the full groove under the main demo, lighter after it.
- Accents on cuts: a riser before the main demo, a hit on its first frame, a soft swell
  under the stat.
- With narration, the bed dips to a quarter of its level from 0.15 s before each spoken
  sentence until 0.4 s after it, using the clip times in `out/narration.json`.
- Mix: duck the pad and bass under each kick, add a Freeverb-style reverb, soft-clip with
  `tanh`, normalize the peak to about -1 dBFS.

Pass the rendered video's duration, so the track ends with the video.

## 8. Narration

Opt-in: `narrate.mjs` does nothing until a `narration.json` sits beside `index.html`. Start
from `narration.example.json`: a `voice` and one text per scene id. An unknown scene id
throws. Write the script for the ear, in short sentences, and edit it with `stop-slop`.
Every spoken number has a source in the table, and a spoken quote is word for word.

- **Backend.** By default, `kokoro-js` runs Kokoro-82M (Apache-2.0) locally on the CPU:
  `npm i kokoro-js` in the project, or point `NODE_PATH` at a folder that has it. The
  first run downloads the model, about 90 MB. Set `TTS_URL` to use any OpenAI-compatible
  `/v1/audio/speech` endpoint instead, such as Kokoro-FastAPI. `TTS_MODEL` names its model
  (default `kokoro`) and `TTS_KEY`, read only from the environment, is sent when the
  server needs one. With neither backend, the script names both and exits with code 2.
- **Clips.** One clip per sentence (split with `Intl.Segmenter`; a sentence over 400 characters
  throws, because Kokoro drops words past its token limit), cached in `narration-cache/` under a hash of model,
  voice and text. A rebuild synthesizes only changed sentences. Keep the cache out of
  shared repositories if the script is private.
- **Timing.** `out/narration.js` gives each scene its minimum length: 0.4 s lead, the
  sentences with 0.25 s gaps, 0.8 s tail. `timeline.js` rounds that up to whole bars,
  so the cuts stay on bar lines, and every later scene shifts.
- **Placing.** After render, `node narrate.mjs --place` lays each clip at its scene's
  rendered start from `out/scenes.json`, writes `out/narration.wav` with its peak at
  about -1 dBFS, and writes `out/captions.srt` with one cue per sentence at its measured
  time. Ship the captions as a sidecar file or burn them in.
- Report the voice and model that `narrate.mjs` prints with the video.

## 9. Mux

Copy the video stream and encode the music as AAC at 192 kbit/s with `-shortest` and
`+faststart`. With narration, the already ducked music plays at half level and `amix`
lays the voice on top. `build.sh` runs narration, render, placing, music, mux and the
contact sheet in order.

## 10. Review

- Open `out/contact-sheet.png` (a frame every 5 s) to check pacing and find blank or
  broken frames in one view. A blank frame on a scene's first instant is its fade-in.
- Watch the full video once with sound. With narration, check that every word is
  clear over the music and that each caption matches what is said.
- Check every number and quote on screen against its source table.
- Check the title card, the poster and the end card; people see these most.
- `ffprobe` must show `h264` and `aac` at 1920x1080 and the expected duration.

## Problems that come up

| Problem | Fix |
| --- | --- |
| A frame renders before the fonts load | Wait for `window.ready` and `document.fonts.ready` |
| Transitions show up half finished | Set every style from `seek(t)`; remove CSS transitions |
| The footage flickers | Skip setting `src` when the frame is unchanged, and await `img.decode()` |
| A new capture breaks the edit | Key clip cuts to named marks, not seconds |
| The music ends early or late | Pass the rendered duration to `music.mjs` and mux with `-shortest` |
| No pointer in headless capture | Draw the cursor with an init script |
| Music accents miss the cuts | Rerun `render.mjs` so `out/scenes.json` is current, and set `BAR` in `timeline.js` |
| A narrated scene feels rushed | Shorten the script; the scene stretches to its speech, never the reverse |
| The voice sounds stale after a script edit | It cannot: the cache key includes the text. Delete `narration-cache/` after changing the backend's own settings |
| The music drowns the voice | Deepen the speech dip in `music.mjs` or lower the bed in `build.sh`, then listen again |
