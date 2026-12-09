// Spoken narration, opt-in: runs only when narration.json exists beside index.html.
// node narrate.mjs          synthesizes one clip per sentence, cached by model, voice and text, and
//                           writes out/narration.js (each scene's minimum length) for the timeline
// node narrate.mjs --place  after render: lays the clips on the rendered scene starts from
//                           out/scenes.json, writes out/narration.wav and out/captions.srt
// Backend: TTS_URL (any OpenAI-compatible /v1/audio/speech, model from TTS_MODEL, optional TTS_KEY),
// else kokoro-js (Kokoro-82M, local) from this project, or from NODE_PATH.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const out = (name) => join(here, 'out', name);
// Seconds of silence before the first sentence, between sentences, and after the last.
const LEAD = 0.4, GAP = 0.25, TAIL = 0.8;
const KOKORO_MODEL = 'onnx-community/Kokoro-82M-v1.0-ONNX';

const fail = (msg, code = 1) => { process.stderr.write(`${msg}\n`); process.exit(code); };

// 16-bit PCM or 32-bit float WAV to mono float samples.
function readWav(buf) {
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') throw new Error('not a WAV file');
  let fmt, data;
  for (let p = 12; p + 8 <= buf.length;) {
    const id = buf.toString('ascii', p, p + 4);
    const size = Math.min(buf.readUInt32LE(p + 4), buf.length - p - 8); // streamed WAVs report a bogus size
    if (id === 'fmt ') fmt = { format: buf.readUInt16LE(p + 8), channels: buf.readUInt16LE(p + 10), rate: buf.readUInt32LE(p + 12), bits: buf.readUInt16LE(p + 22) };
    if (id === 'data') data = buf.subarray(p + 8, p + 8 + size);
    p += 8 + size + (size & 1);
  }
  if (!fmt || !data) throw new Error('WAV has no fmt or data chunk');
  const step = fmt.channels * fmt.bits / 8, n = Math.floor(data.length / step);
  const samples = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    samples[i] = fmt.format === 3 && fmt.bits === 32 ? data.readFloatLE(i * step)
      : fmt.bits === 16 ? data.readInt16LE(i * step) / 32768
      : NaN;
  }
  if (n && Number.isNaN(samples[0])) throw new Error(`unsupported WAV: format ${fmt.format}, ${fmt.bits} bit`);
  return { rate: fmt.rate, samples };
}

function writeWav(path, rate, samples) {
  const b = Buffer.alloc(44 + samples.length * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + samples.length * 2, 4); b.write('WAVE', 8);
  b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(samples.length * 2, 40);
  for (let i = 0; i < samples.length; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), 44 + i * 2);
  writeFileSync(path, b);
}

async function backend() {
  if (process.env.TTS_URL) {
    const model = process.env.TTS_MODEL || 'kokoro';
    return {
      model,
      async say(text, voice) {
        const res = await fetch(process.env.TTS_URL, {
          method: 'POST',
          headers: { 'content-type': 'application/json', ...(process.env.TTS_KEY ? { authorization: `Bearer ${process.env.TTS_KEY}` } : {}) },
          body: JSON.stringify({ model, voice, input: text, response_format: 'wav' }),
        }).catch((e) => fail(`TTS_URL could not be reached (${e.cause?.message ?? e.message}); start the speech server or unset TTS_URL to use kokoro-js`, 2));
        if (!res.ok) fail(`TTS_URL answered ${res.status} ${(await res.text()).slice(0, 200)}`, 2);
        return readWav(Buffer.from(await res.arrayBuffer()));
      },
    };
  }
  let KokoroTTS;
  try {
    ({ KokoroTTS } = createRequire(import.meta.url)('kokoro-js'));
  } catch {
    fail('narration.json needs a TTS backend: install kokoro-js (npm i kokoro-js) or set TTS_URL to an OpenAI-compatible /v1/audio/speech endpoint', 2);
  }
  let tts;
  return {
    model: `${KOKORO_MODEL} q8`,
    async say(text, voice) {
      // The first run downloads the model (about 90 MB); the text itself never leaves this machine.
      tts ??= await KokoroTTS.from_pretrained(KOKORO_MODEL, { dtype: 'q8', device: 'cpu' })
        .catch((e) => fail(`could not load ${KOKORO_MODEL} (${e.message}); set TTS_URL to use a speech server instead`, 2));
      const a = await tts.generate(text, { voice });
      return { rate: a.sampling_rate, samples: a.audio };
    },
  };
}

