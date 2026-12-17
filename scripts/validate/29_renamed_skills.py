# update-installs.py moves aliases and copies of a renamed toolkit skill (takeover is now refresh).
with tempfile.TemporaryDirectory(prefix="takeover-") as renamed_tmp:  # a root holding the old name stays put
    renamed_tmp = pathlib.Path(renamed_tmp)
    renamed_cache = renamed_tmp / "plugins" / "cache" / "srulik-toolkit" / "srulik-toolkit"
    renamed_source = renamed_tmp / "source"
    for renamed_base, renamed_name in [(renamed_cache / "1.0.0", "takeover"), (renamed_cache / "1.1.0", "takeover"), (renamed_cache / "2.0.0", "refresh"), (renamed_source, "refresh")]:
        update_skill(renamed_base / "skills", renamed_name, f"{renamed_base.name} {renamed_name}")
    renamed_aliases, renamed_copies = renamed_tmp / "aliases", renamed_tmp / "copies"
    renamed_aliases.mkdir()
    update_skill(renamed_copies, "takeover", "1.0.0 takeover", "takeover")
    renamed_old = renamed_cache / "1.0.0" / "skills" / "takeover"
    renamed_links = True
    try:
        os.symlink(renamed_old, renamed_aliases / "takeover", target_is_directory=True)
    except OSError:
        renamed_links = False  # Windows without symlink rights
    for renamed_version, renamed_expected in [("1.1.0", "takeover"), ("2.0.0", "refresh")]:
        update_module.problems.clear()
        update_module.repoint_aliases([renamed_aliases], {str(renamed_cache) + os.sep: renamed_version}, False)
        if update_module.problems or renamed_links and pathlib.Path(update_module.link_target(renamed_aliases / "takeover")) != renamed_cache / renamed_version / "skills" / renamed_expected:
            raise SystemExit(f"update-installs.py must keep a takeover alias on a version that has it, else move it to refresh: {update_module.problems}")
    update_module.problems.clear()
    update_module.refresh_copies([renamed_copies], renamed_source, {str(renamed_cache) + os.sep: "2.0.0"}, False)
    renamed_text = (renamed_copies / "takeover" / "SKILL.md").read_text(encoding="utf-8")
    if update_module.problems or "name: takeover" not in renamed_text or "source refresh" not in renamed_text:
        raise SystemExit(f"update-installs.py must refresh a takeover copy from refresh and keep its name: {update_module.problems}")
    update_skill(renamed_cache / "2.1.0" / "skills", "refresh", "source refresh")
    update_skill(renamed_source / "skills", "refresh", "next refresh")
    update_module.refresh_copies([renamed_copies], renamed_source, {str(renamed_cache) + os.sep: "2.1.0"}, False)
    renamed_text = (renamed_copies / "takeover" / "SKILL.md").read_text(encoding="utf-8")
    if update_module.problems or "name: takeover" not in renamed_text or "next refresh" not in renamed_text:
        raise SystemExit(f"update-installs.py must keep refreshing a migrated takeover copy: {update_module.problems}")
