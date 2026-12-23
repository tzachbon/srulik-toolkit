---
name: video-creation
description: Make a narrated video from code, such as an explainer, walkthrough, tutorial, report, recap, product demo or launch film. Use when the user wants a video, an animated explanation, or a recording turned into one. Informative videos always get a voice-over. For a single still or diagram, use `show-me`.
---

# Video creation

Make a film, not slides. Text that fades in on a flat background is the failure this skill exists to prevent.

Three things carry a good explainer:

- **A thing that works.** The viewer watches an object, a place or a machine do what the sentence says. An abstract idea becomes one physical object with rules: an order is a cube, a queue is a line of them, a price gap is the space between two piles.
- **A voice.** It explains. The picture proves. The screen shows a number or a name, never the sentence being spoken.
- **A camera.** It goes to the part that matters and takes the viewer inside.

Read [craft](references/craft.md) before you write the script. It holds the quality bar, how to find the object, and how to build and light it.

## Rules that hold for every film

- **Informative films are narrated.** Explainers, walkthroughs, tutorials, reports and recaps get a voice-over, and so does anything else that states facts. If no voice engine works, stop and tell the user. A silent version is not a fallback.
- **Every number and quote has a source.** Spoken or shown, it goes in `facts` as `{ "says": "about 2 mm", "source": "..." }`, with the exact words used. "2 mm" and "2 millimetres" need an entry each. A number that is only part of a name gets `"name": true`. Quotes are word for word. A number without a source stays out.
- **How it works needs a source too.** Check each step you show against one, and add it to `facts`.
- **The picture is honest.** Say so on screen or in your report when something is simplified or not to scale. Never draw a product screen that does not exist.
- **Filming a real app changes nothing in it** and shows no secrets or private data. Read [footage](references/footage.md) first.
- **Only what the user may publish.** Music and effects are computed by the scripts. Fonts, footage, logos and art need a licence or the user's right to use them, and stay out of shared repositories.

## Make the film

You need Node.js 22, ffmpeg, Python 3.9 or newer, and Chrome or Edge. `<skill>` is this folder. Give the film a new folder of its own, never one that holds other files.

1. **Set up.** `node <skill>/scripts/new.mjs <film>` creates the project and installs its tools inside that folder. The starter shows how the parts connect. Replace its set, shots and look.
2. **Find the object and write the script.** Fill `lines` in `film.json` for the ear, about 150 words a minute. Then write `shots.md`: one row for each sentence with what is said, what the viewer sees *happen*, and where the camera goes. If a row says "title", "icon", "card" or "text appears", find a better picture before going on.
3. **Record the voice.** `node <skill>/scripts/voice.mjs <film>`. Every cue in the film comes from this recording: `cue('line', 'word')` is the second that word starts. Read [voice](references/voice.md) for other voices, languages, or a word it says wrong.
4. **Finish one frame.** Build the main object and take a still with `render.mjs <film> --at <second>`. Work on that one frame until it could be a poster. The rest of the film inherits its quality.
5. **Build every shot,** then `render.mjs <film> --draft`.
6. **Review and revise,** as below. This is where most of the time goes.
7. **Finish.** `render.mjs <film>`, then `sound.mjs <film>`, `review.mjs <film>` and `deliver.mjs <film>`.

`deliver.mjs` is the only script that writes a finished video. It listens to the final mix and refuses a film with a missing voice, an unsourced number, a still or empty picture, or no real review. Fix what it names. Do not hand over a file from `build/`, and do not edit the check or its limits to get through.

## Review

`node <skill>/scripts/review.mjs <film>` writes an overview and, for every shot, frames in a row about half a second apart, with the words spoken over them. Open all of them. Then ask, shot by shot:

1. With the words covered, can a stranger tell what is happening?
2. Does the picture do the verb in the sentence, at the moment it is said?
3. Does the subject fill the frame, and does it look like the real thing, with an edge, a material and a shadow?
4. Do the frames of a shot differ because something *happens*, or only because the camera drifts?
5. Is any text covered, cut off, or gone before it can be read?
6. Is the most important moment of the film the clearest one? Look at it at full size.
7. Would you stop scrolling for the first frame?

Write what you find in the last round of `review.json`: a one-line `verdict`, and `findings` such as `{ "at": 12.4, "problem": "...", "must": true, "fixed": false }`. Name at least the three weakest shots. Rebuild those shots instead of nudging their numbers, then render a draft and review again. Each new render opens a new round: copy over the findings that are still open, and set `fixed` only after you have seen the new frames.

If the host can start a separate agent, give it the sheets, the script and [the quality bar](references/craft.md#the-bar), and ask what looks cheap or unclear. You know what each shot is meant to show. A viewer does not.

Go on until a round finds nothing that must change. Look at the final render the same way, since soft light and blur appear only there.

## Hand over

Give the user the video and the contact sheet, and mention `sources.md`. Say which voice was used, what is simplified, and which shot is still the weakest. For filmed apps, include the request log.

Related skills: `stop-slop` for the script, `show-me` for a still, `ui-ux-review` for a flaw in the interface you are filming.
