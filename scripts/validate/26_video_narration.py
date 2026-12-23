# video-creation delivery: an informative film without a voice is never delivered, nor one with unsourced
# numbers, a still picture or no review. Uses the helpers from part 10.

# One film that passes, then the same film with one thing broken. Each must give exactly the expected refusal.
video_verdicts = video_node(r"""
const { gate } = await import(at('gate.mjs'));
const good = () => ({
  film: { kind: 'explainer', lines: [{ id: 'a', say: 'The tank holds 40 litres.' }], facts: [{ says: '40 litres', source: 'manual, page 3' }] },
  media: { voice: true, spoken: ['The tank holds 40 litres.'], voiceEnd: 2.5, duration: 3, sound: 'ready', picture: true, draft: false, source: 'v2' }, heard: { error: 0.02, missingNumbers: [] }, shown: ['40 litres'],
  metrics: { still: 0.02, empty: 0.4, longestStill: 0.5, longestStillAt: 1 },
  review: { rounds: [{ source: 'v1', verdict: 'dull', findings: [{ at: 1, problem: 'x', must: true }] }, { source: 'v2', draft: false, verdict: 'good', findings: [] }] }, source: 'v2',
});
const cases = {
  good: () => {},
  noLines: (f) => { f.film.lines = []; },
  noVoice: (f) => { f.media.voice = false; },
  oldVoice: (f) => { f.media.spoken = ['The tank holds water.']; },
  cutVoice: (f) => { f.media.duration = 2; },
  tokenVoice: (f) => { f.media.duration = 60; },
  oldSound: (f) => { f.media.sound = 'stale'; },
  noSound: (f) => { f.media.sound = 'missing'; },
  name: (f) => { f.film = { kind: 'launch', lines: [], silentBecause: 'no voice please', facts: [{ says: 'Acme 2.0', source: 'product name', name: true }] }; f.shown = ['Acme 2.0']; },
  notHeard: (f) => { f.heard = null; },
  otherWords: (f) => { f.heard.error = 0.4; },
  lostNumber: (f) => { f.heard.missingNumbers = ['40']; },
  unknownKind: (f) => { f.film.kind = 'slides'; },
  silentDemo: (f) => { f.film = { kind: 'demo', lines: [], facts: [] }; f.shown = []; },
  silentFacts: (f) => { f.film = { ...f.film, kind: 'launch', lines: [], silentBecause: 'no voice please' }; },
  spokenNumber: (f) => { f.film.lines[0].say += ' It drains in 9 minutes.'; },
  wordNumber: (f) => { f.film.lines[0].say += ' Twenty people use it.'; },
  partNumber: (f) => { f.shown = ['140 litres']; },
  onlySpeech: (f) => { f.film.lines[0].say += ' One day it leaks. Wait one second.'; f.media.spoken = [f.film.lines[0].say]; },
  oneUnit: (f) => { f.shown = ['Costs one dollar per month']; },
  unitNumber: (f) => { f.film.lines[0].say += ' It drains in nine minutes.'; },
  timesNumber: (f) => { f.film.lines[0].say += ' It is three times bigger.'; },
  pluralNumber: (f) => { f.film.lines[0].say += ' It serves millions.'; },
  partUnit: (f) => { f.film.facts.push({ says: '5 m', source: 'x' }); f.shown = ['5 mm']; },
  plainWords: (f) => { f.shown = ['Two threads, one loop']; },
  emptySource: (f) => { f.film.facts[0].source = ' '; f.shown = []; },
  still: (f) => { f.metrics.still = 0.58; },
  empty: (f) => { f.metrics.empty = 0.9; },
  draft: (f) => { f.media.draft = true; },
  stalePicture: (f) => { f.media.source = 'v1'; },
  noReview: (f) => { f.review = null; },
  blankReview: (f) => { f.review.rounds[1].verdict = ''; },
  draftReview: (f) => { f.review.rounds[1].draft = true; },
  onePass: (f) => { f.review.rounds.shift(); },
  openFinding: (f) => { f.review.rounds[1].findings = [{ at: 4, problem: 'y', must: true }]; },
};
console.log(JSON.stringify(Object.fromEntries(Object.entries(cases).map(([name, breakIt]) => { const facts = good(); breakIt(facts); return [name, gate(facts)]; }))));
""")
video_expected = {
    "good": None, "name": None, "onlySpeech": None, "plainWords": None, "oldVoice": "older script", "cutVoice": "before the narrator does", "tokenVoice": "words a minute",
    "oldSound": "another version", "noSound": "Run sound.mjs", "oneUnit": 'shows "one"', "unitNumber": 'says "nine"', "timesNumber": 'says "three"', "pluralNumber": 'says "millions"', "partUnit": 'shows "5"', "noLines": "needs a voice-over", "noVoice": "no voice track", "notHeard": "not transcribed", "otherWords": "differs from the script",
    "lostNumber": "were not heard: 40", "unknownKind": '"kind" must be', "silentDemo": "silentBecause", "silentFacts": "states facts",
    "spokenNumber": 'says "9" without a source', "wordNumber": 'says "twenty" without a source', "partNumber": 'shows "140"', "emptySource": 'says "40" without a source',
    "still": "Nothing moves in 58%", "empty": "90% of the frame", "draft": "draft render", "stalePicture": "changed after the picture",
    "noReview": "Nobody reviewed", "blankReview": "changed after the last review", "draftReview": "only as a draft", "onePass": "never revised", "openFinding": "Open review finding at 4s",
}
for video_case, video_reason in video_expected.items():
    video_got = video_verdicts[video_case]
    if (video_got != []) if video_reason is None else not any(video_reason in problem for problem in video_got):
        raise SystemExit(f"video-creation gate, case {video_case!r}: expected {video_reason!r}, got {video_got}")

