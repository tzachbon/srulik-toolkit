# video-creation: what the skill must say, what it may contain, and that filming an app changes nothing.
# Behavior is checked by running the scripts. Needs Node and Python only, so CI needs no ffmpeg, browser or model.
import json

video_dir = skill_root / "video-creation"
video_scripts = video_dir / "scripts"
video_read = lambda path: " ".join(path.read_text(encoding="utf-8").split())
video_core = video_read(video_dir / "SKILL.md")

for token in [
    "name: video-creation",
    "Informative videos always get a voice-over",
    "For a single still or diagram, use `show-me`",
    "If no voice engine works, stop and tell the user. A silent version is not a fallback.",
    "**Every number and quote has a source.**",
    "Never draw a product screen that does not exist",
    "**Filming a real app changes nothing in it**",
    "**Only what the user may publish.**",
    "`deliver.mjs` is the only script that writes a finished video",
    "do not edit the check or its limits to get through",
    "Name at least the three weakest shots",
    "With the words covered, can a stranger tell what is happening?",
    "`stop-slop`", "`ui-ux-review`",
]:
    if token not in video_core:
        raise SystemExit(f"video-creation skill missing contract: {token!r}")
for video_name in ["craft.md", "voice.md", "footage.md"]:
    if f"references/{video_name}" not in video_core:
        raise SystemExit(f"video-creation must say when to read {video_name}")
if (video_dir / "SKILL.md").stat().st_size >= 7_000:
    raise SystemExit("video-creation core must stay under 7 KB")

# Public repo: no names from the videos the skill was tested on, no private paths, no bundled media.
video_files = [p for p in video_dir.rglob("*") if p.is_file()]
for video_path in video_files:
    video_name = video_path.relative_to(video_dir).as_posix()
    if video_path.suffix not in {".md", ".mjs", ".js", ".py", ".json", ".html", ".yaml"}:
        raise SystemExit(f"video-creation must not bundle media, fonts or binaries: {video_name}")
    video_text = video_path.read_text(encoding="utf-8")
    if re.search(r"(?i)\b(autodesk|forma|artifakt|pendo|zachbonfil)\b|[A-Z]:[\\/]Users", video_text):
        raise SystemExit(f"video-creation must not carry private or test material: {video_name}")
    if video_path.suffix == ".md" and re.search(r"t3_[a-z_]+|\bT3\b|Claude Code|\bCodex\b|\bCursor\b|\.claude/|\.codex/", video_text):
        raise SystemExit(f"video-creation text must stay host-neutral: {video_name}")
with tempfile.TemporaryDirectory() as video_tmp:
    for video_path in [*video_dir.rglob("*.mjs"), *video_dir.rglob("*.js")]:
        # Checked as .mjs, since Node reads a bare .js file as CommonJS.
        video_copy = pathlib.Path(video_tmp) / f"{video_path.stem}.mjs"
        shutil.copy(video_path, video_copy)
        subprocess.run([node, "--check", str(video_copy)], check=True, timeout=30)


def video_node(code, *args):
    """Runs an ES module that may import the skill's scripts through `at(name)`."""
    head = f"const at = (name) => {json.dumps(video_scripts.as_uri() + '/')} + name;\n"
    done = subprocess.run([node, "--input-type=module", "-e", head + code, "--", *args], capture_output=True, text=True, encoding="utf-8", timeout=120)
    if done.returncode:
        raise SystemExit(f"video-creation check could not run: {done.stderr[-1500:]}")
    return json.loads(done.stdout)


