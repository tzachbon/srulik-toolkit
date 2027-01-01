"""Local-only regressions for optional trigger evaluation and optimization."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time
from unittest.mock import patch

SKILL = Path(__file__).resolve().parents[1] / "plugins/srulik-toolkit/skills/skill-creator"
sys.path.insert(0, str(SKILL))
from scripts import generate_report, improve_description, run_eval, run_loop, utils


def check_triggers():
    if os.name != "posix":
        print("SKIP trigger subprocess cases: optional optimizer is POSIX-only.")
        return
    with tempfile.TemporaryDirectory(prefix="creator-trigger-") as scratch:
        root = Path(scratch).resolve()
        (root / ".claude").mkdir()
        binary = root / "bin"
        binary.mkdir()
        fake = binary / "claude"
        fake.write_text('''#!/usr/bin/env python3
import json, os, sys, time
from pathlib import Path
Path("pid").write_text(str(os.getpid()))
name = next(Path(".claude/commands").glob("*.md")).stem
mode = sys.argv[sys.argv.index("-p") + 1]
if mode.startswith("sequence:"):  # one listed mode per run, in order
    counter = Path("runs")
    done = int(counter.read_text()) if counter.exists() else 0
    counter.write_text(str(done + 1))
    mode = mode.split(":")[1].split(",")[done]
def emit(value):
    print(json.dumps(value), flush=True)
def tool(name, value):
    return {"type":"tool_use", "name":name, "input":value}
def assistant(items):
    emit({"type":"assistant", "message":{"content":items}})
def stream(kind, **fields):
    emit({"type":"stream_event", "event":{"type":kind, **fields}})
def block(tool_name, value):
    stream("content_block_start", content_block={"type":"tool_use", "name":tool_name})
    stream("content_block_delta", delta={"type":"input_json_delta", "partial_json":json.dumps(value)})
    stream("content_block_stop")
read = tool("Read", {"file_path":"README.md"})
target = tool("Skill", {"skill":name})
if mode == "assistant-same-message":
    assistant([read, target])
elif mode == "assistant-later":
    assistant([read])
    assistant([tool("Bash", {"command":"pwd"})])
    assistant([target])
elif mode == "installed-assistant":
    assistant([tool("Skill", {"skill":"some-plugin:fixture"})])
elif mode == "installed-read":
    assistant([tool("Read", {"file_path":"/plugins/some-plugin/skills/fixture/SKILL.md"})])
elif mode == "installed-stream":
    block("Skill", {"skill":"fixture"})
elif mode in ("installed-then-error", "candidate-then-error", "candidate-then-exit", "none-then-exit"):  # both events reach the reader in one chunk
    chosen = "some-plugin:fixture" if mode.startswith("installed") else name
    events = [{"type":"assistant", "message":{"content":[read if mode.startswith("none") else tool("Skill", {"skill":chosen})]}},
              {"type":"result", "subtype":"success", "is_error":mode.endswith("error")}]
    os.write(1, "".join(json.dumps(event) + chr(10) for event in events).encode())
    sys.exit(3)
elif mode == "installed-args":  # the arguments mention the candidate, the selection does not
    block("Skill", {"skill":"some-plugin:fixture", "args":"compare with " + name})
elif mode == "installed-after-null":
    block("Skill", None)
    assistant([tool("Skill", {"skill":"some-plugin:fixture"})])
elif mode == "similar-name":
    block("Skill", {"skill":"some-plugin:fixture-extra"})
    assistant([tool("Skill", {"skill":"my-fixture"}), tool("Read", {"file_path":"docs/fixture/README.md"})])
elif mode.startswith("stream-"):
    block("Bash", {"command":"pwd"})
    block("Read", {"file_path":"README.md"})
    stream("message_stop")
    if mode == "stream-skill":
        block("Skill", {"skill":name})
    elif mode == "stream-read":
        block("Read", {"file_path":str(Path(".claude/commands") / (name + ".md"))})
    else:
        block("Bash", {"command":"echo " + name})
else:
    assistant([read])
if mode == "eof":
    sys.exit(0)
if mode != "timeout":
    emit({"type":"result", "subtype":"error_fixture" if mode == "error" else "success"})
time.sleep(10)
''', encoding="utf-8")
        fake.chmod(0o700)
        failures = []
        with patch.dict(os.environ, {"PATH": str(binary) + os.pathsep + os.environ["PATH"]}):
            for mode in ("assistant-same-message", "assistant-later", "stream-skill", "stream-read",
                         "installed-assistant", "installed-read", "installed-stream", "installed-args",
                         "installed-after-null", "similar-name",
                         "stream-unrelated", "unrelated", "installed-then-error", "candidate-then-error",
                         "error", "eof", "timeout"):
                started = time.monotonic()
                try:
                    if mode in ("error", "eof", "timeout") or mode.endswith("-then-error"):
                        try:
                            run_eval.run_single_query(mode, "fixture", "Synthetic fixture", 1, str(root))
                        except (RuntimeError, TimeoutError):
                            pass
                        else:
                            raise AssertionError("unknown outcome was scored as a non-trigger")
                    else:
                        actual = run_eval.run_single_query(mode, "fixture", "Synthetic fixture", 1, str(root))
                        expected = ("installed" if mode.startswith("installed-") else "candidate"
                                    if mode in ("assistant-same-message", "assistant-later", "stream-skill", "stream-read")
                                    else "none")
                        assert actual == expected, f"expected {expected}, got {actual}"
                    assert time.monotonic() - started < 3, "observation or cleanup exceeded its bound"
                except AssertionError as error:
                    failures.append(f"{mode}: {error}")
                assert not list((root / ".claude").rglob("*-skill-*.md")), "temporary command leaked"
                try:
                    os.kill(int((root / "pid").read_text(encoding="utf-8")), 0)
                except ProcessLookupError:
                    pass
                else:
                    raise AssertionError("owned fake process survived cleanup")
        assert not failures, "; ".join(failures)
        with patch.dict(os.environ, {"PATH": str(binary) + os.pathsep + os.environ["PATH"]}):
            # A reported success does not hide a failed exit that is already visible when the output is read.
            real_select = run_eval.select.select
            def late_select(*args):
                ready = real_select(*args)
                if ready[0]:
                    time.sleep(0.5)  # output has arrived; let the fake exit before it is read
                return ready
            for mode in ("candidate-then-exit", "none-then-exit"):
                with patch.object(run_eval.select, "select", late_select):
                    try:
                        outcome = run_eval.run_single_query(mode, "fixture", "Synthetic fixture", 3, str(root))
                    except RuntimeError:
                        continue
                raise AssertionError(f"{mode}: a failed process was scored as {outcome}")
            check_accounting(root)


def check_accounting(root):
    """Runs without a usable outcome stay visible and never become a pass or a miss."""
    def evaluate(rows, runs=1):
        (root / "runs").unlink(missing_ok=True)
        output = run_eval.run_eval([{"query": q, "should_trigger": s} for q, s in rows],
                                   "fixture", "Synthetic fixture", 1, 1, root, runs_per_query=runs)
        return {row["query"]: row for row in output["results"]}, output["summary"]

    rows, summary = evaluate([("assistant-later", True), ("unrelated", False), ("unrelated-miss", True),
                              ("timeout", False), ("installed-assistant", True)])
    assert [rows[q]["pass"] for q in ("assistant-later", "unrelated", "unrelated-miss")] == [True, True, False]
    assert summary == {"total": 5, "passed": 2, "failed": 1, "inconclusive": 2}, summary
    late, copy = rows["timeout"], rows["installed-assistant"]
    assert (late["pass"], late["trigger_rate"], late["runs"], late["timeouts"]) == (None, None, 0, 1), late
    assert (copy["pass"], copy["trigger_rate"], copy["runs"], copy["installed_triggers"]) == (None, None, 0, 1), copy

    # A verdict stands only when the unknown runs could not change it.
    for sequence, should_trigger, verdict in [
        ("assistant-later,timeout,assistant-later", True, True),
        ("assistant-later,timeout,assistant-later", False, False),
        ("unrelated,installed-stream,unrelated", False, True),
        ("assistant-later,timeout,unrelated", True, None),
    ]:
        query = "sequence:" + sequence
        row = evaluate([(query, should_trigger)], runs=3)[0][query]
        assert row["pass"] is verdict and row["runs"] == 2, (sequence, row)

    # No usable run means no verdict, even at a threshold that everything meets.
    for query in ("timeout", "installed-assistant"):
        row = run_eval.run_eval([{"query": query, "should_trigger": True}], "fixture", "Synthetic fixture", 1, 1, root,
                                trigger_threshold=0)["results"][0]
        assert row["pass"] is None, row
    try:
        evaluate([("unrelated", True), ("unrelated", False)])
    except ValueError as error:
        assert "duplicate" in str(error)
    else:
        raise AssertionError("duplicate queries were merged into one verdict")

    (root / "skill").mkdir()
    (root / "skill/SKILL.md").write_text("---\nname: fixture\ndescription: Synthetic fixture\n---\nDo it.\n", encoding="utf-8")
    (root / "evals.json").write_text(json.dumps([{"query": "assistant-later", "should_trigger": True},
                                                {"query": "timeout", "should_trigger": False}]), encoding="utf-8")
    result = subprocess.run([sys.executable, "-m", "scripts.run_eval", "--eval-set", "evals.json", "--skill-path", "skill",
                             "--runs-per-query", "1", "--timeout", "1"], cwd=root, capture_output=True, text=True, encoding="utf-8", timeout=15,
                            env={**os.environ, "PYTHONPATH": str(SKILL)})
    assert result.returncode == 1 and "1 inconclusive" in result.stderr, result.stderr
    assert json.loads(result.stdout)["summary"]["passed"] == 1, "completed results were discarded"


def check_inconclusive_loop():
    """The optimizer neither celebrates nor learns from a query without a verdict."""
    def row(query, verdict):
        return {"query": query, "should_trigger": True, "pass": verdict, "triggers": 0, "runs": int(verdict is not None),
                "timeouts": int(verdict is None), "installed_triggers": 0, "trigger_rate": None if verdict is None else 0.0}

    def results(*rows):
        return {"results": list(rows), "summary": run_eval.summarize(rows)}

    with tempfile.TemporaryDirectory(prefix="creator-inconclusive-") as scratch:
        root = Path(scratch)
        (root / "SKILL.md").write_text("---\nname: fixture\ndescription: Synthetic fixture\n---\nDo it.\n", encoding="utf-8")
        with patch.object(run_loop, "find_project_root", return_value=root), \
                patch.object(run_loop, "run_eval", return_value=results(row("slow", None))), \
                patch.object(run_loop, "improve_description") as improve:
            output = run_loop.run_loop([{"query": "slow", "should_trigger": True}], root, None, 1, 1, 3, 1, 0.5,
                                       0, "fake-model", False)
        assert output["exit_reason"].startswith("inconclusive") and not improve.called, output["exit_reason"]
        assert output["history"][0]["train_inconclusive"] == 1
        cell = generate_report.generate_html(output, skill_name="fixture")
        assert 'class="result inconclusive">?' in cell and 'class="result fail"' not in cell

        # Passing train queries cannot name a best description when the held-out ones have no verdict.
        def holdout_unknown(**kwargs):
            train = {q["query"] for q in run_loop.split_eval_set(queries, 0.5)[0]}
            return results(*[{**row(q["query"], q["query"] in train or None), "should_trigger": q["should_trigger"]}
                             for q in kwargs["eval_set"]])
        queries = [{"query": f"q{n}", "should_trigger": n % 2 == 0} for n in range(4)]
        with patch.object(run_loop, "find_project_root", return_value=root), \
                patch.object(run_loop, "run_eval", side_effect=holdout_unknown):
            output = run_loop.run_loop(queries, root, None, 1, 1, 3, 1, 0.5, 0.5, "fake-model", False,
                                       live_report_path=root / "live.html")
        assert "<strong>Best:</strong> N/A" in (root / "live.html").read_text(encoding="utf-8"), "the live report named an unscored best"
        assert output["exit_reason"].startswith("inconclusive"), output["exit_reason"]
        assert output["best_description"] is None and output["best_score"] is None, output["best_score"]
        page = generate_report.generate_html(output, skill_name="fixture")
        assert "score-bad" not in page.split("<tbody>")[1] and 'class="best-row"' not in page

    # Reports saved before the train_* fields existed still highlight their best iteration.
    old = [{"iteration": n, "description": f"d{n}", "passed": n - 1, "total": 1, "results": [row("q", n == 2)]} for n in (1, 2)]
    page = generate_report.generate_html({"history": old, "holdout": 0}, skill_name="fixture")
    best = page.split('class="best-row"')
    assert len(best) == 2 and "d2" in best[1].split("</tr>")[0], "an older report highlighted the wrong iteration"

    mixed = results(row("slow", None), row("missed", False))
    with patch.object(improve_description, "_call_claude", return_value="<new_description>Better</new_description>") as call:
        improve_description.improve_description("fixture", "Do it.", "Synthetic fixture", mixed,
                                                [{"description": "Old", "results": mixed["results"]}], "fake-model")
    prompt = call.call_args.args[0]
    failed = prompt.split("PREVIOUS ATTEMPTS")[0]
    assert '"missed"' in failed and '"slow"' not in failed, "an unknown outcome was presented as a failure"
    assert '[UNKNOWN] "slow"' in prompt


def check_descriptions():
    """Every YAML form a host accepts for a description is read in full."""
    with tempfile.TemporaryDirectory(prefix="creator-description-") as scratch:
        root = Path(scratch)
        for form in ("Use it here.", '"Use it here."', ">\n  Use it\n  here.", ">-\n  Use it\n\n  here.", "|+\n  Use it\n  here.",
                     "\n  Use it\n  here.", "Use it\n  here."):
            (root / "SKILL.md").write_text(f"---\nname: fixture\ndescription: {form}\nlicense: MIT\n---\nDo it.\n", encoding="utf-8")
            parsed = utils.parse_skill_md(root)[:2]
            assert parsed == ("fixture", "Use it here."), (form, parsed)
        for form, text in ((">\n  Use when the user says \"run\"", 'Use when the user says "run"'), ("Use for 'run'", "Use for 'run'"),
                           ("'Use it'", "Use it"), ("Use it.\n  # A note", "Use it."), ("Use it. # A note", "Use it."),
                           ("\n  # A note\n  Use it.", "Use it."), ("Fix C# and issue#1", "Fix C# and issue#1"),
                           ('"Use it\n  # here"', "Use it # here"), (">\n  Use it\n  # here", "Use it # here"),
                           ("'Type ''run'' #123 to start'", "Type 'run' #123 to start"), ("'Use it' # it's a note", "Use it"),
                           ('"Say \\"go\\" #1" # A note', 'Say "go" #1'), ("# A note\n  'Use it # here'", "Use it # here"),
                           (">2-\n    Use\n  it", "Use it"), (">-\n  Use it\n# A note\n  # more", "Use it"),
                           ("\n# A note\n  'Use it'", "Use it"), ("\n# A note\n\n  Use it", "Use it"),
                           (">\n    Use it\n    # here\n  # A note", "Use it # here"), ("|\n  Use it\n# A note", "Use it"),
                           ("\n  # A note\n  >-\n  Use it\n  # here", "Use it # here")):
            (root / "SKILL.md").write_text(f"---\nname: fixture\ndescription: {form}\n---\nDo it.\n", encoding="utf-8")
            assert utils.parse_skill_md(root)[1] == text, (form, utils.parse_skill_md(root)[1])


def check_report_streams():
    """The report carries a check mark, so a pipe in a local Windows code page must still work."""
    data = {"history": [{"iteration": 1, "description": "caf\u00e9 \u2713", "passed": 1, "total": 1, "results": [
        {"query": "caf\u00e9 \u2713", "should_trigger": True, "pass": True, "triggers": 1, "runs": 1}]}]}
    result = subprocess.run([sys.executable, "-m", "scripts.generate_report", "-"], cwd=SKILL, capture_output=True,
                            input=json.dumps(data, ensure_ascii=False).encode("utf-8"), timeout=15,
                            env={**os.environ, "PYTHONUTF8": "0", "PYTHONIOENCODING": "cp1255", "PYTHONDONTWRITEBYTECODE": "1"})
    assert result.returncode == 0, result.stderr.decode("utf-8", "replace")[-300:]
    assert "caf\u00e9 \u2713" in result.stdout.decode("utf-8"), "the report lost its text"
    with tempfile.TemporaryDirectory(prefix="creator-report-") as scratch:
        report = Path(scratch) / "report.html"
        report.write_text("earlier report", encoding="utf-8")
        result = subprocess.run([sys.executable, "-m", "scripts.generate_report", "-", "-o", str(report)], cwd=SKILL, capture_output=True,
                                input=b'{"best_description":"\xff","history":[]}', timeout=15,
                                env={**os.environ, "PYTHONUTF8": "0", "PYTHONIOENCODING": "cp1255:surrogateescape", "PYTHONDONTWRITEBYTECODE": "1"})
        assert result.returncode and report.read_text(encoding="utf-8") == "earlier report", "input that is not UTF-8 must not empty an earlier report"


def check_holdout():
    with tempfile.TemporaryDirectory(prefix="creator-holdout-") as scratch:
        root = Path(scratch)
        (root / "SKILL.md").write_text("---\nname: fixture\ndescription: Synthetic fixture\n---\nDo it.\n", encoding="utf-8")
        tiny = [{"query": "positive", "should_trigger": True},
                {"query": "negative", "should_trigger": False}]

        def failed_eval(**kwargs):
            rows = [{**q, "pass": False, "triggers": int(not q["should_trigger"]), "runs": 1}
                    for q in kwargs["eval_set"]]
            return {"results": rows, "summary": run_eval.summarize(rows)}

        def optimize(queries, holdout):
            return run_loop.run_loop(queries, root, None, 1, 1, 2, 1, 0.5,
                                     holdout, "fake-model", False)

        with patch.object(run_loop, "find_project_root", return_value=root), \
                patch.object(run_loop, "run_eval", side_effect=failed_eval) as evaluate, \
                patch.object(run_loop, "improve_description", return_value="Revised fixture") as improve:
            for queries in (tiny, tiny[:1], tiny + [{"query": "another-positive", "should_trigger": True}]):
                try:
                    output = optimize(queries, 0.4)
                except ValueError as error:
                    assert "holdout" in str(error) and "--holdout 0" in str(error)
                else:
                    raise AssertionError(f"undersized holdout accepted: {output['exit_reason']}, "
                                         f"train={output['best_train_score']}, test={output['best_score']}")
            assert not evaluate.called and not improve.called, "invalid split reached model calls"
            for fraction in (-0.1, 1, float("nan"), float("inf")):
                try:
                    optimize(tiny, fraction)
                except ValueError:
                    pass
                else:
                    raise AssertionError(f"invalid holdout accepted: {fraction}")
            output = optimize(tiny, 0)
            assert output["train_size"] == 2 and output["test_size"] == 0
            assert not output["exit_reason"].startswith("all_passed") and improve.call_count == 1
            for size in (4, 8):
                larger = [{"query": f"query-{n}", "should_trigger": n % 2 == 0} for n in range(size)]
                train, test = run_loop.split_eval_set(larger, 0.4)
                assert train and test and len(train) + len(test) == size
                assert {q["should_trigger"] for q in train} == {True, False}
                assert {q["should_trigger"] for q in test} == {True, False}
                assert {q["query"] for q in train}.isdisjoint(q["query"] for q in test)
                output = optimize(larger, 0.4)
                assert output["history"][0]["train_total"] > 0
                assert not output["exit_reason"].startswith("all_passed")


if __name__ == "__main__":  # evaluation workers import this file under the spawn and forkserver start methods
    failures = []
    for check in (check_triggers, check_inconclusive_loop, check_descriptions, check_report_streams, check_holdout):
        try:
            check()
            print(f"PASS {check.__name__}")
        except AssertionError as error:
            failures.append(f"{check.__name__}: {error}")
            print(f"FAIL {failures[-1]}")
    assert not failures, "Optional optimizer regressions failed"
