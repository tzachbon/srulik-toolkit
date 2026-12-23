// The only way to a finished video. Mixes, listens to the result, runs the gate, then writes out/.
//   node deliver.mjs <project>
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { sourceOf } from './browser.mjs';
import { gate } from './gate.mjs';
import { measureFile, sheets } from './review.mjs';
import { soundKey } from './sound.mjs';
import { ask, pythonIn } from './voice.mjs';

const project = resolve(process.argv[2] ?? '.'), build = join(project, 'build'), has = (name) => existsSync(join(build, name));
const read = (path) => (existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : null);
const film = read(join(project, 'film.json')), picture = has('picture.mp4') ? read(join(build, 'picture.json')) : null, lines = film.lines ?? [];
const timing = has('timing.js') ? (await import(pathToFileURL(join(build, 'timing.js')))).default : null;
const voice = lines.length > 0 && Boolean(timing) && has('voice.wav');
const sound = !picture ? null : !has('sound.wav') ? (picture.sounds.length || film.sound ? 'missing' : null)
  : has('sound.key') && readFileSync(join(build, 'sound.key'), 'utf8') === soundKey(picture, film.sound) ? 'ready' : 'stale';

const mix = join(build, 'candidate.mp4');
let heard = null;
if (picture) {
  const input = ['-i', join(build, 'picture.mp4')], graph = [];
  if (voice) input.push('-i', join(build, 'voice.wav'));
  if (has('sound.wav')) input.push('-i', join(build, 'sound.wav'));
  const bed = has('sound.wav') ? `${voice ? 2 : 1}:a` : null;
  // The score steps back while the narrator speaks.
  if (voice && bed) graph.push('[1:a]aformat=channel_layouts=stereo,asplit[v][k]', `[${bed}]volume=${Number(film.sound?.level ?? 0.55)}[b]`, '[b][k]sidechaincompress=threshold=0.02:ratio=5:attack=60:release=500[d]', '[v][d]amix=inputs=2:normalize=0[m]');
  else if (voice) graph.push('[1:a]aformat=channel_layouts=stereo[m]');
  else if (bed) graph.push(`[${bed}]anull[m]`);
  if (graph.length) graph.push('[m]loudnorm=I=-15:TP=-1.2:LRA=11,aresample=48000[a]');
  const audio = graph.length ? ['-filter_complex', graph.join(';'), '-map', '0:v', '-map', '[a]', '-c:a', 'aac', '-b:a', '256k'] : [];
  const run = spawnSync('ffmpeg', ['-v', 'error', '-y', ...input, ...audio, '-c:v', 'copy', '-t', String(picture.duration), '-movflags', '+faststart', mix], { encoding: 'utf8' });
  if (run.status) { console.error(run.stderr); process.exit(1); }
  if (voice && pythonIn(project)) heard = ask(project, 'hear', { file: mix, script: lines.map((l) => l.say).join(' '), language: film.language ?? 'en' });
}

const problems = gate({
  film, heard, source: sourceOf(project), shown: picture?.shown,
  media: { voice, spoken: timing?.lines.map((l) => l.say), voiceEnd: timing?.lines.at(-1).end, sound, picture: Boolean(picture), draft: picture?.draft, source: picture?.source, duration: picture?.duration },
  metrics: picture && measureFile(join(build, 'picture.mp4')),
  review: read(join(project, 'review.json')),
});
if (heard) writeFileSync(join(build, 'transcript.txt'), `${heard.text}\n`);
if (problems.length) {
  rmSync(mix, { force: true }); // A refused film leaves nothing that could be sent by mistake.
  console.error(`NOT DELIVERED\n${problems.map((p) => `- ${p}`).join('\n')}`);
  process.exit(1);
}

// Everything is made in build/ready first, so a failure leaves the last delivery whole.
const out = join(project, 'out'), ready = join(build, 'ready'), name = (film.title ?? 'film').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'film';
const files = [`${name}.mp4`, 'contact-sheet.png', ...(voice ? [`${name}.srt`] : []), 'sources.md'];
await sheets(project, { overviewOnly: true, to: ready });
const stamp = (s) => {
  const ms = Math.round(s * 1000), pad = (v, n = 2) => String(v).padStart(n, '0');
  return `${pad(Math.floor(ms / 3600000))}:${pad(Math.floor(ms / 60000) % 60)}:${pad(Math.floor(ms / 1000) % 60)},${pad(ms % 1000, 3)}`;
};
if (voice) {
  const cues = timing.lines.flatMap(({ words, end }) => {
    const groups = [];
    words.forEach((w, i) => {
      const last = groups.at(-1);
      if (!last || last.text.length + w.w.length > 60 || /[.?!]$/.test(words[i - 1].w)) groups.push({ start: w.start, text: w.w });
      else last.text += ` ${w.w}`;
    });
    return groups.map((g, i) => ({ ...g, end: groups[i + 1]?.start ?? end }));
  });
  writeFileSync(join(ready, `${name}.srt`), cues.map((c, i) => `${i + 1}\n${stamp(c.start)} --> ${stamp(c.end)}\n${c.text}\n`).join('\n'));
}
const cell = (text) => String(text ?? '').replaceAll('|', '\\|').replace(/\s+/g, ' ');
writeFileSync(join(ready, 'sources.md'), `# Sources\n\n| Said or shown | Source |\n| --- | --- |\n${(film.facts ?? []).map((f) => `| ${cell(f.says)} | ${cell(f.source)} |`).join('\n')}\n`);
renameSync(mix, join(ready, files[0]));
mkdirSync(out, { recursive: true });
for (const file of files) renameSync(join(ready, file), join(out, file));
console.log(`DELIVERED ${join(out, `${name}.mp4`)}\n${join(out, 'contact-sheet.png')}${heard ? `\nTranscript differs from the script by ${(heard.error * 100).toFixed(1)}%${heard.differs.length ? ` (script > heard): ${heard.differs.join(', ')}` : ''}` : ''}`);