# Filming, against a stand-in browser that records what the script asks of it: only reads reach the app,
# private elements are removed from every frame, and an older take does not survive.
with tempfile.TemporaryDirectory() as video_tmp:
    video_fake = pathlib.Path(video_tmp) / "node_modules" / "playwright-core"
    video_fake.mkdir(parents=True)
    (video_fake / "index.js").write_text("""
const log = globalThis.asked = { shots: [], scripts: [] };
const page = { on: (name, fn) => { log[name] = fn; }, goto: async () => {}, evaluate: async (fn, list) => list.filter((s) => s.includes('=')),
  screenshot: async (options) => { log.shots.push(options.style); await new Promise((r) => setTimeout(r, 5)); return Buffer.from('jpg'); } };
const context = { route: async (_, fn) => { log.route = fn; }, routeWebSocket: async (_, fn) => { log.socket = fn; }, addInitScript: async (fn, arg) => { (log.runs ??= []).push(() => fn(arg)); log.scripts.push(String(fn) + JSON.stringify(arg)); }, newPage: async () => page };
exports.chromium = { launch: async () => ({ newContext: async (options) => { log.options = options; return context; }, close: async () => {} }) };
""", encoding="utf-8")
    video_old = pathlib.Path(video_tmp) / "footage" / "a" / "00099.jpg"
    video_old.parent.mkdir(parents=True)
    video_old.write_text("old")
    video_take = video_node("""
const { film } = await import(at('capture.mjs'));
const { readFileSync } = await import('node:fs');
const project = process.argv[1], take = { name: 'a', url: 'https://app.example.com', hide: ['.user', '#mail'], steps: () => new Promise((r) => setTimeout(r, 40)) };
await film(project, take);
const { route, socket, dialog, shots, scripts, options, runs } = globalThis.asked, results = {};
// Requests that outlive their page skip the filter, so the page only gets ordinary ones.
const sent = [];
globalThis.window = { fetch: async (input, init) => { sent.push([input, init, init?.keepalive ?? input?.keepalive ?? false]); }, Request: class extends Request {}, Navigator: class {}, fetchLater: 1 };
runs[0]();
// The third one comes from another frame, so it is not an instance of this page's Request.
const kept = { method: 'POST', keepalive: true };
await window.fetch('https://app.example.com/a', kept); await window.fetch(new window.Request('https://app.example.com/b', kept)); await window.fetch(new Request('https://app.example.com/c', kept)); await window.fetch('/d');
window.fetch = () => { throw new Error('a page that reports each fetch by beacon would never stop'); };
new window.Navigator().sendBeacon('/e', 'x');
results.outlive = [sent.map(([, , alive]) => alive), sent.length, 'fetchLater' in window];
const ask = (method, path, type = 'fetch') => { let got; route({ request: () => ({ method: () => method, url: () => `https://app.example.com${path}`, resourceType: () => type }), continue: () => { got = 'pass'; }, abort: () => { got = 'block'; }, fulfill: () => { got = 'fake'; } }); return got; };
results.requests = [ask('GET', '/items'), ask('head', '/items'), ask('GET', '/analytics', 'document'), ask('GET', '/api/events?month=12'), ask('GET', '/a?next=/track', 'image'), ask('GET', '/uploads/events/cover.png', 'image'), ask('POST', '/items?token=hush'), ask('put', '/items/1'), ask('PATCH', '/items/1'), ask('DELETE', '/items/1'), ask('POST', '/events', 'document'), ask('POST', '/api/events'), ask('GET', '/collect?id=1', 'image')];
let connected = false; socket({ url: () => 'wss://app.example.com/live?token=hush', connectToServer: () => { connected = true; } });
let answer = ''; dialog({ dismiss: () => { answer = 'dismiss'; }, accept: () => { answer = 'accept'; } });
const said = readFileSync(project + '/footage/a/requests.log', 'utf8');
const bad = await film(project, { ...take, name: 'b', hide: ['text=Bob'] }).then(() => 'filmed', (e) => e.message), away = await film(project, { ...take, name: '../b' }).then(() => 'filmed', () => 'refused');
console.log(JSON.stringify({ ...results, connected, answer, leaked: said.includes('hush'), styles: [...new Set(shots)], gone: ['"SharedWorker"', '"Worker"', '"WebTransport"', '"WebSocketStream"'].every((name) => scripts[0].includes(name)), early: scripts[1].includes(':is(.user,#_#_#_){--take-hidden:1') && scripts[1].includes('attachShadow'), workers: options.serviceWorkers, policy: options.bypassCSP, bad, away }));
""", video_tmp)
    if video_take["requests"] != ["pass", "pass", "pass", "pass", "pass", "pass", "block", "block", "block", "block", "block", "fake", "fake"]:
        raise SystemExit(f"video-creation capture must let only reads through: {video_take['requests']}")
    if video_take["connected"] or video_take["answer"] != "dismiss" or not video_take["gone"] or video_take["workers"] != "block":
        raise SystemExit(f"video-creation capture left another way to write: {video_take}")
    if video_take["outlive"] != [[False] * 5, 5, False]:
        raise SystemExit(f"video-creation capture must stop requests that outlive their page: {video_take['outlive']}")
    # Everything inside a private element is covered as well: open menus and dialogs are drawn outside it.
    # The plain selector is there for ::before and the like, which :is() ignores.
    video_blank = "opacity:0!important;transition:none!important;animation:none!important"
    video_covered = [f"{rule}{{--take-hidden:1!important;{video_blank}}}" for name in [".user", "#mail"] for rule in [name, f":is({name},#_#_#_)"]]
    if video_take["styles"] != ["\n".join([*video_covered, f"@container style(--take-hidden:1){{:is(*,#_#_#_){{{video_blank}}}}}"])] or not video_take["early"] or not video_take["policy"] or "text=Bob" not in video_take["bad"]:
        raise SystemExit(f"video-creation capture must remove private elements from every frame: {video_take}")
    if video_take["leaked"] or video_old.exists() or video_take["away"] != "refused":
        raise SystemExit("video-creation capture must log no tokens, delete the earlier take and stay in its folder")

    # The local server gives out the film and the skill's assets and nothing else, and a render knows when its sources changed.
    (pathlib.Path(video_tmp) / "film").mkdir()
    (pathlib.Path(video_tmp) / "secret.txt").write_text("hush")
    video_site = video_node("""
const { serve, sourceOf } = await import(at('browser.mjs'));
const { get } = await import('node:http');
const { writeFileSync } = await import('node:fs');
const film = process.argv[1] + '/film', write = (name, text) => writeFileSync(`${film}/${name}`, text);
write('film.json', '{"title":"a","fps":30}'); write('film.js', '1'); write('art.png', 'a');
const site = await serve(film), port = Number(new URL(site.url).port), codes = {};
for (const path of ['/film.js', '/skill/motion.js', '/../secret.txt', '/%2e%2e/secret.txt', '/..%5csecret.txt', '/skill/../../SKILL.md', '/skill/%2e%2e/SKILL.md', '/50%.png'])
  codes[path] = await new Promise((done) => get({ host: '127.0.0.1', port, path }, (r) => { r.resume(); done(r.statusCode); }));
site.close();
const first = sourceOf(film); write('film.json', '{"title":"b","fps":30}'); write('notes.md', 'x'); const same = sourceOf(film) === first;
write('art.png', 'b'); const art = sourceOf(film) !== first; write('art.png', 'a'); write('film.js', '2'); const code = sourceOf(film) !== first;
// The shared drawing code counts too: a toolkit update must not pass an old render off as current.
const { cpSync, appendFileSync } = await import('node:fs'), { fileURLToPath, pathToFileURL } = await import('node:url');
const copy = process.argv[1] + '/skill'; cpSync(fileURLToPath(at('..')), copy, { recursive: true });
const other = await import(pathToFileURL(copy + '/scripts/browser.mjs')), before = other.sourceOf(film);
const shared = ['motion.js', 'stage.js'].map((name) => { const last = other.sourceOf(film); appendFileSync(`${copy}/assets/${name}`, '\\n'); return other.sourceOf(film) !== last; });
console.log(JSON.stringify([Object.values(codes), same, art, code, before === sourceOf(film), ...shared]));
""", video_tmp)
    if video_site != [[200, 200, 404, 404, 404, 404, 404, 400], True, True, True, True, True, True]:
        raise SystemExit(f"video-creation server or source check is wrong: {video_site}")

