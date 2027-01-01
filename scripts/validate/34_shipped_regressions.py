# Breakages that reached main and that no other part would catch again. Each entry names the change that fixed it.
import ast

# Windows picks a local code page when a text file or a subprocess pipe names no encoding, so skill-creator crashed
# there on a check mark. Python 3.15 defaults to UTF-8, which hides this from CI, so check the source instead.
def missing_encoding(source):
    """Lines that read or write text without naming an encoding: read_text, write_text, open, and text-mode pipes."""
    found = []
    for node in ast.walk(ast.parse(source)):
        if not isinstance(node, ast.Call):
            continue
        name = getattr(node.func, "attr", getattr(node.func, "id", None))
        named = {keyword.arg: getattr(keyword.value, "value", None) for keyword in node.keywords}
        method = isinstance(node.func, ast.Attribute)
        # positions of mode and encoding: open(file, mode, buffering, encoding) against path.open(mode, buffering, encoding)
        mode_at, encoding_at = {"read_text": (None, 0), "write_text": (None, 1)}.get(name, (0, 2) if method else (1, 3))
        mode = named.get("mode") or next((getattr(arg, "value", "") for arg in node.args[mode_at:mode_at + 1]), "") if name == "open" else ""
        if "encoding" in named or (name in ("read_text", "write_text", "open") and len(node.args) > encoding_at):
            continue
        text_open = name == "open" and "b" not in str(mode) and not (method and getattr(node.func.value, "id", "") in ("webbrowser", "os"))
        if name in ("read_text", "write_text") or text_open or named.get("text") or named.get("universal_newlines"):
            found.append(node.lineno)
    return found


for reg_bad in ["p.read_text()", "p.write_text(x)", "open(p)", "open(p, 'w')", "p.open('w')", "run(a, text=True)", "run(a, text=1)"]:
    if not missing_encoding(reg_bad):
        raise SystemExit(f"the encoding check misses: {reg_bad}")
for reg_good in ["p.read_text('utf-8')", "p.write_text(x, encoding='utf-8')", "open(p, 'rb')", "open(p, mode='rb')", "p.open('rb')",
                 "open(p, 'r', -1, 'utf-8')", "run(a, text=True, encoding='utf-8')", "run(a)", "webbrowser.open(url)"]:
    if missing_encoding(reg_good):
        raise SystemExit(f"the encoding check wrongly flags: {reg_good}")
for reg_file in [*(root / "scripts").rglob("*.py"), *(root / "plugins").rglob("*.py")]:
    for reg_line in missing_encoding(reg_file.read_text(encoding="utf-8")):
        raise SystemExit(f'{reg_file.relative_to(root).as_posix()}:{reg_line}: name encoding="utf-8", or Windows uses a local code page')

# Instructions that fixed a shipped failure but had no check, so an edit could drop them unnoticed.
# file: [(the change that fixed it, a phrase that carries the fix)]
reg_rules = {
    "create-plan/SKILL.md": [("#11", '"minimal" means avoiding unnecessary complexity, not limiting ambition')],
    "pr-babysit/SKILL.md": [
        ("#24", "disclose unavailable quota or a required model's absence instead of silently substituting"),
        ("#25", "On another host, show the capability mapping, label it untested, and obtain confirmation before starting")],
    "agent-swarm/SKILL.md": [("#103", "Use `cheap` only when the owner asks for it. A short task is not a cheap task")],
    # An abstract description was never picked in about 1,864 sessions: keep the concrete requests that load it.
    "stay-in-scope/SKILL.md": [("#126", "on every request to review, fix, implement, add, or draft something"),
                               ("#126", "whenever the user says stop, too much, out of scope, or only do X")],
    "agent-swarm/graphs/task.yaml": [("#83", "Work in your own worktree on your own branch, never switching the shared checkout's branch")],
    "agent-swarm/references/t3-code.md": [("#83", 'its own checkout with `isolation: "worktree"`')],
}
for reg_path, reg_phrases in reg_rules.items():
    reg_text = " ".join((skill_root / reg_path).read_text(encoding="utf-8").split())
    for reg_source, reg_phrase in reg_phrases:
        if reg_phrase not in reg_text:
            raise SystemExit(f"{reg_path} dropped the fix from {reg_source}: {reg_phrase}")
reg_t3 = (skill_root / "agent-swarm/references/t3-code.md").read_text(encoding="utf-8")
# The dated observation at the end may name the old command; the step that agents follow may not.
if re.search(r"(Run|sudo -n) `?aa-models usage|`sudo -n aa-models", next(line for line in reg_t3.splitlines() if line.startswith("| Read quota |"))):
    raise SystemExit("agent-swarm T3 reference must read quota through models.js: many hosts lack aa-models (#79)")

# An update must repair a live project install that the native updater left old (#129). The repair has its own test in
# 17_update_installs.py; this proves the update runs it.
import types
with tempfile.TemporaryDirectory() as reg_dir:
    reg_dir = pathlib.Path(reg_dir)
    reg_source = reg_dir / "source" / "plugins" / "srulik-toolkit"
    reg_cache = reg_dir / "plugins" / "cache" / "srulik-toolkit" / "srulik-toolkit" / "2.0.0"
    for reg_copy in (reg_source, reg_cache):
        (reg_copy / "skills").mkdir(parents=True)
        (reg_copy / "VERSION").write_text("2.0.0\n", encoding="utf-8")
    reg_records = [{"id": update_module.PLUGIN, "scope": "user", "installPath": str(reg_cache), "version": "2.0.0"},
                   {"id": update_module.PLUGIN, "scope": "project", "projectPath": str(reg_dir), "installPath": "/old", "version": "1.0.0"}]
    reg_calls = []
    reg_fakes = {"run": lambda args, *rest, **options: types.SimpleNamespace(returncode=0, stderr="", stdout=json.dumps(
                     [{"name": "srulik-toolkit", "installLocation": str(reg_dir / "source")}] if "marketplace" in args else reg_records)),
                 "repoint_projects": lambda home, stale, install, wanted: reg_calls.append(([r["projectPath"] for r in stale], str(install), wanted)),
                 "verify_claude": lambda *args: None}
    reg_saved = {name: getattr(update_module, name) for name in reg_fakes}
    reg_which, shutil.which = shutil.which, lambda name: name
    update_module.problems.clear()
    try:
        for reg_name, reg_fake in reg_fakes.items():
            setattr(update_module, reg_name, reg_fake)
        update_module.update_claude(False, {}, [])
    finally:
        shutil.which = reg_which
        for reg_name, reg_value in reg_saved.items():
            setattr(update_module, reg_name, reg_value)
    if update_module.problems or reg_calls != [([str(reg_dir)], str(reg_cache), "2.0.0")]:
        raise SystemExit(f"update-installs.py must repair a stale live project install: {reg_calls} {update_module.problems}")
print("Shipped regression guards passed")
