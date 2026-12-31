"""The Space's page and its three API endpoints."""

import gradio as gr
from jobs import Jobs

ABOUT = """# Crossfoot reader
This Space reads fictional GST invoices for [Crossfoot](https://crossfoot.amplify.app) with
[Patram 1.5](https://huggingface.co/bharatgenai/Patram1.5-7B), a sovereign Indian vision model.
There is nothing to press here: try it on the Crossfoot website.
"""


def build(jobs: Jobs) -> gr.Blocks:
    with gr.Blocks(title="Crossfoot reader") as page:
        gr.Markdown(ABOUT)
        gr.api(jobs.read, api_name="read", concurrency_limit=1)
        gr.api(jobs.result, api_name="result", concurrency_limit=10)
        gr.api(jobs.forget, api_name="forget", concurrency_limit=10)
    return page.queue(max_size=20)
