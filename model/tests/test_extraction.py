import io

import pytest
from extraction import Generation, load_prompt, parse_json_object, read_page
from PIL import Image


def png(size=(20, 10)) -> bytes:
    buffer = io.BytesIO()
    Image.new("RGB", size, "white").save(buffer, "PNG")
    return buffer.getvalue()


def fake_model(text, hit_limit=False):
    def generate(image, prompt):
        assert image.mode == "RGB"
        assert prompt == "prompt"
        return Generation(text, 100, 50, hit_limit)

    return generate


def test_reads_json_without_changing_it():
    read = read_page(png(), "prompt", fake_model('{"grand_total": "1,200", "igst": null}'))
    assert read.data == {"grand_total": "1,200", "igst": None}
    assert (read.error, read.input_tokens, read.output_tokens) == (None, 100, 50)


@pytest.mark.parametrize(
    "text", ['```json\n{"a": 1}\n```', 'Here it is: {"a": 1} Done {x}', '\n{"a": 1}']
)
def test_finds_json_inside_other_text(text):
    assert parse_json_object(text) == {"a": 1}


@pytest.mark.parametrize("text", ["", "I cannot read this", '{"a": 1', "{'a': 1}", "[1, 2]"])
def test_broken_json_is_an_error_not_a_guess(text):
    read = read_page(png(), "prompt", fake_model(text))
    assert (read.data, read.error, read.raw_text) == (None, "no_json", text)


def test_reports_cut_off_output():
    assert read_page(png(), "prompt", fake_model('{"a": ', True)).error == "output_cut_off"


def must_not_run(image, prompt):
    raise AssertionError("the model must not run")


def test_bad_images_never_reach_the_model(monkeypatch):
    assert read_page(b"not an image", "prompt", must_not_run).error == "image_unreadable"
    monkeypatch.setattr("extraction.MAX_IMAGE_PIXELS", 100)
    assert read_page(png(), "prompt", must_not_run).error == "image_too_large"
    monkeypatch.setattr("extraction.MAX_IMAGE_BYTES", 10)
    assert read_page(png(), "prompt", must_not_run).error == "image_too_large"


def test_prompt_versions():
    assert "place_of_supply" not in load_prompt("v1")
    assert "place_of_supply" in load_prompt("v2")
    assert "round_off" in load_prompt("v2")
