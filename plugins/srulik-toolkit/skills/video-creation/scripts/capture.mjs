// Films a real app without changing anything in it.
//   node capture.mjs <project> <take.mjs>
// The take file exports { name, url, steps(page, mark), hide?, login?, workers?, width?, height? }.
import { appendFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { launch, started } from './browser.mjs';

const READS = ['GET', 'HEAD', 'OPTIONS'];
const ANALYTICS = /\/(?:events?|track(?:ing)?|telemetry|analytics|collect|beacon|metrics)\/?$/i;

// 'pass' reaches the app, 'fake' is answered here, 'block' is aborted.
// A read counts as analytics only when it is a tracking pixel or ping: apps have /analytics pages and /events data too.
export function decide(method, url, type = '') {
  const tracks = ANALYTICS.test(new URL(url).pathname);
  if (READS.includes(method.toUpperCase())) return tracks && ['image', 'ping'].includes(type) ? 'fake' : 'pass';
  return tracks && type !== 'document' ? 'fake' : 'block';
}

// Removed from the picture, not blurred: large blurred letters can still be read.
// Everything inside is covered too: an open menu or dialog is drawn on top of the page, outside its parent's opacity.
// The mark is inherited, so it also reaches what sits inside components. The ids that match nothing outrank the page's own rules.
// The plain selector is there for `::before` and the like, which `:is()` ignores.
// One rule per selector, because in a shared rule a single bad selector would switch all of them off.
const BLANK = 'opacity:0!important;transition:none!important;animation:none!important';
export const cover = (hide) => [
  ...hide.flatMap((selector) => [selector, `:is(${selector},#_#_#_)`]).map((it) => `${it}{--take-hidden:1!important;${BLANK}}`),
  `@container style(--take-hidden:1){:is(*,#_#_#_){${BLANK}}}`,
].join('\n');

export async function film(project, { name, url, steps, hide = [], login, workers = false, width = 1600, height = 900 }) {
  if (!/^[\w-]+$/.test(name ?? '')) throw new Error('A take needs a "name" of letters, digits and dashes.');
  const dir = join(project, 'footage', name), log = join(dir, 'requests.log'), marks = {};
  rmSync(dir, { recursive: true, force: true }); // an older take may show what this one hides
  mkdirSync(dir, { recursive: true });
  writeFileSync(log, '');
  const browser = await launch(project);
  try {
    // A strict page policy would drop that rule, so it is bypassed for this session only.
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, storageState: login, serviceWorkers: 'block', bypassCSP: true });
    // Connections opened inside a worker cannot be intercepted, so pages get no workers unless the take asks for them.
    // Requests that outlive their page cannot be intercepted either, so they become ordinary ones, which end with it.
    await context.addInitScript((names) => {
      for (const name of names) delete window[name];
      const send = window.fetch, { Request, Navigator } = window;
      window.fetch = async (input, init) => (input?.keepalive || init?.keepalive ? send(new Request(input, init), { keepalive: false }) : send(input, init));
      // Not through window.fetch: a page may have wrapped it to report by beacon.
      Navigator.prototype.sendBeacon = (url, body) => { send(url, { method: 'POST', body, mode: 'no-cors', credentials: 'include' }).catch(() => {}); return true; };
    }, ['SharedWorker', 'WebTransport', 'WebSocketStream', 'RTCPeerConnection', 'fetchLater', ...(workers ? [] : ['Worker'])]);
    // The rule is in each page before anything is drawn, and stays last when a page or component sets its own styles.
    // The screenshot adds it again, for roots that come ready-made in the HTML.
    await context.addInitScript((css) => {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(css);
      for (const kind of [Document, ShadowRoot]) {
        const own = Object.getOwnPropertyDescriptor(kind.prototype, 'adoptedStyleSheets') ?? Object.getOwnPropertyDescriptor(Document.prototype, 'adoptedStyleSheets');
        const ours = (root) => (root.ownerDocument ?? root) === document; // a <template> belongs to another document
        Object.defineProperty(kind.prototype, 'adoptedStyleSheets', { ...own, set(list) { own.set.call(this, ours(this) ? [...[...list].filter((s) => s !== sheet), sheet] : list); } });
      }
      document.adoptedStyleSheets = [];
      const attach = Element.prototype.attachShadow;
      Element.prototype.attachShadow = function (options) { const root = attach.call(this, options); root.adoptedStyleSheets = []; return root; };
    }, cover(hide));
    await context.route('**/*', (route) => {
      const request = route.request(), what = decide(request.method(), request.url(), request.resourceType());
      if (what === 'pass') return route.continue();
      // Origin and path only: query strings can carry tokens.
      const { origin, pathname } = new URL(request.url());
      appendFileSync(log, `${what} ${request.method()} ${origin}${pathname}\n`);
      return what === 'fake' ? route.fulfill({ status: 204, body: '' }) : route.abort();
    });
    await context.routeWebSocket(/.*/, (ws) => { appendFileSync(log, `block WS ${new URL(ws.url()).origin}\n`); });
    const page = await context.newPage();
    let moves = 0;
    page.on('framenavigated', () => { moves++; });
    page.on('dialog', (dialog) => dialog.dismiss());
    const bad = await page.evaluate((list) => list.filter((s) => { try { document.querySelector(s); const sheet = new CSSStyleSheet(); sheet.replaceSync(`${s}{}`); return sheet.cssRules.length !== 1; } catch { return true; } }), hide);
    if (bad.length) throw new Error(`"hide" takes CSS selectors. These are not: ${bad.join(', ')}`);
    await page.goto(url, { waitUntil: 'load' });

    const times = [], began = Date.now(), style = cover(hide);
    let rolling = true, broke = null, missed = 0, slowest = 0;
    const camera = (async () => {
      while (rolling) {
        const start = Date.now(), at = (start - began) / 1000, before = moves;
        try {
          // A page change can leave this waiting for nothing, so it gives up soon and then allows more time.
          const picture = await page.screenshot({ type: 'jpeg', quality: 92, style, timeout: Math.max(500, 4 * slowest) * 2 ** missed });
          slowest = Math.max(slowest, Date.now() - start);
          missed = 0;
          if (moves !== before) continue; // the page changed under the picture, so the rule may have come too late
          writeFileSync(join(dir, `${String(times.length).padStart(5, '0')}.jpg`), picture);
          times.push(at);
        } catch (error) { if (++missed > 5) { broke = error; return; } } // a page change interrupts the picture: take it again
      }
    })();
    try { await steps(page, (label) => { marks[label] = (Date.now() - began) / 1000; }); }
    finally { rolling = false; await camera; }
    if (broke) throw broke;
    if (!times.length) throw new Error('No frame was taken: the page never stood still. Add a pause to the steps.');
    writeFileSync(join(dir, 'take.json'), JSON.stringify({ width, height, times, marks }));
    return { dir, log, marks, frames: times.length };
  } finally { await browser.close(); }
}

if (started(import.meta.url)) {
  const [project, take] = process.argv.slice(2);
  if (!take) { console.error('Usage: node capture.mjs <project> <take.mjs>'); process.exit(1); }
  const { dir, log, frames } = await film(resolve(project), (await import(pathToFileURL(resolve(take)))).default);
  console.log(`${frames} frames in ${dir}\nStopped requests: ${log}`);
}
