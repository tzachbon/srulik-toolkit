import hashlib

stop_input = {"hook_event_name": "Stop", "stop_hook_active": False}
for message in [
    "Blocked: GitHub sign-in needs an approved email code.",
    "Blocked: no access to GitHub.",
    "Blocked: not authenticated.",
    "I'm blocked by a missing repository permission.",
    "I can’t proceed with the available access.",
]:
    output = json.loads(stop_check(stop_input | {"last_assistant_message": message}))
    if output.get("decision") != "block" or "authorized route" not in output.get("reason", ""):
        raise SystemExit(f"Stop hook did not deliver recovery context for {message!r}")
for message in [
    "Completed: the GitHub login works.",
    "Completed: the task was blocked earlier, but the login now works.",
    "Blocked: none; all checks passed.",
    "**Blocked:** none; all checks passed.",
    "Previously blocked by login; this is resolved.",
    "Blocked: missing permission (resolved).",
    "Blocked: missing permission.\nResolved: signed in successfully; task complete.",
    "Example output:\n```text\nBlocked: a missing permission.\n```\nThe task is complete.",
]:
    if stop_check(stop_input | {"last_assistant_message": message}):
        raise SystemExit(f"Stop hook misclassified completed work: {message!r}")
blocked_input = stop_input | {"last_assistant_message": "Blocked: access is unavailable."}
if stop_check(blocked_input | {"stop_hook_active": True}):
    raise SystemExit("Stop hook must allow the second stop")
if stop_check(blocked_input, disabled=True):
    raise SystemExit("Stop hook opt-out must be silent")
if stop_check(stop_input) or stop_check(blocked_input | {"hook_event_name": "SubagentStop"}) or stop_check("{"):
    raise SystemExit("Stop hook must fail open on missing, unrelated, or malformed input")
deferred = "Baseline captured.\n\n**Next:**\n1. Idle draw-count baseline.\n2. Judge calibration."
for message in [deferred, "Done with wave 1.\n## Next steps\n- run the judges", "Next: run the full suite."]:
    output = json.loads(stop_check(stop_input | {"last_assistant_message": message}))
    if output.get("decision") != "block" or "not a stopping point" not in output.get("reason", ""):
        raise SystemExit(f"Stop hook did not push back on deferred work: {message!r}")
for message in [
    deferred + "\nWaiting on: owner approval for the Depot run.",
    "WAITING: checks pending.\nNext: merge once green.",
    "Blocked: missing permission.\nNext: retry after access.",
    "Example:\n```text\nNext: something\n```\nThe task is complete.",
    "The next release ships Friday.",
]:
    output = stop_check(stop_input | {"last_assistant_message": message})
    if output and "not a stopping point" in output:
        raise SystemExit(f"Deferred-work check fired on a waiting or unrelated message: {message!r}")
deferred_input = stop_input | {"last_assistant_message": deferred}
if stop_check(deferred_input | {"stop_hook_active": True}):
    raise SystemExit("Deferred-work check must allow the second stop")
env_off = os.environ.copy(); env_off["SRULIK_TOOLKIT_DEFERRED_STOP"] = "0"
if subprocess.run([node, str(plugin / "hooks" / "blocked-stop.js")], input=json.dumps(deferred_input), env=env_off, capture_output=True, text=True, encoding="utf-8", timeout=30, check=True).stdout.strip():
    raise SystemExit("Deferred-work opt-out must be silent")
print("Blocked Stop hook passed")

requests = {}
class VersionHandler(BaseHTTPRequestHandler):
    def do_GET(self):
        requests[self.path] = requests.get(self.path, 0) + 1
        if self.path == "/slow":
            time.sleep(0.2)
        body = {"/equal": version, "/new": "9.9.9", "/bad": "not-a-version", "/slow": "9.9.9"}.get(self.path)
        self.send_response(200 if body else 404)
        self.end_headers()
        try:
            self.wfile.write((body or "missing").encode())
        except BrokenPipeError:
            pass
    def log_message(self, *_):
        pass

