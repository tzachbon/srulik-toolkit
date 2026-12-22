// Writes build/sound.wav: a quiet score and the effects, all computed here, so nothing needs a licence.
//   node sound.mjs <project>
// film.json "sound": { "bpm": 84, "root": 50, "mode": "minor", "energy": [[0, 0.3], [20, 0.8]], "music": true }
// film.sounds in the page: [{ at: 3.2, kind: "impact", gain: 1, pan: 0, length: 1 }]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { started } from './browser.mjs';

const RATE = 48000, TAU = Math.PI * 2;
const MODES = { minor: [0, 2, 3, 5, 7, 8, 10], major: [0, 2, 4, 5, 7, 9, 11], dorian: [0, 2, 3, 5, 7, 9, 10] };
const ROADS = { minor: [0, 5, 2, 6], major: [0, 4, 5, 3], dorian: [0, 3, 0, 6] };
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

// What the track was made for. deliver.mjs compares it with the current film.
export const soundKey = (picture, sound) => JSON.stringify([picture.duration, picture.sounds, sound ?? {}]);

export function score({ duration, sound = {}, sounds = [] }) {
  const { bpm = 84, root = 50, mode = 'minor', energy = [[0, 0.5]], music = true, seed = 7 } = sound;
  const size = Math.ceil(duration * RATE), left = new Float32Array(size), right = new Float32Array(size), sendL = new Float32Array(size), sendR = new Float32Array(size);
  let state = seed * 7919 + 1;
  const random = () => ((state = (state * 48271) % 2147483647) / 2147483647);
  // Adds one voice: `wave(seconds, progress)` returns a sample.
  const play = (at, length, gain, pan, send, wave) => {
    const start = Math.round(at * RATE), count = Math.round(length * RATE), l = Math.cos(((pan + 1) * Math.PI) / 4) * gain, r = Math.sin(((pan + 1) * Math.PI) / 4) * gain;
    for (let i = Math.max(0, -start); i < count && start + i < size; i++) {
      const v = wave(i / RATE, i / count), k = start + i;
      left[k] += v * l; right[k] += v * r; sendL[k] += v * l * send; sendR[k] += v * r * send;
    }
  };
  const filtered = (source, cutoff) => {
    let a = 0, b = 0;
    return (s, p) => { const k = 1 - Math.exp((-TAU * cutoff(s, p)) / RATE); a += k * (source(s, p) - a); b += k * (a - b); return b; };
  };
  const level = (t) => {
    const i = energy.findLastIndex(([at]) => at <= t), [a, x] = energy[Math.max(i, 0)], [b, y] = energy[Math.min(i + 1, energy.length - 1)];
    return b > a ? x + ((y - x) * (t - a)) / (b - a) : x;
  };

  if (music) {
    const scale = MODES[mode] ?? MODES.minor, note = (degree) => root + scale[((degree % 7) + 7) % 7] + 12 * Math.floor(degree / 7);
    const beat = 60 / bpm, bar = beat * 4, road = ROADS[mode] ?? ROADS.minor;
    for (let n = 0; n * bar < duration; n++) {
      const at = n * bar, degree = road[n % road.length], e = level(at), chord = [0, 2, 4, 7].map((d) => note(degree + d));
      chord.forEach((midi, i) => {
        const f = hz(midi), tone = filtered((s) => [0.996, 1, 1.004].reduce((v, d) => v + ((s * f * d) % 1) * 2 - 1, 0) / 3, (s) => 300 + 900 * e + 200 * Math.sin(s * 0.8 + i));
        // Each chord swells in and out, so it melts into the next.
        play(at - 0.8, bar + 1.6, 0.05, [-0.7, 0.5, -0.3, 0.7][i], 0.5, (s, p) => tone(s, p) * Math.min(1, s / 1.6, (bar + 1.6 - s) / 1.6));
      });
      play(at, bar, 0.1, 0, 0, (s, p) => Math.sin(TAU * hz(note(degree) - 12) * s) * Math.min(1, s * 12) * (1 - p) ** 0.5);
      if (e > 0.35) for (let step = 0; step < 8; step++) {
        if (random() > 0.45 + e * 0.5) continue;
        const f = hz(chord[Math.floor(random() * 4)] + 12);
        play(at + (step * beat) / 2, 1.4, 0.03 + 0.03 * e, random() * 1.4 - 0.7, 0.6, (s) => Math.sin(TAU * f * s + 1.6 * Math.exp(-s * 9) * Math.sin(TAU * f * 2 * s)) * Math.exp(-s * 4.5) * Math.min(1, s * 300));
      }
      if (e > 0.6) for (let b = 0; b < 4; b++) {
        play(at + b * beat, 0.3, 0.16 * e, 0, 0.05, (s) => Math.sin(TAU * (46 * s + 3.2 * (1 - Math.exp(-s * 28)))) * Math.exp(-s * 13));
        play(at + (b + 0.5) * beat, 0.06, 0.025 * e, 0.25, 0.1, (s) => (random() * 2 - 1) * Math.exp(-s * 70));
      }
    }
  }

  const noise = () => random() * 2 - 1;
  const EFFECTS = {
    whoosh: (at, g, pan, n) => play(at - 0.35 * n, 0.9 * n, 0.5 * g, pan, 0.25, filtered(noise, (s, p) => 250 + 3200 * Math.sin(Math.PI * p) ** 2)),
    impact: (at, g, pan, n) => {
      play(at, 0.9 * n, 0.55 * g, pan, 0.3, (s) => Math.sin(TAU * (38 * s + 5 * (1 - Math.exp(-s * 18)))) * Math.exp(-s * 6));
      play(at, 0.2, 0.35 * g, pan, 0.4, filtered((s) => noise() * Math.exp(-s * 26), () => 2200));
    },
    thud: (at, g, pan) => play(at, 0.35, 0.45 * g, pan, 0.12, (s) => Math.sin(TAU * (62 * s + 2 * (1 - Math.exp(-s * 40)))) * Math.exp(-s * 14)),
    click: (at, g, pan) => play(at, 0.05, 0.28 * g, pan, 0.12, (s) => (Math.sin(TAU * 2100 * s) + 0.6 * noise()) * Math.exp(-s * 130)),
    metal: (at, g, pan, n) => play(at, 1.3 * n, 0.12 * g, pan, 0.45, (s) => [1, 2.76, 5.4, 8.93].reduce((v, m, i) => v + (Math.sin(TAU * 620 * m * s) * Math.exp(-s * (4 + i * 5))) / (i + 1), 0)),
    rise: (at, g, pan, n) => play(at - 1.6 * n, 1.6 * n, 0.3 * g, pan, 0.3, filtered((s, p) => noise() * p * p, (s, p) => 200 + 5000 * p ** 3)),
    chime: (at, g, pan) => [0, 7, 12].forEach((step, i) => play(at + i * 0.07, 1.6, 0.09 * g, pan, 0.7, (s) => Math.sin(TAU * hz(root + 36 + step) * s) * Math.exp(-s * 3.5) * Math.min(1, s * 400))),
    hum: (at, g, pan, n) => play(at, 2 * n, 0.14 * g, pan, 0.2, (s, p) => (Math.sin(TAU * 58 * s) + 0.4 * Math.sin(TAU * 116.6 * s)) * Math.sin(Math.PI * p) ** 0.6),
    sizzle: (at, g, pan, n) => play(at, 1.2 * n, 0.2 * g, pan, 0.2, (s, p) => (random() > 0.985 ? noise() * 2.5 : noise() * 0.12) * (1 - p)),
  };
  for (const { at, kind, gain = 1, pan = 0, length = 1 } of sounds) {
    if (!EFFECTS[kind]) throw new Error(`Unknown sound "${kind}". Use ${Object.keys(EFFECTS).join(', ')}.`);
    EFFECTS[kind](at, gain, pan, length);
  }

  // The room: four combs and two allpasses a side.
  const room = (input, spread) => {
    const out = new Float32Array(size);
    for (const base of [1687, 1601, 2053, 2251]) {
      const line = new Float32Array(base + spread);
      for (let k = 0, i = 0, low = 0; k < size; k++, i = (i + 1) % line.length) { const v = line[i]; low = v * 0.65 + low * 0.35; line[i] = input[k] + low * 0.83; out[k] += v * 0.22; }
    }
    for (const base of [389, 127]) {
      const line = new Float32Array(base + spread);
      for (let k = 0, i = 0; k < size; k++, i = (i + 1) % line.length) { const v = line[i], x = out[k]; line[i] = x + v * 0.5; out[k] = v - x * 0.5; }
    }
    return out;
  };
  const wetL = room(sendL, 0), wetR = room(sendR, 37), fade = (k) => Math.min(1, k / (0.4 * RATE), (size - k) / (1.2 * RATE));
  const wav = Buffer.alloc(44 + size * 4);
  wav.write('RIFF', 0); wav.writeUInt32LE(36 + size * 4, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(2, 22);
  wav.writeUInt32LE(RATE, 24); wav.writeUInt32LE(RATE * 4, 28); wav.writeUInt16LE(4, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(size * 4, 40);
  for (let k = 0; k < size; k++) {
    wav.writeInt16LE(Math.round(Math.tanh((left[k] + wetL[k]) * 1.2) * fade(k) * 30000), 44 + k * 4);
    wav.writeInt16LE(Math.round(Math.tanh((right[k] + wetR[k]) * 1.2) * fade(k) * 30000), 46 + k * 4);
  }
  return wav;
}

if (started(import.meta.url)) {
  const project = resolve(process.argv[2] ?? '.'), read = (name) => JSON.parse(readFileSync(join(project, name), 'utf8'));
  let picture;
  try { picture = read('build/picture.json'); } catch { console.error('Run render.mjs first: the effects follow the picture.'); process.exit(1); }
  mkdirSync(join(project, 'build'), { recursive: true });
  const { sound } = read('film.json');
  writeFileSync(join(project, 'build', 'sound.wav'), score({ duration: picture.duration, sound, sounds: picture.sounds }));
  writeFileSync(join(project, 'build', 'sound.key'), soundKey(picture, sound));
  console.log(`build/sound.wav, ${picture.sounds.length} effects`);
}
