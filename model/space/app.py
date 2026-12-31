"""Patram 1.5 on Hugging Face ZeroGPU. A GPU is borrowed only while a page is being read."""

import os

import spaces  # Must come before torch, so ZeroGPU can prepare it.
from extraction import load_prompt, read_page
from huggingface_hub import snapshot_download
from jobs import Jobs
from patram import MODEL_ID, REVISION, Patram
from server import build

# Taken out of the environment before the model's own code runs, so that code cannot read it.
token = os.environ.pop("HF_TOKEN", None)
folder = snapshot_download(MODEL_ID, revision=REVISION, token=token)
del token

patram = Patram(folder)
patram.model.to("cuda")


@spaces.GPU(duration=60)
def read(image: bytes, prompt: str) -> dict:
    return read_page(image, load_prompt(prompt), patram.generate).to_dict()


build(Jobs(read)).launch()
