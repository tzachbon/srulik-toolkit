# Craft

Read this before writing the script, and again when a shot looks weak.

## The bar

Drawn from code-made explainers that people watched and shared. A film meets it when:

- **The first frame is the subject,** large and already doing something. No title card, no logo, no black.
- **Each sentence has its own picture.** At 150 words a minute that is a new event every three to six seconds.
- **The viewer sees cause and effect.** A train rolls in, the current takes the shortcut through its wheels, the signal drops to red.
- **The subject fills the frame** and sits in a place, with a ground, a background and light from somewhere.
- **One colour means one thing** from start to end. If amber is current, nothing else is amber.
- **Text is a number, a unit and a short label,** near the thing it measures, and at least 5% of the frame height so it can be read on a phone (54 px at 1080).
- **The last shot returns to the first one, changed,** so the viewer feels what they learned.
- **The key moment can be read at a glance.** The part that acts stands out from what is behind it in brightness or colour, nothing crosses in front of it, and the shot stays a beat after it happens.

Signs of a slide deck: a small object in the middle of a flat field, icons in a row, a heading above bullet points, everything entering the same way, a shot that arrives and then waits, a bar chart as the climax.

## Find the object

Ask what you would point a camera at. Then:

- **It exists:** show it working, cut open, or taken apart. Go to the part that does the job.
- **It is too small, large or slow to see:** change the scale and keep a ruler or a clock in view.
- **It is abstract:** build a machine whose parts obey the same rules. Damage per hit is how deep the blade goes. Memory is a shelf with a fixed number of slots. The rules must match, or the picture lies.
- **It is a comparison:** run both at once, in the same frame, on the same task. The viewer should see the difference before hearing the number.
- **It is a list of steps:** apply every step to the same object, so it changes in front of the viewer. Do not lay the steps side by side.

Write down three ideas and drop the first, which is usually the one everybody has. Keep one object, or one world, for the whole film. The camera travels through it.

## Write the script

- Open with something the viewer can picture and did not know. Never "in this video" or "let's look at".
- One idea per sentence, in words you would say aloud. Join sentences with "so" and "but". "And also" means you are listing.
- Put the word that matters late in the sentence. The picture lands on it.
- Leave out what the picture already shows.
- Give at most one number per sentence, and make it physical: "as heavy as a jumbo jet".
- Read each sentence against its own frame. A viewer believes the picture, so "never goes through" over a needle that is through reads as a mistake.
- For advice, say what to do first, what each step costs, what it gains and what it risks. A step without a price is not advice, so when the source has none, say that. Then end on a frame the viewer can pause and use: the steps in order, with cost and result, held for about five seconds. This is the one place for a list.
- Before you show why something works, show it failing without the trick.
- Sixty to a hundred and twenty seconds suits most subjects. If the script runs over, cut the weakest points. A viewer remembers three things, not ten.

## Build it

`stage.js` gives a lit set for three.js. It averages many renders per frame, which yields motion blur, depth of field and soft shadows. The rest is modelling, and that is where films look cheap or rich:

- **Shape.** Start from the real silhouette. `LatheGeometry` makes anything turned, `ExtrudeGeometry` with a bevel makes plates and blades, `TubeGeometry` makes cables, and `RoundedBoxGeometry` from the addons replaces every plain box. Real edges are never perfectly sharp.
- **Detail at three sizes.** The outline, the parts, then the bolts, seams, stitches and scratches. Zoom in and add until it holds up. `InstancedMesh` draws thousands of small parts at little cost.
- **Material.** Give each surface its own roughness and colour, and use `wear()` as bump and roughness so nothing is perfectly clean. A texture stretches over a long box, so set its `repeat` to match the size of the part. Metal shows only what it reflects, so give `stage.reflections` large lamps around the set, including a few dim strips behind the camera. Without them, flat metal facing the viewer turns black, and one big lamp there turns it plain white.
- **Light.** One strong key from the side or behind, a weaker sky, and something bright behind the dark side of the subject. Darken the set to make a glow matter, and keep `emissiveIntensity` under about 2, because a brighter glow turns white and loses its colour.
- **Place.** Build a floor, a middle distance and a background. Fog or a shallow `aperture` separates them. An empty field is not a place.
- **Colour.** Choose three or four for the whole film, plus the one that carries meaning. Take them from the subject's world.

`stage.js` is one way to do it. The scripts need only a page that sets `window.film = { duration, shots, sounds, frame(t, how) }`, where `frame` draws the moment `t`. A map, a drawing, a shader or a cut-paper collage can suit the subject better. Whatever you choose, it needs a texture, a hand and depth.

Supplied images belong in the scene: printed on an object, stamped, engraved, or cut out and standing on the ground. Never show one larger than its own pixels. Rebuild it as an object when it needs to be big.

## Move it

- Write everything as a function of `t`. Frames are drawn out of order, so nothing may depend on the frame before. Compute a simulation once at the start and look it up. Use `hash()` for chance.
- Give things weight. They wind up, move fast, overshoot and settle. Heavy things start slowly. Nothing important only fades in.
- Let the parts do the work: gears turn, liquid fills, sparks fly, cloth swings. A camera move over a dead object is still a still.
- Start the action just before its word and land it on the word.
- Move the camera for a reason: to arrive, to follow, to reveal. Then let it rest on the thing, still drifting a little.
- Cut while something moves, on a shape or a direction that both shots share. Vary the distance: wide, close, inside, wide.
- Change the place, the light or the distance often enough that no two neighbouring shots could be mistaken for each other. The same background behind every shot tires the eye.
- When something jumps in the middle of a shot, give that moment its own entry in `shots`. Otherwise the motion blur mixes both states into one ghost frame.
- One thing at a time. When the eye has two places to go, it goes to neither. Clear the background behind a comparison and mark the old result, so the difference is what stands out.
- When a cause and its effect are in different places, show both in one frame or in one camera move.
- Give the moment the film exists for the most time and the most room in the frame.
- When an action repeats, show it in full once or twice, then cut to the result, and save the full run for the end.
- A stand-in needs its link shown. If one thing replaces another, let the viewer see them compete for the same place.
- No shot waits. If nothing new happens for two seconds, cut, or shorten the line.
- `data-final` on text that rolls or types on holds its final wording, for the sources check. Text painted inside the canvas goes in `film.shown`.

## Sound

List effects in `film.sounds`, each at the moment its cause is seen: `whoosh`, `impact`, `thud`, `click`, `metal`, `rise`, `chime`, `hum`, `sizzle`. Set `sound` in `film.json` for tempo, key (`root` is a MIDI note), `mode` and `energy` over time. Let energy fall before the main point and rise on it. Silence also works: set `"music": false` when the subject has a sound of its own.

## When it runs slowly

Draft first. Use fewer shadow-casting meshes and more instancing, and lower `samples` before you lower the detail. Aim for less than half a second per final frame.
