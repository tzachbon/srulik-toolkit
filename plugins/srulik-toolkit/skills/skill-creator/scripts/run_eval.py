#!/usr/bin/env python3
# Modified for Srulik Toolkit: portable evaluation contracts, isolated execution, and offline review. Upstream ca45fc496a3436251f191354091d557da31c15b5; Apache-2.0.
"""Run trigger evaluation for a skill description.

Tests whether a skill's description causes Claude to trigger (read the skill)
for a set of queries. Outputs results as JSON.
"""

import argparse
import json
import os
import select
import signal
import subprocess
import sys
import time
import uuid
from concurrent.futures import ProcessPoolExecutor, as_completed
from pathlib import Path

from scripts.utils import parse_skill_md, safe_path, workspace_root


def find_project_root() -> Path:
    """Require an explicit project-local command directory; never discover a parent."""
    current = workspace_root(Path.cwd())
    if not safe_path(current, current / ".claude").is_dir():
        raise ValueError("run from a disposable project containing its own .claude directory")
    return current


def selected_copy(tool_name: str | None, tool_input: object, clean_name: str, skill_name: str) -> str | None:
    """Which copy of the skill a tool call selects: "candidate", "installed" for another copy, or None."""
    if tool_name not in ("Skill", "Read") or not isinstance(tool_input, dict):
        return None
    target = str(tool_input.get("skill" if tool_name == "Skill" else "file_path", ""))
    if clean_name in target:
        return "candidate"
    installed = (target.split(":")[-1] == skill_name if tool_name == "Skill"
                 else Path(target).parts[-2:] == (skill_name, "SKILL.md"))
    return "installed" if installed else None