# The scripts themselves, on a bare machine: no voice engine means stop, and nothing reaches out/.
with tempfile.TemporaryDirectory() as video_tmp:
    video_film = pathlib.Path(video_tmp) / "film"
    shutil.copytree(video_dir / "assets" / "starter", video_film)
    # Run through a link where the system allows one: some installs link the skill, and a script must still start.
    video_entry = pathlib.Path(video_tmp) / "linked"
    try:
        video_entry.symlink_to(video_scripts, target_is_directory=True)
    except OSError:
        video_entry = video_scripts
    video_run = lambda name: subprocess.run([node, str(video_entry / name), str(video_film)], capture_output=True, text=True, encoding="utf-8", timeout=60)
    video_mute = video_run("voice.mjs")
    if video_mute.returncode != 2 or "NO VOICE" not in video_mute.stderr or "Do not deliver a silent film" not in video_mute.stderr:
        raise SystemExit(f"video-creation must stop with exit code 2 when no voice engine exists: {video_mute.returncode} {video_mute.stderr}")
    video_script = json.loads((video_film / "film.json").read_text(encoding="utf-8"))
    for video_lines, video_reason in [(video_script["lines"], "no voice track"), ([], "needs a voice-over")]:
        (video_film / "film.json").write_text(json.dumps({**video_script, "lines": video_lines}), encoding="utf-8")
        video_refused = video_run("deliver.mjs")
        if video_refused.returncode != 1 or "NOT DELIVERED" not in video_refused.stderr or video_reason not in video_refused.stderr or (video_film / "out").exists():
            raise SystemExit(f"video-creation must not deliver a silent informative film: {video_refused.stderr}")
    # Another engine: a folder name is never run as a command, and a line that is said twice is recorded once.
    video_odd = pathlib.Path(video_tmp) / "$(mkdir ran) & mkdir ran & film"
    (video_odd / ".venv" / "bin").mkdir(parents=True)
    (video_odd / ".venv" / "bin" / "python").write_text("")  # so that it stops after speaking
    (video_odd / ".venv" / "bin" / "python").chmod(0o644)  # it cannot start, which has no exit code
    (video_odd / "film.json").write_text(json.dumps({"lines": [{"id": "a", "say": "Again."}, {"id": "b", "say": "Again."}]}))
    video_engine = pathlib.Path(video_tmp) / "engine.mjs"
    video_engine.write_text("import { appendFileSync, copyFileSync } from 'node:fs'; copyFileSync(process.argv[2], process.argv[3]); appendFileSync(process.argv[1] + '.log', 'x');")
    video_deaf = subprocess.run([node, str(video_scripts / "voice.mjs"), str(video_odd)], cwd=video_tmp, capture_output=True, text=True, encoding="utf-8", timeout=60,
                                env={**os.environ, "VOICE_CMD": f'"{node}" "{video_engine}" {{text}} {{out}}'})
    if video_deaf.returncode != 2 or "NO VOICE" not in video_deaf.stderr:
        raise SystemExit(f"video-creation must stop with exit code 2 when the recording cannot be timed: {video_deaf.returncode} {video_deaf.stderr[-400:]}")
    video_takes = [path.read_text() for path in (video_odd / "build" / "takes").glob("*.wav") if "part" not in path.name]
    if video_takes != ["Again."] or pathlib.Path(f"{video_engine}.log").read_text() != "x" or (pathlib.Path(video_tmp) / "ran").exists():
        raise SystemExit(f"video-creation must speak through VOICE_CMD without running a folder name: {video_takes}")
