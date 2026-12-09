#!/usr/bin/env bash
# Renders out/video.mp4 with its music, out/poster.png and out/contact-sheet.png from the scenes
# and any existing capture. Capture is a separate step: node record-example.mjs
# With narration.json present it also speaks the script over the music, which music.mjs ducks under
# the voice, and writes out/captions.srt.
set -euo pipefail
cd "$(dirname "$0")"
node narrate.mjs
node render.mjs
node narrate.mjs --place
node music.mjs "$(ffprobe -v error -show_entries format=duration -of csv=p=0 out/video.mp4)"
if [ -f out/narration.wav ]; then
  # music.mjs already ducked the bed under the voice; under narration it also plays at half level.
  ffmpeg -v error -y -i out/video.mp4 -i out/music.wav -i out/narration.wav -filter_complex \
    "[2:a]aresample=44100,aformat=channel_layouts=stereo[voice];[1:a]volume=0.5[bed];[bed][voice]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.95[a]" \
    -map 0:v -map '[a]' -c:v copy -c:a aac -b:a 192k -shortest -movflags +faststart out/with-music.mp4
else
  ffmpeg -v error -y -i out/video.mp4 -i out/music.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 192k -shortest -movflags +faststart out/with-music.mp4
fi
mv out/with-music.mp4 out/video.mp4
node contact-sheet.mjs
ffprobe -v error -show_entries format=duration:stream=codec_name,width,height -of compact out/video.mp4
