"""The Space with a stand-in for Patram, to try the whole path without a GPU.

python model/space/fake.py     needs: pip install gradio
"""

import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

from extraction import Generation, load_prompt, read_page  # noqa: E402
from jobs import Jobs  # noqa: E402
from server import build  # noqa: E402

SECONDS = 4


def generate(image, prompt: str) -> Generation:
    time.sleep(SECONDS)
    return Generation('{"grand_total": "19,647.00"}', 100, 50, False)


def read(image: bytes, prompt: str) -> dict:
    return read_page(image, load_prompt(prompt), generate).to_dict()


if __name__ == "__main__":
    build(Jobs(read)).launch(server_name="127.0.0.1")
