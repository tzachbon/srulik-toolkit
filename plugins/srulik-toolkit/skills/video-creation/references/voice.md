# Voice

Read this when you need another voice, engine or language, or when a line sounds wrong.

## The built-in voice

`voice.mjs` speaks with Phonon 31M (Apache-2.0, 65 MB), which runs on the CPU. It then listens to its own recording with faster-whisper (MIT) to time each word and to catch mistakes. Both download on first use.

It was chosen from blind listening votes on the [Artificial Analysis open-weights board](https://artificialanalysis.ai/text-to-speech/leaderboard/provider-voice/open-weights), read in December 2026:

| Model | Score | Licence of the weights | Needs |
| --- | --- | --- | --- |
| Fish Audio Drama 3 | 1279 | non-commercial | GPU |
| Breeze TTS 2 | 1232 | non-commercial | GPU, 8 GB download |
| Ming-3.0-tts | 1174 | MIT | GPU advised, 1.7 GB, separate program |
| **Phonon 31M** | 1105 | Apache-2.0 | CPU |
| Kokoro 82M | 1060 | Apache-2.0 | CPU |

Set `voice` in `film.json`. American: Easton, Russell, Sterling, Harper, Marlowe. British: Edwin, Hugh, Imogen, Maeve. The full list is in the [voice catalogue](https://huggingface.co/gradium/phonon-voices). Sterling is the default. You cannot hear the voice, so tell the user which one you used and that others are available.

`"slower"` in `film.json` sets the pace of the built-in voice: 0 is its natural speed, 0.2 is the default, and above 0.3 it hardly changes. Use `pause` for the rest.

## When a line sounds wrong

- `voice.mjs` prints `CHECK` with every word the listener heard differently. A name or another spelling of the same sound is fine. A wrong number, or a word that sounds like another one, is not.
- Add `"speak"` to the line with a spelling the voice gets right, and leave `"say"` as the true text.
- Write numbers as digits in `say`. The voice reads them out, and the sources check needs them.
- `"pause"` is the silence after a line, in seconds. Give the main point 0.8 or more.
- Change the words before you change the engine. A sentence that is hard to say is hard to hear.

## Another engine

Set `VOICE_CMD` to any command that turns a text file into a WAV. `{text}` and `{out}` are filled in:

```sh
VOICE_CMD='my-tts --file {text} --output {out}' node <skill>/scripts/voice.mjs <film>
```

This is the way to use Ming-3.0-tts, a cloud voice the user already pays for, or a language other than English. Set `language` to its code, such as `"he"`. The listener then checks the words, but not the numbers, so tell the user to listen for those. Chinese, Japanese and Thai are not supported, because words cannot be timed without spaces. Ask before sending a private script to an online service. Never clone a real person's voice without that person's consent.

A person can record instead: put the file in the project and name it in the line, `"audio": "takes/opening.wav"`. Give a new recording a new file name, or delete the old one. Real speech beats any of these.

## No voice at all

`voice.mjs` stops with exit code 2 and says why. Pass that on to the user with the options above, and wait. For a demo, launch film, title, loop or music video, the user may ask for no voice. Put their words in `silentBecause`. That does not apply to a film that states facts.
