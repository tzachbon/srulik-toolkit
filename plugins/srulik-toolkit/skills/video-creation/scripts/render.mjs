// Draws the film. The result is silent on purpose: only deliver.mjs writes the finished video.
//   node render.mjs <project> --at 1.5,8        full-quality stills in build/stills/, and one sheet of them
//   node render.mjs <project> --draft           half size, 15 fps, rough light, for judging motion
//   node render.mjs <project>                   the final picture
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { launch, serve, sourceOf } from './browser.mjs';

const args = process.argv.slice(2), project = resolve(args[0] ?? '.');
const option = (name) => { const i = args.indexOf(name); return i < 0 ? null : args[i + 1]; };
const draft = args.includes('--draft'), stills = option('--at');
const { size: [width, height] = [1920, 1080], fps: finalFps = 30 } = JSON.parse(readFileSync(join(project, 'film.json'), 'utf8'));
const fps = draft ? 15 : finalFps, settings = draft ? { samples: 6 } : {}, build = join(project, 'build');
mkdirSync(build, { recursive: true });

const site = await serve(project), browser = await launch(project), source = sourceOf(project), problems = new Set(), encoders = [];
const check = () => { if (problems.size) throw new Error(`The page reported: ${[...problems].slice(0, 5).join(' | ')}`); };
async function open() {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: draft ? 0.5 : 1 });
  page.on('pageerror', (e) => problems.add(e.message));
  page.on('console', (m) => m.type() === 'error' && problems.add(m.text()));
  await page.goto(`${site.url}/index.html`);
  await page.waitForFunction(() => window.film, null, { timeout: 60000 }).catch(() => { throw new Error(`index.html never set window.film. ${[...problems].join(' ')}`); });
  await page.evaluate(async () => { await window.film.ready; await document.fonts.ready; });
  return page;
}
const draw = (page, t) => page.evaluate(([at, how]) => window.film.frame(at, how), [t, settings]);
// All text a viewer can see, block by block, so "<b>40</b> litres" reads as "40 litres".
// Text that rolls or types on carries its final wording in data-final.
const readText = (page) => page.evaluate(() => {
  const found = new Set(window.film.shown ?? []);
  for (const el of document.querySelectorAll('body, body *')) {
    if (['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(el.tagName) || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    for (const part of ['::before', '::after']) { const { content } = getComputedStyle(el, part); if (/^"/.test(content)) found.add(content.slice(1, -1)); }
    if (![...el.childNodes].some((n) => n.nodeType === 3 && n.data.trim())) continue;
    const final = el.closest('[data-final]');
    let block = el;
    while (block !== document.body && !(block instanceof SVGElement) && getComputedStyle(block).display.startsWith('inline')) block = block.parentElement;
    found.add(final ? final.dataset.final : (block.innerText ?? block.textContent));
  }
  return [...found].map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
});

try {
  const first = await open();
  const { duration, shots, sounds } = await first.evaluate(() => ({ duration: film.duration, shots: film.shots ?? [], sounds: film.sounds ?? [] }));
  const gpu = await first.evaluate(() => { const g = document.createElement('canvas').getContext('webgl2'), e = g?.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'none'; });
  console.log(`${duration.toFixed(1)}s, ${shots.length} shots, drawing on ${gpu}`);

  if (stills) {
    const folder = join(build, 'stills'), made = [];
    mkdirSync(folder, { recursive: true });
    for (const t of stills.split(',').map(Number)) {
      await draw(first, t);
      made.push(join(folder, `${t.toFixed(2)}.png`));
      await first.screenshot({ path: made.at(-1) });
    }
    check();
    if (made.length > 1) {
      const columns = Math.min(3, made.length), cells = made.map((_, i) => `[${i}]scale=${Math.floor(1920 / columns / 2) * 2}:-2[s${i}]`);
      const layout = made.map((_, i) => `${['0', 'w0', 'w0+w0'][i % columns]}_${Array(Math.floor(i / columns)).fill('h0').join('+') || '0'}`).join('|');
      const tiled = spawnSync('ffmpeg', ['-v', 'error', '-y', ...made.flatMap((m) => ['-i', m]), '-filter_complex', `${cells.join(';')};${made.map((_, i) => `[s${i}]`).join('')}xstack=inputs=${made.length}:layout=${layout}:fill=black`, '-frames:v', '1', join(folder, 'sheet.png')], { stdio: 'inherit' });
      if (!tiled.status) made.push(join(folder, 'sheet.png'));
    }
    console.log(made.join('\n'));
  } else {
    for (const old of ['picture.json', 'picture.mp4']) rmSync(join(build, old), { force: true }); // a failed render must not leave an older one
    const total = Math.round(duration * fps), workers = Math.min(Number(option('--workers') ?? 3), total), shown = new Set(), began = Date.now();
    let done = 0;
    const parts = await Promise.all(Array.from({ length: workers }, async (_, w) => {
      const page = w ? await open() : first, part = `part${w}.mp4`;
      const encoder = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', String(fps), '-i', '-', '-c:v', 'libx264', '-crf', draft ? '23' : '20', '-preset', draft ? 'veryfast' : 'slow', '-maxrate', '24M', '-bufsize', '48M', '-pix_fmt', 'yuv420p', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2:out_color_matrix=bt709:out_range=tv', part], { cwd: build, stdio: ['pipe', 'inherit', 'inherit'] });
      let code = null;
      const closed = new Promise((end) => { encoder.on('error', () => { code = -1; end(); }); encoder.on('close', (c) => { code ??= c ?? -1; end(); }); });
      encoder.stdin.on('error', () => {}); // reported through the exit code
      encoders.push(encoder);
      for (let f = Math.floor((total * w) / workers); f < Math.floor((total * (w + 1)) / workers); f++) {
        await draw(page, f / fps);
        check();
        const image = await page.screenshot({ type: 'jpeg', quality: draft ? 88 : 98 });
        if (code === null && !encoder.stdin.write(image)) await Promise.race([once(encoder.stdin, 'drain').catch(() => {}), closed]);
        if (code !== null) throw new Error('ffmpeg stopped while encoding');
        if (f % Math.ceil(fps / 3) === 0) for (const text of await readText(page)) shown.add(text);
        if (++done % 150 === 0) console.log(`${done}/${total} frames, ${Math.round(((Date.now() - began) / done) * (total - done) / 1000)}s left`);
      }
      encoder.stdin.end();
      await closed;
      if (code) throw new Error('ffmpeg could not encode the picture');
      return part;
    }));
    check();
    writeFileSync(join(build, 'parts.txt'), parts.map((p) => `file '${p}'`).join('\n'));
    const joined = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-i', 'parts.txt', '-c', 'copy', 'picture.mp4'], { cwd: build, stdio: 'inherit' });
    if (joined.status) throw new Error('ffmpeg could not join the parts');
    [...parts, 'parts.txt'].forEach((p) => rmSync(join(build, p)));
    writeFileSync(join(build, 'picture.json'), JSON.stringify({ source, draft, duration, fps, shots, sounds, shown: [...shown] }, null, 1));
    console.log(`${join(build, 'picture.mp4')} (${draft ? 'draft' : 'final'}, ${Math.round((Date.now() - began) / 1000)}s)`);
  }
} catch (error) { console.error(error.message); process.exitCode = 1; }
finally { encoders.forEach((e) => e.kill()); await browser.close(); site.close(); }
