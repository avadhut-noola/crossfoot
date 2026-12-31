"""Loads Patram and runs it. Used by every host, so they cannot drift apart."""

from extraction import Generation

MODEL_ID = "bharatgenai/Patram1.5-7B"
# Pinned because the model ships its own Python code. Review that code before changing this.
REVISION = "02bef1fe7f87ee19288aacca852a7314567e3d96"
MAX_NEW_TOKENS = 2048


class Patram:
    def __init__(self, model_dir: str, **options) -> None:
        import torch
        from transformers import AutoModelForImageTextToText, AutoProcessor

        self.torch = torch
        self.processor = AutoProcessor.from_pretrained(model_dir, trust_remote_code=True)
        self.model = AutoModelForImageTextToText.from_pretrained(
            model_dir, trust_remote_code=True, torch_dtype=torch.bfloat16, **options
        ).eval()

    def generate(self, image, prompt: str) -> Generation:
        messages = [
            {"role": "user", "content": [{"type": "image"}, {"type": "text", "text": prompt}]}
        ]
        text = self.processor.tokenizer.apply_chat_template(
            messages, tokenize=False, add_generation_prompt=True
        )
        inputs = self.processor(text=text, images=[image], return_tensors="pt").to("cuda:0")
        length = inputs["input_ids"].shape[1]
        with self.torch.inference_mode():
            output = self.model.generate(**inputs, do_sample=False, max_new_tokens=MAX_NEW_TOKENS)
        new = output[0, length:]
        return Generation(
            text=self.processor.post_process_image_text_to_text(output[:, length:])[0].strip(),
            input_tokens=length,
            output_tokens=len(new),
            hit_limit=len(new) >= MAX_NEW_TOKENS,
        )
