"""Validate multilingual birthday catalog entries against required schema rules."""

import json
import sys
from pathlib import Path

REQUIRED_KEYS = {
    "id",
    "language",
    "country",
    "rtl",
    "song_title",
    "copyright_status",
    "melody_id",
    "azure_tts_voice",
    "greeting_spoken",
    "lyrics_lines",
    "youtube_title_template",
    "youtube_tags",
}


def validate_catalog(path_str: str) -> int:
    data = json.loads(Path(path_str).read_text(encoding="utf-8"))
    if not isinstance(data, list) or not data:
        print("ERROR: Catalog must be a non-empty JSON array.")
        return 1

    errors = 0
    seen_ids = set()
    for idx, entry in enumerate(data):
        missing = REQUIRED_KEYS - set(entry.keys())
        entry_id = entry.get("id", f"index-{idx}")
        if missing:
            print(f"[{entry_id}] Missing keys: {sorted(missing)}")
            errors += 1
        if entry_id in seen_ids:
            print(f"[{entry_id}] Duplicate id")
            errors += 1
        seen_ids.add(entry_id)

        if "{NAME}" not in entry.get("greeting_spoken", ""):
            print(f"[{entry_id}] greeting_spoken missing {{NAME}} placeholder")
            errors += 1
        if "{NAME}" not in entry.get("youtube_title_template", ""):
            print(f"[{entry_id}] youtube_title_template missing {{NAME}} placeholder")
            errors += 1

        lines = entry.get("lyrics_lines", [])
        if not any("{NAME}" in line.get("native", "") for line in lines):
            print(f"[{entry_id}] lyrics_lines missing {{NAME}} placeholder in native text")
            errors += 1

        if entry.get("copyright_status") not in {"public_domain", "copyright_restricted"}:
            print(f"[{entry_id}] invalid copyright_status: {entry.get('copyright_status')}")
            errors += 1

    if errors == 0:
        print(f"OK: {len(data)} entries validated cleanly.")
    return 1 if errors else 0


if __name__ == "__main__":
    target = sys.argv[1] if len(sys.argv) > 1 else "data/languages.json"
    sys.exit(validate_catalog(target))
