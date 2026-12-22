// Measures the picture and lays it out so you can see motion, not only stills.
//   node review.mjs <project>          uses build/picture.mp4, draft or final
//   node review.mjs --measure a.mp4    prints the numbers for any video
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { launch, started } from './browser.mjs';
import { unsourced } from './gate.mjs';

const W = 160, H = 90, FPS = 4;
const mean = (list) => list.reduce((a, b) => a + b, 0) / Math.max(list.length, 1), round = (v) => Math.round(v * 1000) / 1000;

// `frames` holds grey w x h images, fps a second. "Empty" is the share of a frame close to its median grey.
export function measure(frames, w = W, h = H, fps = FPS) {
  const area = w * h, count = Math.floor(frames.length / area), empties = [], moves = [];
  for (let f = 0; f < count; f++) {
    const frame = frames.subarray(f * area, (f + 1) * area), bins = new Uint32Array(256);
    for (const v of frame) bins[v]++;
    let seen = 0, median = -1, near = 0;
    while (seen < area / 2) seen += bins[++median];
    for (let v = Math.max(0, median - 9); v <= Math.min(255, median + 9); v++) near += bins[v];
    empties.push(near / area);
    if (f) { let sum = 0; for (let i = 0; i < area; i++) sum += Math.abs(frame[i] - frames[(f - 1) * area + i]); moves.push(sum / area); }
  }
  let run = 0, longest = 0, end = 0;
  moves.forEach((m, i) => { run = m < 0.3 ? run + 1 : 0; if (run > longest) { longest = run; end = i + 1; } });
  return { still: round(mean(moves.map((m) => +(m < 0.3)))), empty: round(mean(empties)), longestStill: longest / fps, longestStillAt: (end - longest) / fps, moves: moves.map(round), empties: empties.map(round) };
}

export function measureFile(path) {
  const run = spawnSync('ffmpeg', ['-v', 'error', '-i', path, '-vf', `fps=${FPS},scale=${W}:${H},format=gray`, '-f', 'rawvideo', '-'], { maxBuffer: 1 << 30 });
  if (run.status) throw new Error(run.stderr.toString());
  return measure(run.stdout);
}

