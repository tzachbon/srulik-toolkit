# Skill copies, aliases and Cursor for update-installs.py: loaded into its namespace, which supplies
# fail, say, link_target, differing_files and CACHE_LINK. Kept apart only to keep each file small;
# --via sends both as one script.
import os
import re
import shutil
import tempfile
from pathlib import Path

RENAMED = {"takeover": "refresh"}  # renamed toolkit skills, old name to new


def repoint_aliases(folders, cache_roots, check):
    """Repoint skill symlinks into an older toolkit cache."""
    # ponytail: symlinks only, not Windows junctions; add those if one turns up.
    for folder in folders:
        if not folder.is_dir():
            continue
        for link in sorted(folder.iterdir()):
            match = CACHE_LINK.match(link_target(link)) if link.is_symlink() else None
            if not match or match.group(1) not in cache_roots or match.group(2) == cache_roots[match.group(1)]:
                continue
            target = match.group(1) + cache_roots[match.group(1)] + match.group(3)
            parts = re.split(r"([\\/])", match.group(3))  # ["", "/", "skills", "/", skill, ...]
            if not Path(target).exists() and parts[4] in RENAMED:
                parts[4] = RENAMED[parts[4]]
                target = match.group(1) + cache_roots[match.group(1)] + "".join(parts)
            if not Path(target).exists():
                fail(f"alias {link} points at {match.group(2)}; {target} does not exist")
            elif check:
                fail(f"alias {link} points at {match.group(2)}, not {cache_roots[match.group(1)]}")
            else:
                temporary = link.with_name("." + link.name + ".srulik-update")
                if temporary.is_symlink() or temporary.exists():
                    temporary.unlink()
                os.symlink(target, temporary, target_is_directory=True)
                try:
                    os.replace(temporary, link)
                except PermissionError:  # Windows keeps a directory symlink
                    os.unlink(link)
                    os.replace(temporary, link)
                say(f"  alias {link} now points at {target}")


def skill_differs(source, copy):
    """Whether a copy's files differ from source, except its own name line."""
    files = sorted(file.relative_to(source) for file in source.rglob("*") if file.is_file())
    if files != sorted(file.relative_to(copy) for file in copy.rglob("*") if file.is_file()):
        return True
    for relative in files:
        a, b = ((root / relative).read_bytes().replace(b"\r\n", b"\n") for root in (source, copy))
        if relative == Path("SKILL.md"):  # not bundled skills
            a, b = (re.sub(rb"^name:.*$", b"", text, count=1, flags=re.M) for text in (a, b))
        if a != b:
            return True
    return False


def refresh_copies(folders, plugin, cache_roots, check):
    """Refresh copies of toolkit skills that match an installed version."""
    versions = [Path(root) / version for root in cache_roots for version in os.listdir(root)]
    seen = set()
    for folder in folders:
        for skill in sorted(folder.iterdir()) if folder.is_dir() else []:
            source = plugin / "skills" / RENAMED.get(skill.name, skill.name)
            try:
                if not source.is_dir() or (skill.is_symlink() and CACHE_LINK.match(link_target(skill))):
                    continue
                real = skill.resolve()
                if real in seen or not (real / "SKILL.md").is_file() or not skill_differs(source, real):
                    continue
            except OSError as error:  # a Windows junction
                say(f"  note: skipped {skill}: {error}")
                continue
            seen.add(real)
            names = {skill.name, source.name}  # a renamed skill's copy may hold either name's content
            if not any((old / "skills" / n).is_dir() and not skill_differs(old / "skills" / n, real) for old in versions for n in names):
                say(f"  note: {skill} matches no installed toolkit version, left as is")
            elif check:
                fail(f"copied skill {skill} is out of date")
            elif not os.access(real.parent, os.W_OK):
                fail(f"copied skill {real} is out of date and not writable here; run as its owner to refresh it")
            else:
                name = re.search(rb"^name:.*$", (real / "SKILL.md").read_bytes(), re.M)
                fresh = real.with_name(f".{real.name}.srulik-update")
                try:
                    shutil.rmtree(fresh, ignore_errors=True)
                    shutil.copytree(source, fresh)
                    if name:
                        top = fresh / "SKILL.md"
                        top.write_bytes(re.sub(rb"^name:.*$", name.group(0), top.read_bytes(), count=1, flags=re.M))
                    shutil.copymode(real, fresh)  # e.g. a shared copy
                    shutil.rmtree(swap(fresh, real), ignore_errors=True)
                    say(f"  copied skill {real} refreshed")
                except OSError as error:
                    shutil.rmtree(fresh, ignore_errors=True)
                    fail(f"could not refresh copied skill {real}: {error}")


def swap(fresh, target):
    """Rename fresh into target's place, restoring target on failure. Returns the old copy."""
    old = target.with_name(f".{target.name}.srulik-before")
    if old.exists():
        raise OSError(f"{old} is left from an interrupted run")
    os.replace(target, old)
    try:
        os.replace(fresh, target)
    except OSError:
        os.replace(old, target)
        raise
    return old


def sync_cursor(plugin, check):
    """Cursor has no plugin updater: replace its local copy (CONTRIBUTING.md)."""
    copy = Path.home() / ".cursor" / "plugins" / "local" / "srulik-toolkit"
    if not copy.is_dir():
        return
    if plugin is None:
        fail(f"cursor copy {copy} not checked: no Claude Code or Codex source here")
        return
    if not differing_files(plugin, copy) and not differing_files(copy, plugin):
        say(f"cursor: {copy} matches the source")
        return
    if check:
        fail(f"cursor copy {copy} differs from the source")
        return
    fresh = copy.with_name(".srulik-toolkit.update")
    try:
        shutil.rmtree(fresh, ignore_errors=True)
        shutil.copytree(plugin, fresh)
        old = swap(fresh, copy)
        backup = Path(tempfile.mkdtemp(prefix="srulik-cursor-before-")) / "srulik-toolkit"
        shutil.move(str(old), str(backup))
    except OSError as error:
        shutil.rmtree(fresh, ignore_errors=True)
        return fail(f"cursor copy {copy}: {error}; a previous copy may remain beside it")
    say(f"cursor: replaced {copy} (previous copy at {backup}); reload Cursor windows")
