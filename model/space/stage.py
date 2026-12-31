"""Collects the files the Space needs into model/space/dist, ready to upload.

python model/space/stage.py
"""

import shutil
from pathlib import Path

SPACE = Path(__file__).parent
MODEL = SPACE.parent
DIST = SPACE / "dist"
FILES = [
    *(SPACE / name for name in ("app.py", "jobs.py", "server.py", "requirements.txt", "README.md")),
    *(MODEL / name for name in ("extraction.py", "patram.py")),
]


def stage() -> None:
    shutil.rmtree(DIST, ignore_errors=True)
    DIST.mkdir()
    for file in FILES:
        shutil.copy(file, DIST)
    shutil.copytree(MODEL / "prompts", DIST / "prompts")
    print(f"Ready to upload: {DIST}")


if __name__ == "__main__":
    stage()
