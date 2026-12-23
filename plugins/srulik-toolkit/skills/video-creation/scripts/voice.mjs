// Records the script in film.json and writes build/voice.wav and build/timing.js.
// Exits with 2 when no voice engine works: an informative film then cannot be made.
//   node voice.mjs <project>
// A line may name its own recording: { "id": "...", "say": "...", "audio": "takes/1.wav" }.
// VOICE_CMD uses another engine. {text} is a file with the words, {out} the WAV it must write.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { started } from './browser.mjs';

export const pythonIn = (project) => [join(project, '.venv', 'Scripts', 'python.exe'), join(project, '.venv', 'bin', 'python')].find(existsSync);
export function ask(project, task, job) {
  const run = spawnSync(pythonIn(project), [fileURLToPath(new URL('./voice.py', import.meta.url)), task], { input: JSON.stringify(job), encoding: 'utf8', maxBuffer: 1 << 26 });
  // No status at all means that it never started or was stopped.
  if (run.status !== 0) throw new Error((run.stderr || run.error?.message || `voice.py was stopped by ${run.signal}`).trim().split('\n').slice(-3).join('\n'));
  return run.stdout.trim() ? JSON.parse(run.stdout) : null;
}

function noVoice(why) {
  console.error(`NO VOICE: ${why}\nStop here and tell the user. Do not deliver a silent film.\nWays forward: node new.mjs <project> installs the free local voice; VOICE_CMD names another engine; the user can record the lines.`);
  process.exit(2);
}

function main() {
  const project = resolve(process.argv[2] ?? '.'), film = JSON.parse(readFileSync(join(project, 'film.json'), 'utf8'));
  const { lines = [], language = 'en', voice = 'Sterling', slower = 0.2, lead = 0.4, tail = 1.5 } = film;
  if (!lines.length) noVoice('film.json has no "lines" to speak.');
  if (new Set(lines.map((l) => l.id)).size !== lines.length) { console.error('Every line needs its own "id".'); process.exit(1); }
  if (['zh', 'ja', 'th', 'lo', 'km', 'my'].includes(language.split('-')[0])) noVoice(`words cannot be timed or checked in "${language}", which is written without spaces.`);
  if (!pythonIn(project)) noVoice('the project has no .venv with the speech tools.');
  const command = process.env.VOICE_CMD, takes = join(project, 'build', 'takes');
  if (!command && language !== 'en' && lines.some((l) => !l.audio)) noVoice(`the built-in voice speaks English, not "${language}".`);
  mkdirSync(takes, { recursive: true });

  const items = lines.map((line) => {
    // "speak" fixes a word the voice gets wrong without changing the script.
    const say = line.speak ?? line.say, name = createHash('sha256').update(JSON.stringify([command ?? 'phonon-31m-en', voice, slower, say])).digest('hex').slice(0, 16);
    return { ...line, spoken: say, out: line.audio ? resolve(project, line.audio) : join(takes, `${name}.wav`) };
  });
  // A line that is said twice is recorded once.
  const fresh = items.filter((item, n) => !existsSync(item.out) && items.findIndex((i) => i.out === item.out) === n);
  const lost = fresh.find((i) => i.audio);
  if (lost) noVoice(`the recording ${lost.audio} does not exist.`);
  const half = (item) => item.out.replace(/wav$/, 'part.wav'); // renamed when complete
  let timed;
  try {
    for (const item of fresh) rmSync(half(item), { force: true });
    if (command) for (const item of fresh) {
      const text = item.out.replace(/wav$/, 'txt');
      writeFileSync(text, item.spoken);
      // The paths go in as variables: a folder name can hold characters that the shell would run.
      const path = (name) => () => (process.platform === 'win32' ? `"%${name}%"` : `"$${name}"`);
      const run = spawnSync(command.replaceAll('{text}', path('VOICE_TEXT')).replaceAll('{out}', path('VOICE_OUT')), { shell: true, encoding: 'utf8', env: { ...process.env, VOICE_TEXT: text, VOICE_OUT: half(item) } });
      if (run.status !== 0 || !existsSync(half(item))) throw new Error(`VOICE_CMD failed: ${(run.stderr ?? '').trim().slice(-300)}`);
    } else if (fresh.length) ask(project, 'speak', { voice, slower, items: fresh.map((i) => ({ say: i.spoken, out: half(i) })) });
    for (const item of fresh) renameSync(half(item), item.out);
    timed = ask(project, 'time', { language, items: items.map(({ say, out }) => ({ say, out })) });
  } catch (error) { noVoice(error.message); }

  // Trim the silence around each take, then lay the takes out with the pauses the script asks for.
  let at = lead;
  const placed = items.map((item, i) => {
    const { words, differs } = timed[i], length = Number(spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', item.out], { encoding: 'utf8' }).stdout);
    if (differs.length) console.warn(`CHECK "${item.id}" (script > heard): ${differs.join(', ')}`);
    const from = Math.max(0, words[0].start - 0.08), line = { id: item.id, say: item.say, start: at + 0.08, end: at + length - from, words: words.map((w) => ({ w: w.w, start: +(at + w.start - from).toFixed(3) })), from, at, file: item.out };
    at += length - from + (item.pause ?? 0.35);
    return line;
  });
  const duration = +(placed.at(-1).end + tail).toFixed(3);
  const inputs = placed.flatMap((l) => ['-i', l.file]);
  const graph = placed.map((l, i) => `[${i}:a]aresample=48000,aformat=channel_layouts=mono,atrim=start=${l.from},asetpts=PTS-STARTPTS,adelay=${Math.round(l.at * 1000)}[v${i}]`).join(';');
  const mixed = spawnSync('ffmpeg', ['-v', 'error', '-y', ...inputs, '-filter_complex', `${graph};${placed.map((_, i) => `[v${i}]`).join('')}amix=inputs=${placed.length}:normalize=0,loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000,apad,atrim=end=${duration}[a]`, '-map', '[a]', '-c:a', 'pcm_s16le', join(project, 'build', 'voice.wav')], { encoding: 'utf8' });
  if (mixed.status) noVoice(mixed.stderr);
  const timing = { duration, lines: placed.map(({ from, at: _, file, ...line }) => line) };
  writeFileSync(join(project, 'build', 'timing.js'), `export default ${JSON.stringify(timing, null, 1)};\n`);
  for (const l of timing.lines) console.log(`${l.start.toFixed(2).padStart(6)}  ${l.id}: ${l.say}`);
  console.log(`${duration}s in all, ${Math.round(lines.map((l) => l.say).join(' ').split(/\s+/).length / (duration / 60))} words a minute`);
}
if (started(import.meta.url)) main();