server = ThreadingHTTPServer(("127.0.0.1", 0), VersionHandler)
threading.Thread(target=server.serve_forever, daemon=True).start()
base_url = f"http://127.0.0.1:{server.server_port}"
hint_start = "Srulik Toolkit skills:"

def check(endpoint, data_root, timeout="2000", cursor=False):
    env = {k: v for k, v in os.environ.items() if k not in {"CURSOR_PLUGIN_ROOT", "PLUGIN_ROOT", "CLAUDE_PLUGIN_ROOT"}} | {
        "CURSOR_PLUGIN_ROOT" if cursor else "PLUGIN_ROOT": str(plugin),
        "PLUGIN_DATA": str(data_root),
        "SRULIK_TOOLKIT_VERSION_URL": base_url + endpoint,
        "SRULIK_TOOLKIT_VERSION_TIMEOUT_MS": timeout,
    }
    result = subprocess.run([node, str(plugin / "hooks" / "check-version.js")], env=env, capture_output=True, text=True, encoding="utf-8", timeout=30, check=True)
    stdout = result.stdout
    if cursor:
        try:
            payload = json.loads(stdout) if len(stdout.splitlines()) == 1 else None
        except json.JSONDecodeError:
            payload = None
        if not isinstance(payload, dict) or set(payload) != {"additional_context"}:
            raise SystemExit(f"Cursor startup output must be one additional_context object: {stdout}")
        stdout = payload["additional_context"] + "\n"
    if result.stderr or not stdout.startswith(hint_start):
        raise SystemExit(f"version checker did not preserve startup hint: {result.stderr or stdout}")
    advertised = set(stdout.splitlines()[0].split("skills: ", 1)[1].split(". Read", 1)[0].split(", "))
    if advertised != expected:
        raise SystemExit(f"startup hint differs from packaged skills: {sorted(advertised ^ expected)}")
    return stdout

with tempfile.TemporaryDirectory() as temporary:
    data = pathlib.Path(temporary)
    startup = check("/equal", data)
    advertised = startup.split(hint_start, 1)[1].split(". Read relevant skills", 1)[0].strip()
    if set(advertised.split(", ")) != expected:
        raise SystemExit("startup hint must advertise every packaged skill")
    if "is available" in startup:
        raise SystemExit("equal versions must not suggest an upgrade")
with tempfile.TemporaryDirectory() as temporary:
    data = pathlib.Path(temporary)
    if "9.9.9 is available" not in check("/new", data):
        raise SystemExit("version mismatch must suggest an upgrade")
    check("/new", data)
    if requests.get("/new") != 1:
        raise SystemExit("fresh cached version must prevent a second request")
with tempfile.TemporaryDirectory() as temporary:
    if "is available" in check("/equal", pathlib.Path(temporary), cursor=True):
        raise SystemExit("Cursor equal versions must not suggest an upgrade")
with tempfile.TemporaryDirectory() as temporary:
    if f"\nSrulik Toolkit {version} is installed; 9.9.9 is available" not in check("/new", pathlib.Path(temporary), cursor=True):
        raise SystemExit("Cursor version mismatch must join the upgrade notice to the hint")
with tempfile.TemporaryDirectory() as temporary:
    if "is available" in check("/bad", pathlib.Path(temporary)):
        raise SystemExit("invalid upstream version must be silent")
with tempfile.TemporaryDirectory() as temporary:
    if "is available" in check("/slow", pathlib.Path(temporary), "50"):
        raise SystemExit("timed-out upstream request must be silent")

