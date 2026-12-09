# video-creation narration: opt-in, scenes stretch to the speech, captions, cache, missing backend.
# Runs with Node and Python only: a local fake speech server stands in for Kokoro, and timeline.js
# runs in Node against a stub DOM, so CI needs no ffmpeg, Chromium or model.
import http.server
import json
import threading

for token in [
    "narration.json", "Edit narration with `stop-slop`", "Spoken numbers and quotes follow the trust rules",
    "`TTS_URL`", "name it and stop", "ducked under the voice", "the narration voice and model, the caption file",
]:
    if token not in video_core:
        raise SystemExit(f"video-creation skill missing narration contract: {token!r}")
for token in ["`Intl.Segmenter`", "`out/scenes.json`", "`narration-cache/`", "`out/captions.srt`", "whole bars"]:
    if token not in video_pipeline:
        raise SystemExit(f"video-creation pipeline reference missing narration contract: {token!r}")
if "-shortest" not in video_src["build.sh"] or "out/narration.wav" not in video_src["build.sh"]:
    raise SystemExit("video-creation build must mix the narration and trim with -shortest")
subprocess.run([node, "--check", str(video_template / "narrate.mjs")], check=True, timeout=30)

# Every sentence comes back as 1.5 s of 24 kHz 16-bit mono tone.
narr_hits = []
class NarrFakeTTS(http.server.BaseHTTPRequestHandler):
    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["content-length"])))
        narr_hits.append(body)
        n = 36000
        pcm = b"".join(int(8000 if (i // 30) % 2 else -8000).to_bytes(2, "little", signed=True) for i in range(n))
        wav = b"RIFF" + (36 + 2 * n).to_bytes(4, "little") + b"WAVEfmt " + (16).to_bytes(4, "little") \
            + (1).to_bytes(2, "little") + (1).to_bytes(2, "little") + (24000).to_bytes(4, "little") \
            + (48000).to_bytes(4, "little") + (2).to_bytes(2, "little") + (16).to_bytes(2, "little") \
            + b"data" + (2 * n).to_bytes(4, "little") + pcm
        self.send_response(200)
        self.send_header("content-type", "audio/wav")
        self.end_headers()
        self.wfile.write(wav)
    def log_message(self, *args):
        pass

# Runs timeline.js against a stub DOM and prints window.SCENES.
narr_scenes_js = """
const fs = require('fs'), vm = require('vm'), dir = process.argv[1];
const el = () => ({ style: {}, dataset: {}, decode: async () => {} });
const window = { document: { fonts: { ready: Promise.resolve() }, getElementById: el } };
window.window = window;
const nj = dir + '/out/narration.js';
if (fs.existsSync(nj)) vm.runInNewContext(fs.readFileSync(nj, 'utf8'), window);
vm.runInNewContext(fs.readFileSync(dir + '/timeline.js', 'utf8'), window);
console.log(JSON.stringify(window.SCENES));
"""

with tempfile.TemporaryDirectory() as narr_tmp:
    narr_dir = pathlib.Path(narr_tmp) / "template"
    shutil.copytree(video_template, narr_dir)
    narr_env = {k: v for k, v in os.environ.items() if k not in ("TTS_URL", "NODE_PATH")}
    narr_run = lambda *args, env=narr_env: subprocess.run([node, *args], cwd=narr_dir, env=env, capture_output=True, text=True, timeout=60)
    narr_scenes = lambda: json.loads(narr_run("-e", narr_scenes_js, str(narr_dir)).stdout)

    # Opt-in: no narration.json means no backend is needed and the timeline is unchanged.
    narr_plain = narr_run("narrate.mjs")
    if narr_plain.returncode != 0 or [s["dur"] for s in narr_scenes()] != [4, 6, 4, 4]:
        raise SystemExit(f"video-creation without narration.json must need no TTS and keep the timeline: {narr_plain.stderr}")

    (narr_dir / "narration.json").write_text(json.dumps({"voice": "af_heart", "scenes": {
        "s-title": "One. Two. Three.", "s-stat": "Four."}}), encoding="utf-8")
    narr_missing = narr_run("narrate.mjs")
    if narr_missing.returncode != 2 or "kokoro-js" not in narr_missing.stderr or "TTS_URL" not in narr_missing.stderr:
        raise SystemExit("video-creation narration must name kokoro-js and TTS_URL and stop when no backend exists")

    narr_down = narr_run("narrate.mjs", env={**narr_env, "TTS_URL": "http://127.0.0.1:9/v1/audio/speech"})
    if narr_down.returncode != 2 or "TTS_URL" not in narr_down.stderr or "at " in narr_down.stderr:
        raise SystemExit(f"video-creation narration must name an unreachable TTS_URL and stop: {narr_down.stderr}")

    narr_server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), NarrFakeTTS)
    threading.Thread(target=narr_server.serve_forever, daemon=True).start()
    try:
        narr_tts = {**narr_env, "TTS_URL": f"http://127.0.0.1:{narr_server.server_port}/v1/audio/speech"}
        narr_first = narr_run("narrate.mjs", env=narr_tts)
        if narr_first.returncode != 0 or len(narr_hits) != 4 or narr_hits[0]["input"] != "One." or narr_hits[0]["voice"] != "af_heart":
            raise SystemExit(f"video-creation narration must synthesize one clip per sentence: {narr_first.stderr}")
        narr_again = narr_run("narrate.mjs", env=narr_tts)
        if narr_again.returncode != 0 or len(narr_hits) != 4 or "(0 new)" not in narr_again.stdout:
            raise SystemExit("video-creation narration must reuse cached clips on a rebuild")
    finally:
        narr_server.shutdown()
        narr_server.server_close()

    # Title speech: 0.4 lead + 3 x 1.5 s + 2 x 0.25 gaps + 0.8 tail = 6.2 s, rounded up to 8 s (4 bars).
    narr_got = narr_scenes()
    if [(s["id"], s["start"], s["dur"]) for s in narr_got] != [("s-title", 0, 8), ("s-demo", 8, 6), ("s-stat", 14, 4), ("s-end", 18, 4)]:
        raise SystemExit(f"video-creation scenes must last at least their narration, in whole bars: {narr_got}")
    (narr_dir / "out" / "scenes.json").write_text(json.dumps(narr_got), encoding="utf-8")

    narr_place = narr_run("narrate.mjs", "--place")
    narr_srt = (narr_dir / "out" / "captions.srt").read_text(encoding="utf-8") if narr_place.returncode == 0 else ""
    narr_cues = [line for line in narr_srt.splitlines() if "-->" in line]
    if narr_cues != ["00:00:00,400 --> 00:00:01,900", "00:00:02,150 --> 00:00:03,650",
                     "00:00:03,900 --> 00:00:05,400", "00:00:14,400 --> 00:00:15,900"] or "Four." not in narr_srt:
        raise SystemExit(f"video-creation captions must follow the measured narration timing: {narr_cues} {narr_place.stderr}")
    narr_wav = (narr_dir / "out" / "narration.wav").read_bytes()
    if len(narr_wav) != 44 + 22 * 24000 * 2:
        raise SystemExit("video-creation narration track must span the rendered timeline")

    # The bed dips under speech: compare the first sentence's window with the same music unnarrated.
    narr_rms = lambda wav, a, b: (sum(int.from_bytes(wav[i:i + 2], "little", signed=True) ** 2
                                     for i in range(44 + int(a * 44100) * 4, 44 + int(b * 44100) * 4, 4)) / ((b - a) * 44100)) ** 0.5
    narr_music = narr_run("music.mjs", "22")
    if narr_music.returncode != 0 or "cuts at 8, 14, 18s" not in narr_music.stdout:
        raise SystemExit(f"video-creation music must take its cuts from out/scenes.json: {narr_music.stdout}")
    narr_ducked = (narr_dir / "out" / "music.wav").read_bytes()
    (narr_dir / "out" / "narration.json").unlink()
    narr_run("music.mjs", "22")
    narr_plain_wav = (narr_dir / "out" / "music.wav").read_bytes()
    narr_ratio = narr_rms(narr_ducked, 0.6, 1.8) / narr_rms(narr_plain_wav, 0.6, 1.8)
    if not narr_ratio < 0.5:
        raise SystemExit(f"video-creation music must dip under the narration: level ratio {narr_ratio:.2f}")

    # Removing narration.json turns narration off again: the stretched timing and voice files go.
    (narr_dir / "narration.json").unlink()
    narr_run("narrate.mjs")
    if [s["dur"] for s in narr_scenes()] != [4, 6, 4, 4] or (narr_dir / "out" / "narration.wav").exists():
        raise SystemExit("video-creation must drop old narration output when narration.json is removed")
