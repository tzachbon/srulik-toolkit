// Graph contract: node output files, attachments, the run index and the live view's /nodes route. Local fakes only.
'use strict';
const { assert, writeFileSync, readFileSync, join, http, temp, mod, log, CLI, spawnSync } = require('./graph-fixtures.js');
const { existsSync, mkdirSync, readdirSync, rmSync, symlinkSync } = require('node:fs');
const { once } = require('node:events');
const { spawn } = require('node:child_process');
const { setTimeout: delay } = require('node:timers/promises');
const net = require('node:net');

const get = (port, path, host = `127.0.0.1:${port}`, headers = {}) => new Promise((ok, bad) => http.get({ host: '127.0.0.1', port, path, headers: { ...headers, host }, timeout: 2000, agent: false },
  res => { let body = ''; res.on('data', c => { body += c; }); res.on('end', () => ok({ status: res.statusCode, id: res.headers['x-graph-view'], type: res.headers['content-type'], sniff: res.headers['x-content-type-options'], body })); })
  .on('timeout', function () { this.destroy(new Error('no response within 2 s')); }).on('error', bad));

module.exports = {
  // node output files and attachments
  C35() {
    const { check } = mod('spec.js'); const { next, done, exec } = mod('run.js');
    const dir = temp('graph-');
    const spec = check({ name: 'g', limits: { max_agents: 4 }, nodes: { r: { agent: 'r {item}', for_each: ['bugs'], out: ['findings'] } } });
    next(spec, dir);
    const bad = (attachments, re) => assert.throws(() => done(spec, dir, { node: 'r', index: 0, output: { findings: [] }, attachments, model: 'm' }), re);
    bad([{ name: '../x', text: 'a' }], /r#0: attachment name "\.\.\/x" is invalid/);
    bad([{ name: '.hidden', text: 'a' }], /r#0: attachment name "\.hidden" is invalid/);
    bad(Array.from({ length: 11 }, (_, i) => ({ name: `a${i}`, text: '' })), /r#0: attachments must be a list of at most 10 \{name, text\}/);
    bad([{ name: 'big.txt', text: 'x'.repeat(1024 * 1024 + 1) }], /r#0: attachment "big\.txt" is over 1 MB/);
    bad([{ name: 'n.md', text: 3 }], /r#0: attachments must be a list of at most 10 \{name, text\}/);
    assert.equal(log(dir).some(e => e.type === 'result'), false, 'a rejected attachment records no result, so the instance stays retryable');
    // the index becomes part of a file path, so only an admitted instance may report
    const victim = join(dir, '..', `victim-${process.pid}.md`);
    for (const index of [`0/../../../victim-${process.pid}`, 1, -1, 0.5])
      assert.throws(() => done(spec, dir, { node: 'r', index, output: { findings: [] } }), /r#.*: no such instance/, `index ${index} is refused`);
    assert.ok(!existsSync(victim), 'nothing is written outside the run directory');
    done(spec, dir, { node: 'r', index: 0, output: { findings: [{ title: 'Lock leak' }, { title: 'Off by one' }] }, model: 'opus',
      attachments: [{ name: 'notes.md', text: '# How I reviewed' }] });
    const res = log(dir).find(e => e.type === 'result');
    assert.equal(res.file, join(dir, 'nodes', 'r-0.md'), 'the result names its absolute output file');
    assert.equal(res.summary, 'findings: 2');
    assert.deepEqual(res.attachments, ['notes.md'], 'the log keeps attachment names, not their text');
    const body = readFileSync(res.file, 'utf8');
    assert.match(body, /^# r#0\nitem: bugs\nmodel: opus\n\n```json\n/, 'the file starts with the node, item and model');
    assert.match(body, /"title": "Lock leak"/, 'a JSON output is pretty-printed');
    assert.equal(readFileSync(join(dir, 'nodes', 'r-0', 'notes.md'), 'utf8'), '# How I reviewed');
    // a command node gets its file through exec
    const d2 = temp('graph-');
    const cmd = check({ name: 'c', limits: { max_agents: 1 }, nodes: { f: { run: [process.execPath, '-e', 'process.stdout.write("diff --git a b\\nline 2")'] } } });
    next(cmd, d2); exec(cmd, d2, 'f');
    assert.equal(readFileSync(join(d2, 'nodes', 'f-0.md'), 'utf8'), '# f#0\n\ndiff --git a b\nline 2', 'a text output is written verbatim, with no item line for a single instance');
    assert.equal(log(d2).find(e => e.type === 'result').summary, 'text: diff --git a b');
    const mixed = require('../plugins/srulik-toolkit/scripts/graph/nodes.js').writeNodeFiles(d2, 'm', 0, null, null, { text: 'short', findings: [{ id: 7 }] }, []);
    assert.match(readFileSync(mixed, 'utf8'), /short\n\n```json\n[\s\S]*"findings"[\s\S]*"id": 7/, 'text plus other fields keeps the other fields in the file');
  },

  // needs: gives paths and summaries, agent tasks get the run index, and the index tracks every state
  C36() {
    const { check } = mod('spec.js'); const { next, done } = mod('run.js');
    const dir = temp('graph-');
    const spec = check({ name: 'g', limits: { max_agents: 8 }, nodes: {
      review: { agent: 'r {item}', for_each: ['bugs', 'perf', 'sec'], out: ['findings'] },
      verify: { agent: 'v {item}', for_each: '${review.findings}', out: ['confirmed'], gate: 'confirmed == true' },
      report: { agent: 'p', needs: ['verify'] }, other: { agent: 'o', needs: ['report'] } } });
    const tasks = next(spec, dir);
    assert.equal(tasks[0].graph, join(dir, 'nodes', 'index.md'), 'every agent task carries the run index path');
    const index = () => readFileSync(join(dir, 'nodes', 'index.md'), 'utf8');
    assert.match(index(), /\| review#0 \| bugs \| running \|/);
    assert.match(index(), /\| verify \| \| not started \|/);
    done(spec, dir, { node: 'review', index: 0, output: { findings: [{ id: 1 }, { id: 2 }] }, model: 'm0' });
    done(spec, dir, { node: 'review', index: 1, attempt: 1, failed: 'crashed' });
    done(spec, dir, { node: 'review', index: 2, attempt: 1, failed: 'crashed', final: true });
    assert.match(index(), /\| review#0 \| bugs \| done \| m0 \| findings: 2 \| nodes\/review-0\.md \|/);
    assert.match(index(), /\| review#1 \| perf \| retrying \(attempt 2\) \|/);
    assert.match(index(), /\| review#2 \| sec \| failed \|.*crashed/);
    next(spec, dir); // re-dispatch perf
    done(spec, dir, { node: 'review', index: 1, attempt: 2, output: { findings: [] }, model: 'm1' });
    next(spec, dir);
    done(spec, dir, { node: 'verify', index: 0, output: { confirmed: true }, model: 'v', attachments: [{ name: 'repro.js', text: 'x' }] });
    done(spec, dir, { node: 'verify', index: 1, output: { confirmed: false }, model: 'v' });
    assert.match(index(), /\| verify#0 \| \{"id":1\} \| done \| v \| confirmed: true \| nodes\/verify-0\.md \+ repro\.js \|/);
    assert.match(index(), /\| verify#1 \| \{"id":2\} \| dropped \|/);
    const [rep] = next(spec, dir);
    assert.deepEqual(rep.input.verify, [{ index: 0, item: { id: 1 }, file: join(dir, 'nodes', 'verify-0.md'), summary: 'confirmed: true' }],
      'needs: gives each survivor\'s file and summary, not its output');
    assert.match(index(), /\| report#0 \| \| running \|/);
    assert.match(index(), /\| other \| \| not started \|/);
    // a failing index write never breaks the state transition
    rmSync(join(dir, 'nodes', 'index.md')); mkdirSync(join(dir, 'nodes', 'index.md'));
    done(spec, dir, { node: 'report', output: {}, model: 'p' });
    assert.ok(log(dir).some(e => e.type === 'result' && e.node === 'report'), 'the event is recorded although the index could not be replaced');
    assert.deepEqual(readdirSync(join(dir, 'nodes')).filter(f => f.endsWith('.tmp')), [], 'no temp file is left behind');
    rmSync(join(dir, 'nodes', 'index.md'), { recursive: true });
    // the CLI's direct appends (pick, end) refresh the index too
    const { refreshIndex } = mod('run.js');
    refreshIndex(dir);
    assert.match(index(), /\| report#0 \| \| done \|/);
    const blocked = temp('graph-');
    const bspec = check({ name: 'b', limits: { max_agents: 2 }, nodes: { a: { agent: 'a' }, b: { agent: 'b', needs: ['a'] } } });
    next(bspec, blocked); done(bspec, blocked, { node: 'a', attempt: 1, failed: 'x', final: true });
    assert.match(readFileSync(join(blocked, 'nodes', 'index.md'), 'utf8'), /\| b \| \| blocked by a \|/);
    // apply holds no run lock, so a done landing while it runs must still show in the index it leaves behind
    const { apply } = mod('run.js');
    const d6 = temp('graph-');
    const wspec = check({ name: 'w', limits: { max_agents: 2 }, writes: { note: { max: 1, run: [process.execPath, '-e', '0', '${file}'] } },
      nodes: { s: { agent: 's', out: ['body'], write: 'note' }, o: { agent: 'o' } } });
    next(wspec, d6); done(wspec, d6, { node: 's', output: { body: 'b' }, model: 'm' });
    apply(wspec, d6, 'note#1', () => { done(wspec, d6, { node: 'o', output: {}, model: 'm' }); return { status: 0 }; });
    assert.match(readFileSync(join(d6, 'nodes', 'index.md'), 'utf8'), /\| o#0 \| \| done \|/, 'the index keeps a result recorded during apply');
    // in: still delivers the named field inline
    const d5 = temp('graph-');
    const withIn = check({ name: 'i', limits: { max_agents: 2 }, nodes: { p: { agent: 'p', out: ['text'] }, r: { agent: 'r', in: '${p.text}' } } });
    next(withIn, d5); done(withIn, d5, { node: 'p', output: { text: 'DIFF' }, model: 'm' });
    assert.deepEqual(next(withIn, d5)[0].input, { p: { text: 'DIFF' } });
  },

  // node names are safe file names
  C37() {
    const { check } = mod('spec.js');
    const base = { name: 'g', limits: { max_agents: 2 } };
    assert.throws(() => check({ ...base, nodes: { Bad: { agent: 'x' } } }), /Bad: node name must match \[a-z0-9_-\]\+/);
    assert.throws(() => check({ ...base, nodes: { 'a.b': { agent: 'x' } } }), /a\.b: node name must match \[a-z0-9_-\]\+/);
    assert.ok(check({ ...base, nodes: { 'fetch_2-x': { agent: 'x' } } }));
  },

  // the view serves node files read-only, and nothing outside nodes/
  async C38() {
    const { serve } = mod('view.js');
    const dir = temp('view-');
    mkdirSync(join(dir, 'nodes', 'r-0'), { recursive: true });
    writeFileSync(join(dir, 'run.jsonl'), '{"type":"spec"}\n');
    writeFileSync(join(dir, 'nodes', 'index.md'), '# index');
    writeFileSync(join(dir, 'nodes', 'r-0.md'), '<script>x</script>');
    writeFileSync(join(dir, 'nodes', 'r-0', 'notes.md'), 'notes');
    const outside = join(temp('outside-'), 'secret.txt'); writeFileSync(outside, 'secret');
    let linked = true;
    try { symlinkSync(outside, join(dir, 'nodes', 'r-0', 'link.txt')); } catch { linked = false; } // Windows without symlink rights
    const server = await serve(dir, 0);
    const { port } = server.address();
    try {
      for (const [path, body] of [['/nodes/index.md', '# index'], ['/nodes/r-0.md', '<script>x</script>'], ['/nodes/r-0/notes.md', 'notes']]) {
        const r = await get(port, path);
        assert.equal(r.status, 200, path); assert.equal(r.body, body, path);
        assert.equal(r.type, 'text/plain; charset=utf-8', `${path} is plain text, so markup never runs`);
        assert.equal(r.sniff, 'nosniff', path);
      }
      for (const path of ['/nodes/../run.jsonl', '/nodes/r-0/../../run.jsonl', '/nodes/%2e%2e/run.jsonl', '/nodes/r-0/%2e%2e%2f%2e%2e%2frun.jsonl', '/nodes/missing-0.md', '/nodes/r-0/', '/nodes/R-0.md'])
        assert.equal((await get(port, path)).status, 404, `${path} is refused`);
      if (linked) assert.equal((await get(port, '/nodes/r-0/link.txt')).status, 404, 'a symlink leading outside nodes/ is refused');
      assert.equal((await get(port, '/nodes/r-0.md', 'evil.example')).status, 403, 'the Host check still runs first');
    } finally { server.close(); }

    const child = spawn(process.execPath, [CLI, 'view', dir, '--port', '0', '--host', '::1'], { windowsHide: true });
    const closed = once(child, 'close');
    try {
      const [line] = await once(child.stdout, 'data', { signal: AbortSignal.timeout(5000) });
      assert.match(String(line), /^http:\/\/\[::1\]:[1-9]\d*\/\n$/);
      const res = await new Promise((ok, bad) => http.get(String(line).trim(), { signal: AbortSignal.timeout(2000) }, ok).on('error', bad));
      res.resume();
      assert.equal(res.statusCode, 200);
      assert.match(res.headers['content-security-policy'], /default-src 'self'/);
      assert.equal(child.exitCode, null, 'the foreground CLI remains attached');
    } finally { child.kill(); await closed; }
  },

  // the page: no markup injection, a remembered theme and layout, reduced motion
  C39() {
    const { PAGE } = mod('view.js');
    assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write/.test(PAGE), 'the page writes values with textContent only');
    assert.match(PAGE, /get\('graph-theme'\)/, 'the theme choice is remembered');
    assert.match(PAGE, /try \{ return localStorage\.getItem\(k\); \} catch/, 'blocked storage falls back to the defaults instead of stopping the page');
    assert.match(PAGE, /if \(!list\.length && !run\.capSkipped\[node\]\) return/, 'a fan-out skipped by max_agents shows its skipped card, not "no items"');
    assert.match(PAGE, /const run = \{ spec: null, admitted: map\(\), inst: map\(\), blocked: map\(\), capSkipped: map\(\)/, 'node-keyed page state has no prototype');
    assert.match(PAGE, /const map = \(\) => Object\.create\(null\)/);
    assert.match(PAGE, /matchMedia\('\(prefers-color-scheme: dark\)'\)/, 'without a choice, the theme follows the system');
    assert.match(PAGE, /get\('graph-layout'\)/, 'the layout choice is remembered');
    assert.match(PAGE, /\|\| 'down'/, 'top-down is the default layout');
    assert.match(PAGE, /@media \(prefers-reduced-motion: ?reduce\)/, 'animation stops under reduced motion');
    assert.match(PAGE, /getText\(`nodes\/\$\{i\.node\}-/, 'attachments are fetched from /nodes');
    assert.match(PAGE, /getText\('nodes\/index\.md'\)/, 'the run index is fetched from /nodes');
    assert.match(PAGE, /case 'result':[^\n]*\n[^\n]*error: undefined|case 'result':[^\n]*error: undefined/, 'a successful retry clears the earlier attempt\'s error');

    // the readable output: run the page's renderer against a minimal DOM and read back the text tree
    const node = tag => ({ tag, kids: [], attrs: {}, set textContent(t) { this.kids = [String(t)]; }, append(...k) { for (const c of k) this.kids.push(...(c && c.frag ? c.kids : [c])); },
      setAttribute(k, v) { this.attrs[k] = v; } });
    const document = { createElement: node, createDocumentFragment: () => Object.assign(node('#'), { frag: true }) };
    const el = (tag, cls, text) => { const e = node(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    const src = readFileSync(join(__dirname, '..', 'plugins', 'srulik-toolkit', 'scripts', 'graph', 'render.js'), 'utf8');
    assert.ok(PAGE.includes(src), 'the page inlines the renderer');
    const { readable, markdown } = require('node:vm').runInNewContext(`${src}; ({ readable, markdown })`, { document, el });
    const tree = n => typeof n === 'string' ? n : n.tag + (n.attrs.href ? `[${n.attrs.href}]` : '') + '(' + n.kids.map(tree).join(',') + ')';
    assert.equal(tree(readable('{"ready":true,"questions":[],"notes":"PASS\\n\\n- **one** `x`"}')),
      '#(dl(dt(ready),dd(span(true)),dt(questions),dd(span(none)),dt(notes),dd(div(p(PASS),ul(li(strong(one), ,code(x)))))),details(summary(Raw),pre({"ready":true,"questions":[],"notes":"PASS\\n\\n- **one** `x`"})))',
      'JSON becomes labelled rows, and a multi-line string inside it renders as Markdown');
    assert.equal(tree(markdown('# T\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n```\n<b>x</b>\n```\n[l](javascript:alert(1)) [ok](https://e.x)')),
      'div(h4(T),div(table(tr(th(a),th(b)),tr(td(1),td(2)))),pre(<b>x</b>),p([l](javascript:alert(1)) ,a[https://e.x](ok)))',
      'Markdown renders headings, tables and fences as text nodes; only http(s) links become links');
    assert.equal(tree(markdown('| a | b |\n|---|---|\n| x \\| y | 2 |')), 'div(div(table(tr(th(a),th(b)),tr(td(x | y),td(2)))))',
      'an escaped pipe from the run index stays inside its cell');
    assert.equal(tree(markdown('````\n```js\nx\n```\n````\nafter')), 'div(pre(```js\nx\n```),p(after))', 'a fence closes only on a matching marker at least as long, with nothing after it');
    assert.match(tree(readable({ notes: '**Important** see `x`' })), /dd\(span\(strong\(Important\), see ,code\(x\)\)\)/, 'a short JSON string still renders inline Markdown');
    assert.equal(tree(markdown('``a`b`` and ```c```')), 'div(p(code(a`b), and ,code(c)))', 'a code span closes only on a backtick run of the same length');
    assert.match(tree(readable({ notes: '# Important' })), /dd\(div\(h4\(Important\)\)\)/, 'a short JSON string that starts a Markdown block renders as that block');
    assert.match(tree(readable({ id: '#42', n: '-1' })), /dd\(span\(#42\)\).*dd\(span\(-1\)\)/, 'short values that only look like markers stay plain');
    for (const [md, want] of [['----', 'div(hr())'], ['- - - -', 'div(hr())'], ['| flag | desc |\n| --all | run all |', 'div(p(| flag | desc |),p(| --all | run all |))'],
      ['```foo```\nnext', 'div(p(code(foo),br(),next))']]) assert.equal(tree(markdown(md)), want, `review r1: ${JSON.stringify(md)}`);
    for (const bad of ['['.repeat(50000), '**a'.repeat(5000), '*a'.repeat(30000), '`'.repeat(50000), '_a'.repeat(30000)]) {
      const t = Date.now(); markdown(bad); assert.ok(Date.now() - t < 250, `inline parsing stays linear on ${JSON.stringify(bad.slice(0, 6))}…`);
    }
    const big = readable(JSON.stringify(Array(5000).fill(0))).kids[0];
    assert.equal(big.kids.length, 201, 'a long list renders its first 200 entries and a note; Raw keeps the rest');
    assert.match(tree(big.kids[200]), /4800 more/);
    for (const [name, md] of [['a heading of many #', '# ' + '#'.repeat(40000) + 'a'], ['a long indented line after a table row', '| head |\n' + ' '.repeat(40000) + 'x'], ['a long backtick run with a later backtick', '`'.repeat(30000) + 'a'.repeat(30000) + '`'],
      ['many brackets sharing one failing link', ('['.repeat(499) + 'a](http://' + 'a'.repeat(2040) + ' ').repeat(100)],
      ['descending unmatched backtick runs', 'x ' + Array.from({ length: 800 }, (_, i) => '`'.repeat(800 - i) + 'x').join(' ')]]) {
      const t = Date.now(); markdown(md); assert.ok(Date.now() - t < 250, `${name} stays linear`);
    }
    assert.equal(tree(markdown('| a | b |\n| :-- | --: |\n| 1 | 2 |')), 'div(div(table(tr(th(a),th(b)),tr(td(1),td(2)))))', 'aligned separators still make a table');
    assert.match(tree(markdown('>'.repeat(5500) + ' deep')), /deep/, 'deeply nested quotes render instead of overflowing the stack');
    assert.match(tree(readable('['.repeat(5000) + '1' + ']'.repeat(5000))), /nested too deep/, 'deeply nested JSON stops at a depth limit; Raw keeps the text');
    assert.match(tree(readable('{"id":9007199254740993}')), /pre\(\{"id":9007199254740993\}\)/, 'Raw keeps the original text, not a lossy re-serialization');

    // Drive the page through its event stream and resize handler, without a browser.
    const ids = {}, listeners = {}, stream = {};
    const element = tag => Object.assign(node(tag), { style: {}, classList: { add() {} }, getBoundingClientRect: () => ({}),
      replaceChildren(...kids) { this.kids = kids; } });
    Object.assign(document, { getElementById: id => ids[id] ??= element(id), createElement: element, createElementNS: (_, tag) => element(tag),
      createTextNode: String, documentElement: { dataset: {} }, querySelectorAll: () => [] });
    require('node:vm').runInNewContext(PAGE.split('<script>')[1].split('</script>')[0], {
      document, EventSource: function () { return stream; }, addEventListener: (name, fn) => { listeners[name] = fn; },
      requestAnimationFrame: fn => fn(), setInterval() {}, matchMedia: () => ({ addEventListener() {} }),
    });
    const send = event => stream.onmessage({ data: JSON.stringify(event) });
    const short = 'x'.repeat(80), long = short + 'y', request = '<b>first</b>\r\n<script>second</script>';
    const spec = { type: 'spec', name: 'demo', t: 1, nodes: [], edges: {}, inputs: { short, long, request, count: 3 } };
    send(spec);
    assert.equal(tree(ids.title), 'title(demo)', 'full requests stay out of the heading');
    const [plain, a, b, count] = ids.inputs.kids;
    assert.equal(tree(plain), `span(short=${short})`);
    assert.equal(tree(count), 'span(count=3)');
    for (const [item, summary, full] of [[a, `long=${short}…`, long], [b, 'request=<b>first</b>…', request]]) {
      assert.equal(tree(item), `details(summary(${summary}),div(${full}))`);
      assert.equal(item.kids[0].title, full);
      assert.ok(!item.open);
    }
    b.open = true;
    send({ type: 'end', t: 2, state: 'done' });
    listeners.resize();
    assert.equal(ids.inputs.kids[2], b, 'the open disclosure survives events and resize');
    assert.ok(b.open && !a.open);
    // CodeRabbit: an EventSource reconnect replays the same spec; the open input stays open
    send(spec);
    assert.equal(ids.inputs.kids[2], b, 'a replayed spec keeps the open disclosure');
    send({ ...spec, inputs: { request: 'another run' } });
    assert.equal(tree(ids.inputs.kids[0]), 'span(request=another run)', 'a different spec still rebuilds the inputs');
  },

  // Detached views outlive the launcher. Track even unpublished children for cleanup on assertion failure.
  async C72() {
    const host = '127.0.0.1', state = temp('view-state-'), dir = temp('view-');
    const socket = net.createServer().listen(0, host);
    await once(socket, 'listening');
    const { port } = socket.address(), url = `http://${host}:${port}/`;
    await new Promise(resolve => socket.close(resolve));
    const file = join(state, `view-${port}.json`), lock = join(state, `view-${port}.lock`);
    const record = () => JSON.parse(readFileSync(file, 'utf8'));
    const preload = join(state, 'track children.cjs'), pids = join(state, 'pids');
    const track = `if (process.env.GRAPH_VIEW_ID) require('node:fs').appendFileSync(${JSON.stringify(pids)}, process.pid + '\\n');`;
    writeFileSync(preload, track + "\nif (process.env.GRAPH_VIEW_ID) console.error('view started');");
    const env = { ...process.env, PLUGIN_DATA: state, NODE_OPTIONS: `--require "${preload.replaceAll('\\', '/')}"` };
    delete env.GRAPH_VIEW_ID;
    const children = () => existsSync(pids) ? readFileSync(pids, 'utf8').trim().split('\n').map(Number) : [];
    // A detached child that exits becomes a zombie where PID 1 does not reap orphans (some Linux containers);
    // signal 0 still succeeds on it, so read its state from /proc when there is one. A leader whose other threads
    // still run also shows Z while it holds its socket, so only a single-threaded zombie has finished.
    const zombie = pid => {
      try { return /^State:\s+Z[\s\S]*^Threads:\s+1$/m.test(readFileSync(`/proc/${pid}/status`, 'utf8')); } catch { return false; }
    };
    const alive = pid => { try { process.kill(pid, 0); return !zombie(pid); } catch (e) { if (e.code === 'ESRCH') return false; throw e; } };
    const stopped = async pid => {
      for (let i = 0; i < 100 && alive(pid); i++) await delay(20);
      assert.ok(!alive(pid), `child ${pid} still running`);
    };
    const { proof } = mod('view.js');
    const serves = async id => {
      const challenge = Math.random().toString(36);
      return (await get(port, '/', undefined, { 'x-graph-view-challenge': challenge })).id === proof(id, challenge);
    };
    const caller = temp('view-caller-');
    const cli = (...args) => spawnSync(process.execPath, [CLI, 'view', dir, '--host', host, '--detach', ...args],
      { encoding: 'utf8', env, timeout: 10000, windowsHide: true, cwd: caller });
    mkdirSync(join(dir, 'nodes'));
    writeFileSync(join(dir, 'nodes', 'index.md'), 'A');
    try {
      // On Windows, terminate the launcher's job before checking that the same view still serves and signs.
      const result = process.platform === 'win32'
        ? spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', readFileSync(join(__dirname, 'view-job.ps1'), 'utf8')],
          { cwd: caller, windowsHide: true, encoding: 'utf8', timeout: 20000,
            env: { ...env, TEST_NODE: process.execPath, TEST_ARGV: JSON.stringify([process.execPath, CLI, 'view', dir, '--host', host, '--detach', '--port', String(port)]) } })
        : cli('--port', String(port));
      assert.equal(result.status, 0, result.stderr);
      assert.equal(result.stdout, url + '\n');
      // The long-lived view must not hold the caller's directory open (Windows refuses to remove it then).
      rmSync(caller, { recursive: true });
      mkdirSync(caller);
      const a = record(), page = await get(port, '/');
      assert.equal(page.status, 200);
      assert.equal(page.id, undefined, 'the secret never goes to a client');
      assert.match(a.id, /^[0-9a-f-]{36}$/);
      assert.deepEqual(a, { pid: children()[0], host, id: a.id });
      assert.match(readFileSync(join(dir, 'view.log'), 'utf8'), /view started/);
      assert.ok(await serves(a.id));
      assert.equal((await get(port, '/nodes/index.md')).body, 'A');
      assert.ok(!existsSync(lock));

      if (process.platform === 'win32') {
        // Simulate a slow WMI start without sleeping. A late launcher must not replace a working view.
        writeFileSync(preload, track + "\nif (process.env.GRAPH_LAUNCH) { const now = Date.now; Date.now = () => now() + 60000; }");
        const late = cli('--port', String(port));
        writeFileSync(preload, track);
        assert.equal(late.status, 1, late.stderr);
        assert.match(late.stderr, /timed out/);
        assert.ok(await serves(a.id));
      }

      const { detach } = mod('detach.js');
      const options = { dir, host, port, env, timeoutMs: 2000 };
      const invalid = join(dir, 'invalid');
      for (const bad of [undefined, 0, -1, 0.5, 'x', 65536])
        await assert.rejects(detach({ ...options, dir: invalid, port: bad, timeoutMs: 200 }), /--port.*1.*65535/);
      assert.ok(!existsSync(invalid), 'invalid ports have no side effects');
      for (const args of [[], ['--port', '0'], ['--port', '1e3'], ['--port', '1', '--port', '2'], ['--detach'], ['--host', host]]) {
        const bad = cli(...args);
        assert.equal(bad.status, 1);
        assert.equal(bad.stdout, '');
        assert.match(bad.stderr, /--port/);
      }
      await assert.rejects(detach({ ...options, host: 'localhost' }), /--host/);
      assert.deepEqual(record(), a);
      assert.deepEqual(children(), [a.pid]);

      const other = temp('view-');
      mkdirSync(join(other, 'nodes'));
      writeFileSync(join(other, 'nodes', 'index.md'), 'B');
      assert.equal(await detach({ ...options, dir: other }), url);
      await stopped(a.pid);
      const b = record();
      assert.notEqual(b.id, a.id);
      assert.ok(await serves(b.id));
      assert.equal((await get(port, '/nodes/index.md')).body, 'B');
      process.kill(b.pid);
      await stopped(b.pid);
      rmSync(file);

      const race = await Promise.allSettled([detach(options), detach(options)]);
      assert.deepEqual(race.map(r => r.status).sort(), ['fulfilled', 'rejected']);
      assert.match(race.find(r => r.reason).reason.message, new RegExp(`busy.*${port}|${port}.*busy`));
      const winner = record();
      assert.deepEqual(children().filter(alive), [winner.pid]);
      assert.ok(await serves(winner.id));
      process.kill(winner.pid);
      await stopped(winner.pid);

      const fails = async (cause, overrides = {}) => {
        // Only this call's children: an earlier child's PID may already belong to an unrelated process.
        const args = { ...options, ...overrides }, start = Date.now(), before = children().length;
        await assert.rejects(detach(args), error => {
          assert.ok(error instanceof Error && error.message.includes(String(args.port)) && error.message.includes('view.log'));
          assert.match(error.message, cause);
          return true;
        });
        assert.ok(Date.now() - start < args.timeoutMs + 1000, 'failure is bounded');
        assert.ok(!existsSync(join(state, `view-${args.port}.lock`)));
        assert.deepEqual(children().slice(before).filter(alive), [], 'no child left after failure');
      };
      rmSync(file);
      writeFileSync(preload, track + '\nprocess.exit(17);');
      await fails(/exit.*17/);
      assert.equal(children().length, 4, 'the child ran its preload');
      const receipt = join(state, 'GET');
      const signed = secret => `require(${JSON.stringify(join(__dirname, '..', 'plugins', 'srulik-toolkit', 'scripts', 'graph', 'view.js'))})` +
        `.proof(${secret}, req.headers['x-graph-view-challenge'])`;
      for (const [status, cause, id] of [[503, /HTTP 503/, signed('process.env.GRAPH_VIEW_ID')], [200, /view marker/, signed("'not-this-view'")],
        [200, /view marker/, 'process.env.GRAPH_VIEW_ID'], [0, /timed out/, 'undefined']]) {
        writeFileSync(preload, track + `
          const http = require('node:http'), create = http.createServer;
          http.createServer = handler => create((req, res) => {
            if (req.method !== 'GET' || req.url !== '/') return handler(req, res);
            require('node:fs').writeFileSync(${JSON.stringify(receipt)}, req.headers.host);
            if (${status}) res.writeHead(${status}, { 'x-graph-view': ${id} }).end();
          });`);
        await fails(cause, { timeoutMs: 1200 });
        assert.equal(readFileSync(receipt, 'utf8'), `${host}:${port}`);
        rmSync(receipt);
      }
      writeFileSync(preload, track);
      const tmp = `${file}.${process.pid}.tmp`;
      mkdirSync(tmp);
      await fails(/EISDIR|EPERM|directory/i);
      rmSync(tmp, { recursive: true });
      assert.ok(!existsSync(file));
      if (process.platform === 'win32') {
        // Block the helper’s reply file after WMI starts, while leaving the view record writable.
        writeFileSync(preload, track + "\nif (process.env.GRAPH_LAUNCH) require('node:fs').mkdirSync(JSON.parse(process.env.GRAPH_LAUNCH).reply);");
        const before = children().length, failed = cli('--port', String(port));
        writeFileSync(preload, track);
        assert.equal(failed.status, 1, failed.stderr);
        assert.equal(children().length, before + 1);
        await stopped(children()[before]);
        assert.ok(!existsSync(file));
      }
      assert.equal(await detach(options), url, 'clean retry after failed publication');
      const retry = record();
      // What any client of the live view can learn, even one that sends a challenge of its own choosing.
      const leaked = (await get(port, '/', undefined, { 'x-graph-view-challenge': 'chosen-by-client' })).id;
      assert.ok(leaked, 'the live view answers a challenge');
      process.kill(retry.pid);
      await stopped(retry.pid);

      const sentinel = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore', windowsHide: true });
      const saved = { ...retry, pid: sentinel.pid };
      try {
        writeFileSync(file, JSON.stringify(saved));
        assert.equal(await detach(options), url, 'a refused connection means the record is stale');
        assert.ok(alive(sentinel.pid), 'a reused PID survives');
        const fresh = record();
        process.kill(fresh.pid);
        await stopped(fresh.pid);
        await delay(50);
        await assert.rejects(get(port, '/'), { code: 'ECONNREFUSED' });
        rmSync(file);

        const foreign = http.createServer((req, res) => res.writeHead(200, { 'x-graph-view': leaked }).end('foreign'));
        await once(foreign.listen(port, host), 'listening');
        try {
          await fails(/unrecorded/);
          writeFileSync(file, JSON.stringify(saved));
          try { await fails(/marker mismatch/); }
          finally { assert.ok(alive(sentinel.pid), 'a wrong marker never authorizes a signal'); }
          assert.equal((await get(port, '/')).body, 'foreign');
          writeFileSync(file, JSON.stringify({ ...saved, host: '::1' }));
          await fails(/unrecorded/);
        } finally { await new Promise(resolve => foreign.close(resolve)); }

        let accepted;
        const silent = net.createServer(socket => { accepted = socket; socket.resume(); });
        await once(silent.listen(0, host), 'listening');
        try {
          const silentPort = silent.address().port;
          writeFileSync(join(state, `view-${silentPort}.json`), JSON.stringify(saved));
          await fails(/timed out/, { port: silentPort, timeoutMs: 250 });
          assert.ok(accepted, 'the recorded listener accepted the probe');
          assert.ok(alive(sentinel.pid));
        } finally { accepted?.destroy(); silent.close(); }

        // The recorded address left this machine (Tailscale down or its IP changed). Its view may still run, bound to
        // that address: refuse rather than orphan it. Once its process is gone, the record is stale.
        const lost = JSON.stringify({ ...saved, host: '10.255.254.253' });
        writeFileSync(file, lost);
        await fails(/may still run/);
        assert.ok(alive(sentinel.pid), 'a lost address never authorizes a signal');
        assert.equal(readFileSync(file, 'utf8'), lost, 'the record of a possibly running view is kept');
        writeFileSync(file, JSON.stringify({ ...saved, pid: a.pid, host: '10.255.254.253' }));
        assert.equal(await detach({ ...options, timeoutMs: 1500 }), url, 'a lost address whose process exited is stale');
        assert.ok(alive(sentinel.pid), 'a stale record never authorizes a signal');
        const moved = record();
        assert.equal(moved.host, host);
        process.kill(moved.pid);
        await stopped(moved.pid);
      } finally {
        if (alive(sentinel.pid)) { sentinel.kill(); await stopped(sentinel.pid); }
      }

      // Codex bot: loopback aliases such as 127.0.0.2 bind but are not listed as interfaces; still replaceable.
      // macOS has only 127.0.0.1 configured, so the alias is exercised where it binds.
      const alias = '127.0.0.2';
      const bindable = await new Promise(ok => { const s = net.createServer().listen(0, alias, () => s.close(() => ok(true))).on('error', () => ok(false)); });
      if (bindable) {
        const aliasOptions = { ...options, host: alias }, aliasUrl = `http://${alias}:${port}/`;
        assert.equal(await detach(aliasOptions), aliasUrl);
        const first = record();
        assert.equal(await detach(aliasOptions), aliasUrl, 'a view on a loopback alias is replaced');
        await stopped(first.pid);
        const second = record();
        process.kill(second.pid);
        await stopped(second.pid);
        rmSync(file);
      }

      for (const raw of ['{', ...[{ pid: -1 }, { host: 'localhost' }, { host: 'FD00::1' }, { id: 'invalid' }].map(bad => JSON.stringify({ ...saved, ...bad }))]) {
        writeFileSync(file, raw);
        await fails(/view record/);
      }
      rmSync(file);
      mkdirSync(file);
      await fails(/cannot read view record/);
      rmSync(file, { recursive: true });

      // CodeRabbit: a dead lock owner plus an empty guard from an interrupted reclaimer must not hang startup.
      // Run in a child: a hang inside the synchronous claim would freeze this test process too.
      writeFileSync(lock, JSON.stringify({ pid: 2147483646, host: require('node:os').hostname() }));
      writeFileSync(`${lock}.reclaim`, '');
      const detachPath = join(__dirname, '..', 'plugins', 'srulik-toolkit', 'scripts', 'graph', 'detach.js');
      const stuck = spawnSync(process.execPath, ['-e', `require(${JSON.stringify(detachPath)}).detach({ ...${JSON.stringify({ dir, host, port, timeoutMs: 400 })}, env: process.env })
        .then(() => process.exit(0), e => { console.error(e.message); process.exit(3); })`], { encoding: 'utf8', env, timeout: 5000, windowsHide: true });
      assert.equal(stuck.status, 3, `bounded failure, got ${stuck.status} ${stuck.signal} ${stuck.stderr}`);
      assert.match(stuck.stderr, new RegExp(`${port}.*busy|busy.*${port}`));
      assert.match(stuck.stderr, /\.reclaim/, 'the error names the file to remove');
      assert.ok(existsSync(`${lock}.reclaim`), 'an uncertain guard is left alone');
      rmSync(`${lock}.reclaim`); rmSync(lock);
    } finally {
      for (const pid of children()) if (alive(pid)) { process.kill(pid); await stopped(pid); }
    }
  },
};
