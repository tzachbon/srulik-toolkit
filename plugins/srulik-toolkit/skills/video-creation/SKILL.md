---
name: video-creation
description: Build a product, demo, feature, walkthrough, launch, or PM video from code. Use when the user wants a video that shows a product or feature working. Captures real footage without changing data, keeps every number and quote sourced, and shows the user a contact sheet and stills before delivery. For a single diagram or still visual, use `show-me`.
---

# Video creation

Choose the story, tools, pacing, look and audio yourself. The rules below are fixed.

Available, not required: a [starter template](assets/template/README.md) (copy it into the
user's project; never edit the bundled copy), with [one worked pipeline](references/pipeline.md)
and [brand notes](references/brand-feel.md).

## Trust rules

- **Real footage only.** Never mock up a screen that does not exist.
- **Verbatim quotes.** Quoted text matches its source word for word; trims are marked.
- **Sourced numbers.** Every number on screen or spoken has a written source; a number
  without a source stays off screen.
- **Capture changes no data.** Abort every request that is not a read, answer event and
  analytics posts locally, cancel dialogs instead of confirming them, and blur people's
  names and customer data. A take that wrote real data is discarded and reported. Ask the
  user for sign-in state; read secrets from the environment and never print them.
- Render videos only on Main's computer; never on other bots' computers.
- **Original music only.** No samples or third-party tracks. Use brand fonts and logos
  only with the user's right to use them, and keep them out of shared repositories.

## Review gate

Show the user the contact sheet and stills before calling the video done. Check every
number and quote against its source.

## Handoffs

- A single diagram, still, or slide: `show-me`.
- On-screen copy, titles, captions, and narration: `stop-slop`.
- A UI defect seen in the footage, or a flow to review before filming: `ui-ux-review`.

## Completion evidence

Report the video path, the contact sheet path, the number-to-source table, the capture's
blocked-request log, and anything unverified.
