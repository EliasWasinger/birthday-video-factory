"""Daily publisher driven by data/upload_queue.json.

1. Countries first: up to settings.generic_per_run languages from "pending" (generic sung video + Short).
2. Only when no country is pending: up to settings.named_per_run popular-name versions, round-robin
   across published languages, using names whose sung track already exists.
A failure stops the batch (upload limit, quota, transient error); the item stays queued for the next run.
Video IDs are recorded and docs/STATUS.md is regenerated after every run."""

from __future__ import annotations

import json
import os
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from lyrics import song_slug  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
QUEUE = ROOT / "data" / "upload_queue.json"
CATALOG = ROOT / "data" / "languages.json"
STATUS = ROOT / "docs" / "STATUS.md"


def has_track(lang: str, name: str = "") -> bool:
    base = ROOT / "assets" / "songs" / lang / song_slug(name)
    return any(base.with_suffix(ext).exists() for ext in (".opus", ".wav"))


def job_dir(lang: str, name: str) -> Path:
    if not name:
        return ROOT / "out" / f"generic-{lang}"
    return ROOT / "out" / f"manual-{lang}-{''.join(c for c in name if c.isalnum())}"


def publish(lang: str, name: str) -> dict | None:
    env = {**os.environ, "INPUT_LANGUAGE_ID": lang, "INPUT_NAME": name, "INPUT_GENERIC": "false" if name else "true"}
    print(f"[queue] Publishing {lang} {name or '(generic)'}")
    if subprocess.run([sys.executable, "scripts/run_pipeline.py"], cwd=ROOT, env=env).returncode != 0:
        return None
    ids_file = job_dir(lang, name) / "youtube_ids.json"
    return json.loads(ids_file.read_text(encoding="utf-8")) if ids_file.exists() else {}


def next_named(queue: dict, catalog: dict[str, dict]) -> list[tuple[str, str]]:
    """Round-robin: every published language gets its 1st name before any gets its 2nd."""
    done = set(queue["named_uploaded"])
    langs = [lang for lang in queue["uploaded"] if catalog.get(lang, {}).get("popular_names")]
    depth = max((len(catalog[lang]["popular_names"]) for lang in langs), default=0)
    picks = []
    for i in range(depth):
        for lang in langs:
            names = catalog[lang]["popular_names"]
            if i < len(names):
                key = f"{lang}:{names[i]['native']}"
                if key not in done and has_track(lang, names[i]["native"]):
                    picks.append((lang, names[i]["native"]))
    return picks


def write_status(queue: dict, catalog: dict[str, dict]) -> None:
    def links(key: str) -> str:
        ids = queue["videos"].get(key) or {}
        return " · ".join(f"[{fmt}](https://youtu.be/{vid})" for fmt, vid in ids.items() if vid) or "-"

    total_names = sum(len(catalog[lang].get("popular_names", [])) for lang in queue["uploaded"] + queue["pending"])
    lines = [
        "# Channel status",
        "",
        f"_Updated {datetime.now(timezone.utc):%Y-%m-%d %H:%M} UTC by the Daily upload workflow._",
        "",
        f"- Countries published: **{len(queue['uploaded'])}**, pending: **{len(queue['pending'])}**",
        f"- Name versions published: **{len(queue['named_uploaded'])}** of {total_names}",
        f"- Pace: {queue['settings']['generic_per_run']} countries/day, then {queue['settings']['named_per_run']} name versions/day",
        "",
        "## Countries",
        "",
        "| Language | Song | Videos |",
        "|---|---|---|",
    ]
    for lang in queue["uploaded"]:
        lines.append(f"| {lang} | {catalog[lang]['song_title'].split('(')[0].strip()} | {links(lang)} |")
    for lang in queue["pending"]:
        lines.append(f"| {lang} | {catalog[lang]['song_title'].split('(')[0].strip()} | pending{'' if has_track(lang) else ' (song not generated yet)'} |")
    if queue["named_uploaded"]:
        lines += ["", "## Name versions", "", "| Version | Videos |", "|---|---|"]
        lines += [f"| {key} | {links(key)} |" for key in queue["named_uploaded"]]
    STATUS.parent.mkdir(exist_ok=True)
    STATUS.write_text("\n".join(lines) + "\n", encoding="utf-8")


def main() -> None:
    queue = json.loads(QUEUE.read_text(encoding="utf-8"))
    queue.setdefault("named_uploaded", [])
    queue.setdefault("videos", {})
    queue.setdefault("settings", {"generic_per_run": 3, "named_per_run": 2})
    catalog = {e["id"]: e for e in json.loads(CATALOG.read_text(encoding="utf-8"))}
    settings = queue["settings"]

    def save() -> None:
        QUEUE.write_text(json.dumps(queue, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    if queue["pending"]:
        for lang in list(queue["pending"])[: int(settings["generic_per_run"])]:
            if not has_track(lang):
                print(f"[queue] {lang}: sung track not generated yet, trying the next one")
                continue
            ids = publish(lang, "")
            if ids is None:
                print(f"[queue] {lang} failed; stopping this batch")
                break
            queue["pending"].remove(lang)
            queue["uploaded"].append(lang)
            queue["videos"][lang] = ids
            save()
    else:
        for lang, name in next_named(queue, catalog)[: int(settings["named_per_run"])]:
            ids = publish(lang, name)
            if ids is None:
                print(f"[queue] {lang}:{name} failed; stopping this batch")
                break
            key = f"{lang}:{name}"
            queue["named_uploaded"].append(key)
            queue["videos"][key] = ids
            save()

    save()
    write_status(queue, catalog)
    print(f"[queue] countries pending: {len(queue['pending'])}, name versions published: {len(queue['named_uploaded'])}")


if __name__ == "__main__":
    main()