# A cue names the second a word starts, and refuses a word that is missing or said twice.
video_cues = video_node("""
const { narration } = await import(at('../assets/motion.js'));
const { cue } = narration({ duration: 5, lines: [{ id: 'a', say: 'Red, then red again.', start: 1, words: [{ w: 'Red,', start: 1 }, { w: 'then', start: 2 }, { w: 'red', start: 3 }, { w: 'again.', start: 4 }] }] });
const fails = (...a) => { try { cue(...a); return false; } catch { return true; } };
console.log(JSON.stringify([cue('a'), cue('a', 'again'), cue('a', 'red', 2), fails('a', 'red'), fails('a', 'blue'), fails('b')]));
""")
if video_cues != [1, 4, 3, True, True, True]:
    raise SystemExit(f"video-creation cues must follow the recording: {video_cues}")

# The picture numbers separate a still slide from a moving scene.
video_measured = video_node("""
const { measure } = await import(at('review.mjs'));
const w = 160, h = 90, film = (pixel) => Uint8Array.from({ length: w * h * 24 }, (_, i) => pixel(i % w, Math.floor(i / w) % h, Math.floor(i / (w * h))));
const slide = measure(film((x, y) => (x < 20 && y < 10 ? 220 : 12))), scene = measure(film((x, y, f) => (x * 3 + y * 2 + f * 20) % 256));
console.log(JSON.stringify({ slide: [slide.still, slide.empty, slide.longestStill], scene: [scene.still, scene.empty] }));
""")
if video_measured["slide"][0] != 1 or video_measured["slide"][1] < 0.95 or video_measured["slide"][2] < 5 \
        or video_measured["scene"][0] != 0 or video_measured["scene"][1] > 0.2:
    raise SystemExit(f"video-creation review must tell a slide from a scene: {video_measured}")
