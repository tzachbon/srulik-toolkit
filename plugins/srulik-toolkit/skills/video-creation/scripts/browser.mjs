// Finds a browser, serves the project to it, and names the state of the sources.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ASSETS = fileURLToPath(new URL('../assets/', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.wasm': 'application/wasm' };

// True when `url` is the script that was started, also when the skill is installed through a link.
export const started = (url) => Boolean(process.argv[1]) && existsSync(process.argv[1]) && realpathSync.native(process.argv[1]) === realpathSync.native(fileURLToPath(url));

export async function launch(project) {
  let chromium;
  try { ({ chromium } = createRequire(join(resolve(project), 'package.json'))('playwright-core')); }
  catch { throw new Error('playwright-core is missing. Run new.mjs on this project.'); }
  const args = ['--ignore-gpu-blocklist', '--enable-gpu', '--force-color-profile=srgb'];
  const tries = process.env.CHROME_PATH ? [{ executablePath: process.env.CHROME_PATH }] : [{ channel: 'chrome' }, { channel: 'msedge' }, {}];
  for (const options of tries) { try { return await chromium.launch({ ...options, args }); } catch { /* try the next one */ } }
  throw new Error('No Chrome, Edge or Chromium found. Install one, or set CHROME_PATH.');
}

// Serves the project at / and this skill's assets at /skill/, on this machine only.
export function serve(project) {
  const root = resolve(project);
  const server = createServer((request, response) => {
    let path;
    try { path = decodeURIComponent(new URL(request.url, 'http://x').pathname); } catch { return response.writeHead(400).end(); }
    if (path === '/favicon.ico') return response.writeHead(204).end();
    const base = path.startsWith('/skill/') ? resolve(ASSETS) : root;
    const file = resolve(base, `.${path.startsWith('/skill/') ? path.slice(6) : path}`);
    if (!file.startsWith(base + sep) || !existsSync(file) || !statSync(file).isFile()) return response.writeHead(404).end();
    response.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
    response.end(readFileSync(file));
  });
  return new Promise((done) => server.listen(0, '127.0.0.1', () => done({ url: `http://127.0.0.1:${server.address().port}`, close: () => server.close() })));
}

// Changes when anything that shapes the picture changes. Reviews and renders record it.
export function sourceOf(project) {
  const hash = createHash('sha256'), skip = new Set(['node_modules', 'build', 'out', '.venv', '.git']), seen = new Set();
  const walk = (dir) => {
    const real = realpathSync(dir);
    if (seen.has(real)) return; // a link that leads back up
    seen.add(real);
    for (const name of readdirSync(dir).sort()) {
      const path = join(dir, name), stat = skip.has(name) ? null : statSync(path, { throwIfNoEntry: false });
      if (stat?.isDirectory()) walk(path);
      else if (!stat?.isFile()) continue;
      // Only what the picture depends on: a corrected source or title must not void a render.
      else if (name === 'film.json') { const { size, fps } = JSON.parse(readFileSync(path, 'utf8')); hash.update(JSON.stringify([size, fps])); }
      else if (!/^\.|\.(md|log|wav|mp3|m4a)$|^(package(-lock)?|review)\.json$/.test(name)) hash.update(name).update(readFileSync(path));
    }
  };
  walk(resolve(project));
  for (const name of ['motion.js', 'stage.js']) hash.update(readFileSync(join(ASSETS, name))); // films draw with these
  const timing = join(project, 'build', 'timing.js');
  if (existsSync(timing)) hash.update(readFileSync(timing));
  return hash.digest('hex').slice(0, 16);
}
