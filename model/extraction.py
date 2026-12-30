"""Host-independent part of the Patram reader: check the image, ask the model, parse its JSON."""

import io
import json
import time
from collections.abc import Callable
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any

from PIL import Image, ImageOps

MAX_IMAGE_BYTES = 8 * 1024 * 1024
MAX_IMAGE_PIXELS = 25_000_000
PROMPTS = Path(__file__).parent / "prompts"


@dataclass
class Generation:
    text: str
    input_tokens: int
    output_tokens: int
    hit_limit: bool


@dataclass
class Read:
    """One page read. `data` is exactly what the model returned; it is not corrected here."""

    data: dict[str, Any] | None
    error: str | None
    raw_text: str
    seconds: float
    input_tokens: int = 0
    output_tokens: int = 0

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


def load_prompt(version: str) -> str:
    return (PROMPTS / f"{version}.txt").read_text(encoding="utf-8").strip()


def open_image(data: bytes) -> Image.Image:
    if len(data) > MAX_IMAGE_BYTES:
        raise ValueError("image_too_large")
    try:
        image = Image.open(io.BytesIO(data), formats=["PNG", "JPEG", "WEBP"])
        if image.width * image.height > MAX_IMAGE_PIXELS:
            raise ValueError("image_too_large")
        return ImageOps.exif_transpose(image).convert("RGB")
    except (OSError, Image.DecompressionBombError) as error:
        raise ValueError("image_unreadable") from error


def parse_json_object(text: str) -> dict[str, Any] | None:
    """Finds the one JSON object in the model's text. Broken JSON is not repaired."""
    start = text.find("{")
    if start < 0:
        return None
    try:
        value, _ = json.JSONDecoder().raw_decode(text[start:])
    except json.JSONDecodeError:
        return None
    return value if isinstance(value, dict) else None


def read_page(
    image: bytes, prompt: str, generate: Callable[[Image.Image, str], Generation]
) -> Read:
    started = time.perf_counter()

    def elapsed() -> float:
        return round(time.perf_counter() - started, 3)

    try:
        page = open_image(image)
    except ValueError as error:
        return Read(None, str(error), "", elapsed())
    result = generate(page, prompt)
    data = parse_json_object(result.text)
    error = None
    if data is None:
        error = "output_cut_off" if result.hit_limit else "no_json"
    return Read(data, error, result.text, elapsed(), result.input_tokens, result.output_tokens)