def upgrade_notice(installed, upstream):
    """What the startup hook adds to its hint for an installed version and a fresh cached upstream version."""
    with tempfile.TemporaryDirectory() as temporary:
        for name, value in (("VERSION", installed), ("upstream-version", upstream)):
            (pathlib.Path(temporary) / name).write_text(value + "\n", encoding="utf-8")
        env = {k: v for k, v in os.environ.items() if k not in {"CURSOR_PLUGIN_ROOT", "CLAUDE_PLUGIN_ROOT"}} | {
            "PLUGIN_ROOT": temporary, "PLUGIN_DATA": temporary, "SRULIK_TOOLKIT_VERSION_URL": base_url + "/bad"}
        result = subprocess.run([node, str(plugin / "hooks" / "check-version.js")], env=env, capture_output=True, text=True, encoding="utf-8", timeout=30, check=True)
        return "\n".join(result.stdout.splitlines()[1:])

# The day-old cache can still hold the release before the installed one, so only a newer version is an upgrade.
# Oldest to newest, with the prerelease order from the example in semver.org rule 11.
release_order = ["0.9.0", "1.0.0-alpha", "1.0.0-alpha.1", "1.0.0-alpha.beta", "1.0.0-beta", "1.0.0-beta.2", "1.0.0-beta.11",
                 "1.0.0-rc.1", "1.0.0", "1.9.9", "1.10.0", "1.53.0", "1.53.1", "2.0.0"]
for older, newer in zip(release_order, release_order[1:]):
    stale_notice = upgrade_notice(newer, older)
    if stale_notice:
        raise SystemExit(f"an older upstream version must not be offered as an upgrade: {stale_notice}")
    if not upgrade_notice(older, newer).startswith(f"Srulik Toolkit {older} is installed; {newer} is available."):
        raise SystemExit(f"{newer} must be offered as an upgrade from {older}")
for installed, upstream in (("1.53.1", "1.53.1"), ("1.0.0-rc.1", "1.0.0-rc.1"), ("1.53.1", "1.53.1+build.7"), ("1.53.1+build.7", "1.53.1")):
    if upgrade_notice(installed, upstream):
        raise SystemExit(f"{upstream} has the same precedence as {installed} and must not be offered as an upgrade")
server.shutdown()
print("Startup version checker passed")

for relative in [
    "skills/to-project/EXTEND.md",
    "skills/create-plan/references/GLOSSARY-FORMAT.md",
    "skills/create-plan/references/ADR-FORMAT.md",
    "skills/create-plan/references/domain-modeling.md",
    "skills/to-project/templates.md",
    "skills/to-project/base-skills/capture-to-project/SKILL.md",
    "skills/to-project/base-skills/tidy-project/SKILL.md",
    "skills/review-pro-max/code-reviewer.md",
    "skills/tdd/tests.md",
    "skills/tdd/mocking.md",
    "skills/stop-slop/LICENSE",
    "skills/show-me/LICENSE",
    "skills/retro/LICENSE",
]:
    if not (plugin / relative).is_file():
        raise SystemExit(f"missing bundled resource: {relative}")

forbidden = [
    "autodesk",
    "zachbonfil",
    "bonfilz",
    "Team" + "Create",
    "Send" + "Message",
    "Task" + "Create",
    "Task" + "Update",
    "~/" + ".config/agent-rules",
    "~/" + ".claude",
    "~/" + ".codex",
    "AECCON-",
    "WPX-",
]
scan_env = {key: value for key, value in os.environ.items() if not key.startswith("GIT_")}
def scan_published(folder):
    # GIT_DIR and friends, set inside a git hook, would point at another repository.
    listed = subprocess.run(["git", "-C", str(folder), "ls-files", "-z", "--", "*.pyc"], capture_output=True, encoding="utf-8", env=scan_env)
    if listed.returncode and any((parent / ".git").exists() for parent in [folder.resolve(), *folder.resolve().parents]):
        raise SystemExit(f"git could not list committed bytecode: {listed.stderr.strip()}")
    tracked = {folder / name for name in listed.stdout.split("\0") if name}
    for path in folder.rglob("*"):
        # Untracked bytecode embeds its absolute source path and is never published (#81). Committed bytecode is.
        if not path.is_file() or (path.suffix == ".pyc" and path.parent.name == "__pycache__" and path not in tracked):
            continue
        text = path.read_text(encoding="utf-8", errors="ignore")
        if re.search(r"/Users/[A-Za-z0-9_.-]+|/home/[A-Za-z0-9_.-]+|[A-Za-z]:[\\/]Users[\\/]", text):
            raise SystemExit(f"personal filesystem path: {path.relative_to(folder)}")
        for token in forbidden:
            if token.lower() in text.lower():
                raise SystemExit(f"non-portable token {token!r}: {path.relative_to(folder)}")
        if path.suffix == ".md":
            # Example code may show paths for a user's project, not bundled resources.
            prose = re.sub(r"```.*?```|`[^`\n]+`", "", text, flags=re.DOTALL)
            for target in re.findall(r"\]\(([^)\s]+)\)", prose):
                if re.match(r"[a-zA-Z][a-zA-Z0-9+.-]*:", target) or target.startswith("#"):
                    continue
                resource = (path.parent / target.split("#", 1)[0]).resolve()
                if not resource.is_relative_to(plugin.resolve()) or not resource.exists():
                    raise SystemExit(f"missing or external bundled resource {target!r}: {path.relative_to(folder)}")