async function synthesize() {
  const script = JSON.parse(readFileSync(join(here, 'narration.json'), 'utf8'));
  const voice = script.voice || 'af_heart';
  const timeline = readFileSync(join(here, 'timeline.js'), 'utf8');
  const tts = await backend();
  const cache = join(here, 'narration-cache');
  mkdirSync(cache, { recursive: true });
  mkdirSync(join(here, 'out'), { recursive: true });
  const clips = [], minimum = {};
  let fresh = 0;
  for (const [scene, text] of Object.entries(script.scenes)) {
    if (!timeline.includes(`'${scene}'`)) throw new Error(`narration.json names scene ${scene}, which timeline.js does not have`);
    let at = LEAD;
    // One clip per sentence, so each caption cue has measured times.
    for (const { segment } of new Intl.Segmenter('en', { granularity: 'sentence' }).segment(text)) {
      const sentence = segment.trim();
      if (!sentence) continue;
      // ponytail: a character limit stands in for Kokoro's 512-token cap, past which it drops words silently.
      if (sentence.length > 400) throw new Error(`split this ${sentence.length}-character sentence in ${scene}: ${sentence.slice(0, 60)}...`);
      const file = join(cache, `${createHash('sha256').update(`${tts.model}\n${voice}\n${sentence}`).digest('hex').slice(0, 16)}.wav`);
      if (!existsSync(file)) {
        const { rate, samples } = await tts.say(sentence, voice);
        writeWav(file, rate, samples);
        fresh++;
      }
      const { rate, samples } = readWav(readFileSync(file));
      const dur = samples.length / rate;
      clips.push({ scene, text: sentence, file, at, dur });
      at += dur + GAP;
    }
    minimum[scene] = at - GAP + TAIL;
  }
  if (!clips.length) throw new Error('narration.json has no text to speak; delete it for a video without narration');
  writeFileSync(out('narration.json'), JSON.stringify({ voice, model: tts.model, clips }, null, 2));
  writeFileSync(out('narration.js'), `window.NARRATION = ${JSON.stringify(minimum)};\n`);
  process.stdout.write(`narration: voice ${voice}, model ${tts.model}, ${clips.length} clips (${fresh} new)\n`);
}

const stamp = (t) => {
  const ms = Math.round(t * 1000);
  const p = (v, n = 2) => String(v).padStart(n, '0');
  return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`;
};

function place() {
  const { voice, model, clips } = JSON.parse(readFileSync(out('narration.json'), 'utf8'));
  const scenes = JSON.parse(readFileSync(out('scenes.json'), 'utf8'));
  const start = Object.fromEntries(scenes.map((s) => [s.id, s.start]));
  const end = Math.max(...scenes.map((s) => s.start + s.dur));
  let rate, track;
  const cues = [];
  for (const c of clips) {
    if (!(c.scene in start)) throw new Error(`scene ${c.scene} was not rendered; run node narrate.mjs before render`);
    const wav = readWav(readFileSync(c.file));
    rate ??= wav.rate;
    track ??= new Float32Array(Math.ceil(end * rate));
    if (wav.rate !== rate) throw new Error('narration clips differ in sample rate; delete narration-cache and rerun');
    const t0 = start[c.scene] + c.at;
    track.set(wav.samples.subarray(0, Math.max(0, track.length - Math.round(t0 * rate))), Math.round(t0 * rate));
    cues.push(`${cues.length + 1}\n${stamp(t0)} --> ${stamp(t0 + c.dur)}\n${c.text}\n`);
  }
  // Peak at about -1 dBFS, so the voice sits clearly above the ducked music.
  let peak = 1e-9;
  for (const v of track) peak = Math.max(peak, Math.abs(v));
  for (let i = 0; i < track.length; i++) track[i] *= 0.89 / peak;
  writeWav(out('narration.wav'), rate, track);
  writeFileSync(out('captions.srt'), cues.join('\n'));
  process.stdout.write(`narration placed: voice ${voice}, model ${model}, captions out/captions.srt\n`);
}

if (process.argv.includes('--place')) {
  if (existsSync(out('narration.json'))) place();
} else if (existsSync(join(here, 'narration.json'))) {
  await synthesize();
} else {
  // No script: clear the last narration so the video renders as it would without this step.
  for (const name of ['narration.js', 'narration.json', 'narration.wav', 'captions.srt']) rmSync(out(name), { force: true });
}