export async function sheets(project, { overviewOnly = false, to = join(project, 'build', 'review') } = {}) {
  const build = join(project, 'build'), picture = JSON.parse(readFileSync(join(build, 'picture.json'), 'utf8'));
  const timing = existsSync(join(build, 'timing.js')) ? (await import(pathToFileURL(join(build, 'timing.js')))).default : { lines: [] };
  const words = timing.lines.flatMap((l) => l.words), frames = join(build, 'frames');
  rmSync(frames, { recursive: true, force: true }); mkdirSync(frames, { recursive: true }); mkdirSync(to, { recursive: true });
  const cut = spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', join(build, 'picture.mp4'), '-vf', 'fps=10,scale=480:-2', '-q:v', '4', '%05d.jpg'], { cwd: frames, stdio: 'inherit' });
  if (cut.status) throw new Error('ffmpeg could not read the picture');
  const total = readdirSync(frames).length, at = (t) => pathToFileURL(join(frames, `${String(Math.min(total, Math.max(1, Math.round(t * 10) + 1))).padStart(5, '0')}.jpg`));
  const safe = (s) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`), said = (a, b) => safe(words.filter((w) => w.start >= a && w.start < b).map((w) => w.w).join(' '));
  const cell = (t, next) => `<figure><img src="${at(t)}"><figcaption><b>${t.toFixed(1)}</b> ${said(t, next)}</figcaption></figure>`;
  const style = '<style>body{margin:0;padding:12px;background:#111;color:#ddd;font:15px/1.3 system-ui;width:1880px}h2{font-size:17px;margin:14px 0 6px}div{display:grid;gap:8px}figure{margin:0}img{width:100%;display:block}figcaption{min-height:38px}b{color:#fc6}</style>';
  const browser = await launch(project), page = await browser.newPage({ viewport: { width: 1904, height: 900 } }), made = [];
  const shoot = async (name, body) => {
    const html = join(build, 'sheet.html');
    writeFileSync(html, `<!doctype html><meta charset="utf-8">${style}${body}`);
    await page.goto(pathToFileURL(html).href);
    await page.screenshot({ path: join(to, name), fullPage: true });
    made.push(join(to, name));
  };
  try {
    const { duration } = picture, step = Math.max(1, duration / 30), whole = [];
    for (let t = 0; t < duration; t += step) whole.push(cell(t, t + step));
    await shoot(overviewOnly ? 'contact-sheet.png' : 'overview.png', `<div style="grid-template-columns:repeat(5,1fr)">${whole.join('')}</div>`);
    if (!overviewOnly) {
      const shots = picture.shots.length ? picture.shots : timing.lines.map((l) => ({ at: l.start, name: l.id }));
      const strips = shots.map((shot, i) => {
        const end = shots[i + 1]?.at ?? duration, from = Math.max(0, shot.at - 0.2), count = Math.max(12, Math.ceil((end - from) / 0.5 / 6) * 6), gap = (end - from) / count, cells = [];
        for (let k = 0; k < count; k++) cells.push(cell(from + k * gap, from + (k + 1) * gap));
        return `<h2>${safe(shot.name ?? `shot ${i + 1}`)} (${shot.at.toFixed(1)} to ${end.toFixed(1)} s)</h2><div style="grid-template-columns:repeat(6,1fr)">${cells.join('')}</div>`;
      });
      for (let i = 0; i < strips.length; i += 3) await shoot(`motion-${String(i / 3 + 1).padStart(2, '0')}.png`, strips.slice(i, i + 3).join(''));
    }
  } finally { await browser.close(); rmSync(frames, { recursive: true, force: true }); }
  return { made, picture };
}

async function main() {
  if (process.argv[2] === '--measure') {
    for (const path of process.argv.slice(3)) { const { still, empty, longestStill } = measureFile(path); console.log(`${path}: still ${still}, empty ${empty}, longest still ${longestStill}s`); }
    return;
  }
  const project = resolve(process.argv[2] ?? '.'), { made, picture } = await sheets(project), m = measureFile(join(project, 'build', 'picture.mp4'));
  console.log(`Still ${Math.round(m.still * 100)}% (longest ${m.longestStill}s at ${m.longestStillAt}s), flat background ${Math.round(m.empty * 100)}%`);
  picture.shots.forEach((shot, i) => {
    const a = Math.floor(shot.at * FPS), b = Math.max(a + 1, Math.floor((picture.shots[i + 1]?.at ?? picture.duration) * FPS));
    console.log(`${shot.at.toFixed(1).padStart(7)}  ${(shot.name ?? '').padEnd(24)} movement ${mean(m.moves.slice(a, b)).toFixed(1).padStart(5)}  flat ${Math.round(mean(m.empties.slice(a, b)) * 100)}%`);
  });
  const { lines = [], facts = [] } = JSON.parse(readFileSync(join(project, 'film.json'), 'utf8'));
  for (const text of [...lines.map((l) => l.say), ...picture.shown]) for (const n of unsourced(text, facts)) console.log(`NO SOURCE for "${n}" in "${text}"`);
  const file = join(project, 'review.json'), review = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { rounds: [] };
  const last = review.rounds.at(-1);
  // Soft light and blur appear only in the final render, so it gets a round of its own.
  if (last?.source !== picture.source || last.draft !== picture.draft) {
    review.rounds.push({ source: picture.source, draft: picture.draft, verdict: '', findings: [] });
    writeFileSync(file, `${JSON.stringify(review, null, 2)}\n`);
  }
  console.log(`Look at every sheet, then fill in the last round of review.json:\n${made.join('\n')}`);
}
if (started(import.meta.url)) await main();
