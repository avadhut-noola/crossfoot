"""Patram 1.5 on Modal. The GPU starts only for a read and turns off when idle.

    modal run model/modal_app.py::download_weights     once, no GPU
    python model/run_samples.py --help                 reads the sample invoices

Runs are temporary: nothing stays deployed after the command ends.
"""

import time
from pathlib import Path

import modal

MODEL_ID = "bharatgenai/Patram1.5-7B"
# Pinned because the model ships its own Python code. Review that code before changing this.
REVISION = "02bef1fe7f87ee19288aacca852a7314567e3d96"
WEIGHTS = "/weights"
MODEL_DIR = f"{WEIGHTS}/{REVISION}"
# Both have 24 GB. The A10 costs more and is used only when no L4 is free.
GPUS = ["L4", "A10"]
MAX_NEW_TOKENS = 2048
HERE = Path(__file__).parent

app = modal.App("crossfoot-patram")
volume = modal.Volume.from_name("crossfoot-patram-weights", create_if_missing=True)

download_image = modal.Image.debian_slim(python_version="3.12").pip_install("huggingface_hub<1")
reader_image = (
    modal.Image.debian_slim(python_version="3.12")
    .pip_install(
        "torch==2.10.0",
        "torchvision==0.25.0",
        "transformers==4.57.6",
        "accelerate<2",
        "einops",
        "pillow",
    )
    .env({"HF_HUB_OFFLINE": "1", "HF_MODULES_CACHE": "/tmp/hf_modules"})
    .add_local_python_source("extraction")
    .add_local_dir(HERE / "prompts", "/root/prompts")
)


@app.function(
    image=download_image,
    volumes={WEIGHTS: volume},
    secrets=[modal.Secret.from_name("huggingface-secret", required_keys=["HF_TOKEN"])],
    timeout=1800,
    max_containers=1,
)
def download_weights() -> None:
    from huggingface_hub import snapshot_download

    snapshot_download(MODEL_ID, revision=REVISION, local_dir=MODEL_DIR)
    volume.commit()
    files = [f for f in Path(MODEL_DIR).rglob("*") if f.is_file() and ".cache" not in f.parts]
    print(f"{len(files)} files, {sum(f.stat().st_size for f in files) / 1e9:.1f} GB")


# No secrets and no network here: the model's bundled code cannot reach a token or the internet.
@app.cls(
    image=reader_image,
    gpu=GPUS,
    cpu=2,
    memory=20480,
    volumes={WEIGHTS: volume.with_mount_options(read_only=True)},
    block_network=True,
    max_containers=1,
    scaledown_window=60,
    timeout=240,
    startup_timeout=900,
    retries=0,
)
class Reader:
    @modal.enter()
    def load(self) -> None:
        started = time.perf_counter()
        import torch
        from transformers import AutoModelForImageTextToText, AutoProcessor

        self.torch = torch
        self.processor = AutoProcessor.from_pretrained(MODEL_DIR, trust_remote_code=True)
        self.model = AutoModelForImageTextToText.from_pretrained(
            MODEL_DIR,
            trust_remote_code=True,
            torch_dtype=torch.bfloat16,
            device_map={"": "cuda:0"},
        ).eval()
        self.load_seconds = round(time.perf_counter() - started, 1)

    def _generate(self, image, prompt: str):
        from extraction import Generation

        torch = self.torch
        messages = [
            {"role": "user", "content": [{"type": "image"}, {"type": "text", "text": prompt}]}
        ]
        text = self.processor.tokenizer.apply_chat_template(
            messages, tokenize=False, add_generation_prompt=True
        )
        inputs = self.processor(text=text, images=[image], return_tensors="pt").to("cuda:0")
        length = inputs["input_ids"].shape[1]
        with torch.inference_mode():
            output = self.model.generate(**inputs, do_sample=False, max_new_tokens=MAX_NEW_TOKENS)
        new = output[0, length:]
        return Generation(
            text=self.processor.post_process_image_text_to_text(output[:, length:])[0].strip(),
            input_tokens=length,
            output_tokens=len(new),
            hit_limit=len(new) >= MAX_NEW_TOKENS,
        )

    @modal.method()
    def read(self, image: bytes, prompt_version: str) -> dict:
        from extraction import load_prompt, read_page

        result = read_page(image, load_prompt(prompt_version), self._generate).to_dict()
        result["gpu"] = self.torch.cuda.get_device_name()
        result["load_seconds"] = self.load_seconds
        result["gpu_memory_gb"] = round(self.torch.cuda.max_memory_allocated() / 1e9, 1)
        return result