def run_single_query(
    query: str,
    skill_name: str,
    skill_description: str,
    timeout: int,
    project_root: str,
    model: str | None = None,
) -> str:
    """Run a single query and return the first copy of the skill it selected.

    Returns "candidate" for the description under test, "installed" for another
    copy of the same skill, or "none". Raises TimeoutError without an outcome.

    Creates a command file in .claude/commands/ so it appears in Claude's
    available_skills list, then runs `claude -p` with the raw query.
    Uses --include-partial-messages to detect triggering early from
    stream events (content_block_start) rather than waiting for the
    full assistant message, which only arrives after tool execution.
    """
    unique_id = uuid.uuid4().hex[:8]
    clean_name = f"{skill_name}-skill-{unique_id}"
    project_commands_dir = Path(project_root) / ".claude" / "commands"
    command_file = project_commands_dir / f"{clean_name}.md"

    try:
        safe_path(Path(project_root), command_file, exists=False)
        project_commands_dir.mkdir(parents=True, exist_ok=True)
        # Use YAML block scalar to avoid breaking on quotes in description
        indented_desc = "\n  ".join(skill_description.split("\n"))
        command_content = (
            f"---\n"
            f"description: |\n"
            f"  {indented_desc}\n"
            f"---\n\n"
            f"# {skill_name}\n\n"
            f"This skill handles: {skill_description}\n"
        )
        command_file.write_text(command_content, encoding="utf-8")

        cmd = [
            "claude",
            "-p", query,
            "--output-format", "stream-json",
            "--verbose",
            "--include-partial-messages",
        ]
        if model:
            cmd.extend(["--model", model])

        # Remove CLAUDECODE env var to allow nesting claude -p inside a
        # Claude Code session. The guard is for interactive terminal conflicts;
        # programmatic subprocess usage is safe.
        env = {k: v for k, v in os.environ.items() if k != "CLAUDECODE"}

        process = subprocess.Popen(
            cmd,
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            cwd=project_root,
            env=env,
            start_new_session=True,
        )

        start_time = time.time()
        buffer = ""
        # Track state for stream event detection
        pending_tool_name = None
        accumulated_json = ""
        selected = None
        finished = False

        try:
            while time.time() - start_time < timeout:
                if process.poll() is not None and process.returncode:
                    raise RuntimeError("claude process failed; trigger result is unknown")
                exited = False
                ready, _, _ = select.select([process.stdout], [], [], min(1.0, max(0, timeout-(time.time()-start_time))))
                if not ready:
                    continue
                chunk = os.read(process.stdout.fileno(), 8192)
                if chunk:
                    buffer += chunk.decode("utf-8", errors="replace")
                else:
                    try:
                        process.wait(timeout=max(0.1, timeout-(time.time()-start_time)))
                    except subprocess.TimeoutExpired as error:
                        raise TimeoutError("claude trigger evaluation timed out") from error
                    if process.returncode:
                        raise RuntimeError("claude process failed; trigger result is unknown")
                    exited = True
                    buffer += "\n"

                while "\n" in buffer:
                    line, buffer = buffer.split("\n", 1)
                    line = line.strip()
                    if not line:
                        continue

                    try:
                        event = json.loads(line)
                    except json.JSONDecodeError:
                        continue

                    # Early detection via stream events
                    if event.get("type") == "stream_event":
                        se = event.get("event", {})
                        se_type = se.get("type", "")

                        if se_type == "content_block_start":
                            cb = se.get("content_block", {})
                            tool_name = cb.get("name") if cb.get("type") == "tool_use" else None
                            pending_tool_name = tool_name if tool_name in ("Skill", "Read") else None
                            accumulated_json = ""

                        elif se_type == "content_block_delta" and pending_tool_name:
                            delta = se.get("delta", {})
                            if delta.get("type") == "input_json_delta":
                                accumulated_json += delta.get("partial_json", "")

                        elif se_type in ("content_block_stop", "message_stop"):
                            try:
                                tool_input = json.loads(accumulated_json or "{}")
                            except json.JSONDecodeError:
                                tool_input = {}
                            selected = selected or selected_copy(pending_tool_name, tool_input, clean_name, skill_name)
                            pending_tool_name = None
                            accumulated_json = ""

                    # Fallback: full assistant message
                    elif event.get("type") == "assistant":
                        message = event.get("message", {})
                        for content_item in message.get("content", []):
                            if content_item.get("type") != "tool_use":
                                continue
                            selected = selected or selected_copy(content_item.get("name"), content_item.get("input"),
                                                                 clean_name, skill_name)

                    elif event.get("type") == "result":
                        if event.get("is_error") or str(event.get("subtype", "")).startswith("error"):
                            raise RuntimeError("claude reported an error; trigger result is unknown")
                        finished = True
                        break
                # Stop at the first selection or the final result, unless the run is already known to have failed.
                # ponytail: a failure that shows up later is missed; waiting for it would pay for the rest of the run.
                if selected or finished:
                    if process.poll():
                        raise RuntimeError("claude process failed; trigger result is unknown")
                    return selected or "none"
                if exited:
                    raise RuntimeError("claude ended without a trigger result")
            raise TimeoutError("claude trigger evaluation timed out")
        finally:
            # Clean up process on any exit path (return, exception, timeout)
            try:
                os.killpg(process.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
            process.wait()
    finally:
        if command_file.exists():
            command_file.unlink()


def summarize(results: list[dict]) -> dict:
    """Count verdicts; a query without one is neither passed nor failed."""
    verdicts = [r["pass"] for r in results]
    return {"total": len(verdicts), "passed": verdicts.count(True), "failed": verdicts.count(False),
            "inconclusive": verdicts.count(None)}


def run_eval(
    eval_set: list[dict],
    skill_name: str,
    description: str,
    num_workers: int,
    timeout: int,
    project_root: Path,
    runs_per_query: int = 1,
    trigger_threshold: float = 0.5,
    model: str | None = None,
) -> dict:
    """Run the full eval set and return results.

    A timed-out run, or one that selected an installed copy, says nothing about
    this description. Such runs are counted apart, and `pass` is None unless the
    verdict would be the same whatever they had shown.
    """
    if (not isinstance(eval_set, list) or not eval_set
            or any(not isinstance(item, dict) or not isinstance(item.get("query"), str)
                   or not item["query"].strip() or type(item.get("should_trigger")) is not bool
                   for item in eval_set)):
        raise ValueError("eval set requires nonempty queries with boolean should_trigger")
    if len({item["query"] for item in eval_set}) != len(eval_set):
        raise ValueError("eval set has a duplicate query; use --runs-per-query to repeat one")
    if min(num_workers, timeout, runs_per_query) < 1 or not 0 <= trigger_threshold <= 1:
        raise ValueError("positive limits and a trigger threshold between zero and one are required")
    results = []

    with ProcessPoolExecutor(max_workers=num_workers) as executor:
        future_to_info = {}
        for item in eval_set:
            for run_idx in range(runs_per_query):
                future = executor.submit(
                    run_single_query,
                    item["query"],
                    skill_name,
                    description,
                    timeout,
                    str(project_root),
                    model,
                )
                future_to_info[future] = (item, run_idx)

        query_outcomes: dict[str, list[str]] = {}
        query_items: dict[str, dict] = {}
        for future in as_completed(future_to_info):
            item, _ = future_to_info[future]
            query = item["query"]
            query_items[query] = item
            try:
                outcome = future.result()
            except TimeoutError:
                outcome = "timeout"
            except Exception as e:
                raise RuntimeError("trigger evaluation failed; no benchmark produced") from e
            query_outcomes.setdefault(query, []).append(outcome)

    for query, outcomes in query_outcomes.items():
        should_trigger = query_items[query]["should_trigger"]
        triggers = outcomes.count("candidate")
        runs = triggers + outcomes.count("none")
        unknown = len(outcomes) - runs
        # Would the query count as triggered if every unknown run missed, or if every one hit?
        lowest, highest = (count / len(outcomes) >= trigger_threshold for count in (triggers, triggers + unknown))
        results.append({
            "query": query,
            "should_trigger": should_trigger,
            "trigger_rate": triggers / runs if runs else None,
            "triggers": triggers,
            "runs": runs,
            "timeouts": outcomes.count("timeout"),
            "installed_triggers": outcomes.count("installed"),
            "pass": lowest == should_trigger if runs and lowest == highest else None,
        })

    return {
        "skill_name": skill_name,
        "description": description,
        "results": results,
        "summary": summarize(results),
    }


def main():
    parser = argparse.ArgumentParser(description="Run trigger evaluation for a skill description")
    parser.add_argument("--eval-set", required=True, help="Path to eval set JSON file")
    parser.add_argument("--skill-path", required=True, help="Path to skill directory")
    parser.add_argument("--description", default=None, help="Override description to test")
    parser.add_argument("--num-workers", type=int, default=1, help="Number of parallel workers")
    parser.add_argument("--timeout", type=int, default=30, help="Timeout per query in seconds")
    parser.add_argument("--runs-per-query", type=int, default=3, help="Number of runs per query")
    parser.add_argument("--trigger-threshold", type=float, default=0.5, help="Trigger rate threshold")
    parser.add_argument("--model", default=None, help="Model to use for claude -p (default: user's configured model)")
    parser.add_argument("--verbose", action="store_true", help="Print progress to stderr")
    args = parser.parse_args()

    eval_set = json.loads(Path(args.eval_set).read_text(encoding="utf-8"))
    skill_path = Path(args.skill_path)

    if not (skill_path / "SKILL.md").exists():
        print(f"Error: No SKILL.md found at {skill_path}", file=sys.stderr)
        sys.exit(1)

    name, original_description, content = parse_skill_md(skill_path)
    description = args.description or original_description
    project_root = find_project_root()

    if args.verbose:
        print(f"Evaluating: {description}", file=sys.stderr)

    output = run_eval(
        eval_set=eval_set,
        skill_name=name,
        description=description,
        num_workers=args.num_workers,
        timeout=args.timeout,
        project_root=project_root,
        runs_per_query=args.runs_per_query,
        trigger_threshold=args.trigger_threshold,
        model=args.model,
    )

    if args.verbose:
        summary = output["summary"]
        print(f"Results: {summary['passed']}/{summary['total']} passed", file=sys.stderr)
        for r in output["results"]:
            status = {True: "PASS", False: "FAIL", None: "UNKNOWN"}[r["pass"]]
            rate_str = f"{r['triggers']}/{r['runs']}"
            print(f"  [{status}] rate={rate_str} expected={r['should_trigger']}: {r['query'][:70]}", file=sys.stderr)

    print(json.dumps(output, indent=2))
    if output["summary"]["inconclusive"]:
        print(f"{output['summary']['inconclusive']} inconclusive: raise --timeout for `timeouts`, and disable the "
              "installed copy in this project for `installed_triggers`", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
