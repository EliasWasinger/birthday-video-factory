"""Publish the next N languages from data/upload_queue.json (generic sung video + Short each).
A language moves to "uploaded" only after its run succeeds; a failure stops the batch so the
daily upload limit or a transient error doesn't skip anything."""

import json
import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
QUEUE = ROOT / "data" / "upload_queue.json"


def main() -> None:
    queue = json.loads(QUEUE.read_text(encoding="utf-8"))
    batch = queue["pending"][: int(os.environ.get("LANGUAGES_PER_RUN", "2"))]
    for lang in batch:
        song = ROOT / "assets" / "songs" / lang / "generic.wav"
        if not song.exists():
            print(f"[queue] {lang}: no cached sung track yet, skipping for now")
            continue
        print(f"[queue] Publishing {lang}")
        result = subprocess.run(
            [sys.executable, "scripts/run_pipeline.py"], cwd=ROOT, env={**os.environ, "INPUT_LANGUAGE_ID": lang}
        )
        if result.returncode != 0:
            print(f"[queue] {lang} failed; stopping this batch")
            break
        queue["pending"].remove(lang)
        queue["uploaded"].append(lang)
        QUEUE.write_text(json.dumps(queue, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"[queue] pending: {queue['pending']}")


if __name__ == "__main__":
    main()
