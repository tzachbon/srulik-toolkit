"""Speaks, times and transcribes. Called by voice.mjs and deliver.mjs with JSON on stdin."""
import collections, difflib, json, os, re, subprocess, sys

sys.stdin.reconfigure(encoding="utf-8")
sys.stdout.reconfigure(encoding="utf-8")
os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")


def normal(text, language):
    if language == "en":
        from whisper_normalizer.english import EnglishTextNormalizer
        return EnglishTextNormalizer()(text).split()
    from whisper_normalizer.basic import BasicTextNormalizer
    return BasicTextNormalizer()(text).split()


def compare(script, heard, language):
    """Share of script words lost or changed, and script numbers that were not heard in their place."""
    # 9:30 may be heard as 930, 9.30 or 9 30, 17:00 as 17, and 16:9 as 16 by 9.
    for (a, b), times in collections.Counter(re.findall(r"(\d+)[:/](\d+)", script)).items():
        heard = re.sub(rf"\b{a}(?:\s?[-:./]?\s?| by | to ){b}\b" + (rf"|\b{a}\b" if b == "00" else ""), f"{a} {b}", heard, count=times)
    want, got = normal(re.sub(r"(?<=\d)[:/](?=\d)", " ", script), language), normal(heard, language)
    row = list(range(len(got) + 1))
    for i, w in enumerate(want, 1):
        last, row[0] = row[0], i
        for j, g in enumerate(got, 1):
            last, row[j] = row[j], min(row[j] + 1, row[j - 1] + 1, last + (w != g))
    blocks = difflib.SequenceMatcher(None, want, got, autojunk=False).get_opcodes()
    differs = [f"{' '.join(want[a:b]) or '-'} > {' '.join(got[c:d]) or '-'}" for kind, a, b, c, d in blocks if kind != "equal"]
    # In order: two numbers that changed places are as wrong as a lost one.
    said, caught = ([w for w in words if re.search(r"\d", w)] for words in (want, got))
    kept = {a + k for a, _, size in difflib.SequenceMatcher(None, said, caught, autojunk=False).get_matching_blocks() for k in range(size)}
    missing = [w for i, w in enumerate(said) if i not in kept]
    # Only the English normalizer turns spoken numbers into digits, so elsewhere a miss proves nothing.
    return {"error": round(row[-1] / max(len(want), 1), 3), "missingNumbers": missing if language == "en" else [], "differs": differs}


def place(say, heard, duration):
    """Gives every script word a time. Words the listener missed share the gap between neighbours."""
    bare = lambda w: re.sub(r"[^\w]", "", w.lower())
    words = say.split()
    starts = [None] * len(words)
    match = difflib.SequenceMatcher(None, [bare(w) for w in words], [bare(h[0]) for h in heard], autojunk=False)
    for a, b, size in match.get_matching_blocks():
        for k in range(size):
            starts[a + k] = heard[b + k][1]
    first = heard[0][1] if heard else 0.0
    last = heard[-1][2] if heard else duration
    known = [(-1, first)] + [(i, s) for i, s in enumerate(starts) if s is not None] + [(len(words), last)]
    for (i, s), (j, e) in zip(known, known[1:]):
        for k in range(i + 1, j):
            starts[k] = s + (e - s) * (k - i) / (j - i) if i >= 0 else s + (e - s) * k / max(j, 1)
    return [{"w": w, "start": round(s, 3)} for w, s in zip(words, starts)]


def samples(path):
    """Decodes with ffmpeg: faster-whisper's own reader breaks with some PyAV releases."""
    import numpy
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-ac", "1", "-ar", "16000", "-f", "f32le", "-"], capture_output=True, check=True).stdout
    return numpy.frombuffer(raw, numpy.float32)


def listener(language):
    from faster_whisper import WhisperModel
    return WhisperModel("small.en" if language == "en" else "small", device="cpu", compute_type="int8")


def main():
    job = json.load(sys.stdin)
    language = job.get("language", "en")
    if sys.argv[1] == "speak":
        import ptts
        ptts.set_num_threads(4)
        tts = ptts.TTS("hf://gradium/phonon-31m-en", lang="en", quant="q8", conditions={"duration_delta": job["slower"]})
        for item in job["items"]:
            tts.save(item["out"], item["say"], voice=job["voice"])
        return
    model = listener(language)
    if sys.argv[1] == "time":
        out = []
        for item in job["items"]:
            segments, info = model.transcribe(samples(item["out"]), language=language, word_timestamps=True, condition_on_previous_text=False)
            heard = [(w.word, w.start, w.end) for s in segments for w in s.words]
            text = "".join(h[0] for h in heard)
            out.append({"words": place(item["say"], heard, info.duration), "heard": text, **compare(item["say"], text, language)})
        print(json.dumps(out))
    else:
        segments, _ = model.transcribe(samples(job["file"]), language=language, vad_filter=True, condition_on_previous_text=False)
        text = " ".join(s.text.strip() for s in segments)
        print(json.dumps({"text": text, **compare(job["script"], text, language)}))


if __name__ == "__main__":
    main()