scan_published(skill_root)
# An earlier run's bytecode must not fail the next run, and a real personal path must still fail.
with tempfile.TemporaryDirectory() as temp_dir:
    scan_dir = pathlib.Path(temp_dir)
    (scan_dir / "__pycache__").mkdir()
    (scan_dir / "__pycache__" / "run.cpython-313.pyc").write_bytes(b"\0/home/" + b"someone/run.py")
    scan_published(scan_dir)
    (scan_dir / "__pycache__" / "note.md").write_text("/home/" + "someone", encoding="utf-8")
    try:
        scan_published(scan_dir)
    except SystemExit:
        pass
    else:
        raise SystemExit("the personal path scan missed a real path")
    (scan_dir / "__pycache__" / "note.md").unlink()
    for scan_git in (["init", "-q"], ["add", "-f", "."]):
        subprocess.run(["git", "-C", str(scan_dir), *scan_git], check=True, env=scan_env)
    try:
        scan_published(scan_dir)
    except SystemExit:
        pass
    else:
        raise SystemExit("the personal path scan missed committed bytecode")
    (scan_dir / ".git" / "index").write_bytes(b"")  # git now refuses to list files here
    try:
        scan_published(scan_dir)
    except SystemExit:
        pass
    else:
        raise SystemExit("the personal path scan passed although git could not list committed bytecode")

notice = (root / "NOTICE.md").read_text(encoding="utf-8")
license_text = (plugin / "skills" / "stop-slop" / "LICENSE").read_text(encoding="utf-8")
show_me_license = (plugin / "skills" / "show-me" / "LICENSE").read_text(encoding="utf-8")
retro_license = (plugin / "skills" / "retro" / "LICENSE").read_text(encoding="utf-8")
if not all(token in notice for token in ["2024 Zach Bonfil", "CodeRabbit", "Hardik Pandya", "MIT", "stop-slop/LICENSE", "HumanLayer", "2026", "https://github.com/humanlayer/skills", "show-me/LICENSE"]):
    raise SystemExit("missing source attribution in NOTICE.md")
if not all(token in license_text for token in ["MIT License", "2025 Hardik Pandya", "Permission is hereby granted", "THE SOFTWARE IS PROVIDED"]):
    raise SystemExit("missing retained stop-slop copyright or MIT terms")
if not all(token in show_me_license for token in ["MIT License", "Copyright (c) 2026 HumanLayer", "Permission is hereby granted", "THE SOFTWARE IS PROVIDED"]):
    raise SystemExit("missing retained show-me copyright or MIT terms")
if not all(token in notice for token in ["Matt Pocock", "https://github.com/mattpocock/skills", "retro/LICENSE"]):
    raise SystemExit("missing retro source attribution in NOTICE.md")