# What deliver.mjs hands to the gate must come from the film, or the cases above prove nothing.
video_deliver = video_read(video_scripts / "deliver.mjs")
if "join(out," in video_deliver.split("renameSync(mix", 1)[0]:
    raise SystemExit("video-creation delivery must finish every file before it touches out/")
for token in ["film, heard, source: sourceOf(project), shown: picture?.shown,", "spoken: timing?.lines.map((l) => l.say)", "metrics: picture && measureFile(", "review: read(join(project, 'review.json'))", "heard = ask(project, 'hear', { file: mix,"]:
    if token not in video_deliver:
        raise SystemExit(f"video-creation delivery no longer checks the film itself: {token!r}")
for video_path in video_scripts.glob("*.mjs"):
    if video_path.name != "deliver.mjs" and re.search(r"join\([^)]*'out'", video_path.read_text(encoding="utf-8")):
        raise SystemExit(f"only deliver.mjs may write to out/: {video_path.name}")

# Words the listener missed still get a time between their neighbours, so a cue never points nowhere.
video_place = subprocess.run([sys.executable, "-c", "import json, sys; sys.path.insert(0, sys.argv[1]); sys.dont_write_bytecode = True; import voice; print(json.dumps(voice.place('One tiny Zorb falls.', [['One', 0.2, 0.4], ['tiny', 0.5, 0.8], ['sorb', 0.9, 1.2], ['falls', 1.3, 1.6]], 2.0)))", str(video_scripts)],
                             capture_output=True, text=True, encoding="utf-8", check=True, timeout=30)
video_times = [word["start"] for word in json.loads(video_place.stdout)]
if video_times[:2] != [0.2, 0.5] or video_times[3] != 1.3 or not 0.5 < video_times[2] < 1.3:
    raise SystemExit(f"video-creation word times must follow the recording: {video_times}")

# The transcript comparison, with a stand-in for the installed normalizer: lost words and numbers count, curly quotes survive.
video_compare = subprocess.run([sys.executable, "-c", """
import json, sys, types
sys.path.insert(0, sys.argv[1]); sys.dont_write_bytecode = True
package, english = types.ModuleType("whisper_normalizer"), types.ModuleType("whisper_normalizer.english")
english.EnglishTextNormalizer = lambda: lambda text: text.lower().replace(".", "")
sys.modules.update({"whisper_normalizer": package, "whisper_normalizer.english": english})
import voice
print(json.dumps([voice.compare("It holds 40 litres.", "it holds 40 litres", "en"), voice.compare("It holds 40 litres.", "it holds litres", "en"), [voice.compare("Open 9:30 to 17:00 at 16:9.", heard, "en") for heard in ["open 930 to 17 at 16 by 9", "open 9.30 to 17:00 at 16:9", "open 9 30 to 1700 at 169"]], voice.compare("Open 9:30.", "open 945", "en")["missingNumbers"], voice.compare("From 12:30 to 12:30 at 2:1.", "from 1230 to 1230 at 2-1", "en"), voice.compare("It holds 40 litres.", "", "en")["error"], sys.stdin.encoding, [voice.compare("From 2 to 5 to 2.", heard, "en")["missingNumbers"] for heard in ["from 5 to 2 to 2", "from 2 to 5", "from 2 to 5 to 2"]]]))
""", str(video_scripts)], capture_output=True, text=True, encoding="utf-8", check=True, timeout=30)
video_fine = {"error": 0, "missingNumbers": [], "differs": []}
if json.loads(video_compare.stdout) != [video_fine, {"error": 0.25, "missingNumbers": ["40"], "differs": ["40 > -"]}, [video_fine] * 3, ["9", "30"], video_fine, 1, "utf-8", [["2"], ["2"], []]]:
    raise SystemExit(f"video-creation transcript check is wrong: {video_compare.stdout}")

# The score is computed: right length, not silent, and an unknown effect is an error rather than nothing.
video_score = video_node("""
const { score } = await import(at('sound.mjs'));
const wav = score({ duration: 2, sounds: [{ at: 1, kind: 'impact' }] });
let loud = 0; for (let i = 44; i < wav.length; i += 2) loud = Math.max(loud, Math.abs(wav.readInt16LE(i)));
let error = ''; try { score({ duration: 1, sounds: [{ at: 0, kind: 'boing' }] }); } catch (e) { error = e.message; }
console.log(JSON.stringify([wav.length, loud, error]));
""")
if video_score[0] != 44 + 2 * 48000 * 4 or video_score[1] < 1000 or "boing" not in video_score[2]:
    raise SystemExit(f"video-creation sound must be a full-length, audible track: {video_score}")