no_prose = plugin / "skills" / "no-prose"
# no-prose/SKILL.md is the upstream copy (blob fb8360ac759260d643a7e66bfb97d9ed2b7d07b4) with one change:
# disable-model-invocation set to false. .gitattributes pins it to LF so the blob matches on every OS.
for path, expected_blob in [(no_prose / "SKILL.md", "127c13f529d86ec9d120788cf27bf783704f2798"),
                            (skill_root / "principle-encode-lessons-in-structure" / "SKILL.md", "4a96f77fe70e36cb030f9c5efa142f66877bf58a")]:
    content = path.read_bytes()
    header = f"blob {len(content)}\0".encode("ascii")
    if hashlib.sha1(header + content).hexdigest() != expected_blob:
        raise SystemExit(f"{path.parent.name}/SKILL.md must match its pinned upstream blob")
if not all(token in notice for token in ["Lauren Tan", "https://github.com/cursor/plugins", "0a7e681e52d45436846fd182ca728e7d5b5f7435", "no-prose/LICENSE"]):
    raise SystemExit("missing no-prose source attribution in NOTICE.md")
if not all(token in (no_prose / "LICENSE").read_text(encoding="utf-8") for token in ["MIT License", "Copyright (c) 2026 Lauren Tan", "Permission is hereby granted", "THE SOFTWARE IS PROVIDED"]):
    raise SystemExit("missing retained no-prose copyright or MIT terms")
if not all(token in retro_license for token in ["MIT License", "Copyright (c) 2026 Matt Pocock", "Permission is hereby granted", "THE SOFTWARE IS PROVIDED"]):
    raise SystemExit("missing retained retro copyright or MIT terms")

tour = (skill_root / "tour" / "SKILL.md").read_text(encoding="utf-8")
tour_contract = [
    "Invoke `$research` for every tour",
    "very thorough",
    "chat-only output",
    "after the initial research",
    "materially change the tour's scope, chronology, or interpretation",
    "invoke `$show-me` for every completed tour",
    "Defer the chat visual format to `$show-me`'s host-capability routing",
    "never ASCII box-drawing or arrow art for flows, timelines, pipelines, or PR stacks",
    "Keep the visual embedded inside the temporary tour Markdown file in Markdown",
    "Leave every HTML rule to `$show-me`",
    "OS-managed temporary Markdown file outside the repository",
    "verified facts, user decisions, inferences, and unresolved gaps",
]
for token in tour_contract:
    if token not in tour:
        raise SystemExit(f"tour is missing contract phrase: {token}")
for token in ["Context-encode", "mermaid.min.js", "antiscript", "inline SVG", "OS-managed temporary path"]:
    if token in tour:
        raise SystemExit(f"tour must leave HTML rules to show-me: {token}")
for token in ["Bash(", "Claude", "Codex", "Cursor", "T3", "t3_", "html_preview", "html_render"]:
    if token in tour:
        raise SystemExit(f"tour core must stay host-neutral: {token}")

for skill_name in expected:
    if f"skills/{skill_name}/SKILL.md" not in readme:
        raise SystemExit(f"README is missing skill: {skill_name}")
if "Thirty focused skills" not in readme or "/hooks" not in readme:
    raise SystemExit("README must document thirty skills and Codex hook trust")

outcome_dod_contract = "Outcome and Definition of Done gate"
create_plan_text = (skill_root / "create-plan" / "SKILL.md").read_text(encoding="utf-8")
grilling_text = (skill_root / "create-plan" / "references" / "grilling.md").read_text(encoding="utf-8")
for relative, text in [
    ("skills/create-plan/SKILL.md", create_plan_text),
    ("skills/create-plan/references/grilling.md", grilling_text),
]:
    if outcome_dod_contract not in text:
        raise SystemExit(f"missing outcome and Definition of Done gate: {relative}")
    for required_phrase in [
        "Expected outcome",
        "Definition of Done",
        "separate grill questions",
        "occupy two slots",
        "authoritative",
        "Neither item may be deferred",
        "The readiness gate cannot pass while",
    ]:
        if required_phrase not in text:
            raise SystemExit(f"missing {required_phrase!r} from outcome and DoD contract: {relative}")
