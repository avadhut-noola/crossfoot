"""Keeps each read's result in memory for a few minutes, so the caller can come back for it.

Gradio stops the work when the caller of a normal request disconnects. Crossfoot's API checks back
in short requests, so it starts a read under its own random id and asks for the result later.
"""

import base64
import binascii
import re
import threading
import time
from collections.abc import Callable
from typing import Any

KEEP_SECONDS = 600
PROMPT_VERSIONS = {"v1", "v2"}
JOB_ID = re.compile(r"[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}")


class Jobs:
    def __init__(self, read: Callable[[bytes, str], dict[str, Any]], now=time.monotonic) -> None:
        self._read = read
        self._now = now
        self._lock = threading.Lock()
        self._results: dict[str, tuple[float, dict[str, Any]]] = {}

    def _save(self, job: str, result: dict[str, Any]) -> None:
        with self._lock:
            self._results[job] = (self._now(), result)
        # Without this, a result nobody asks about would stay until the next visitor.
        timer = threading.Timer(KEEP_SECONDS, self.forget, [job])
        timer.daemon = True
        timer.start()

    def read(self, job: str, image: str, prompt: str) -> str:
        """Reads one page. The invoice is never part of the answer, only of the saved result."""
        if not JOB_ID.fullmatch(job) or prompt not in PROMPT_VERSIONS:
            return "refused"
        with self._lock:
            if job in self._results:
                return "refused"
            self._results[job] = (self._now(), {"status": "waiting"})
        try:
            output = self._read(base64.b64decode(image, validate=True), prompt)
        except binascii.Error:
            self._save(job, {"status": "failed", "reason": "image_unreadable"})
        except Exception as error:  # noqa: BLE001 - whatever went wrong, the caller must be told
            reason = "gpu_quota" if "quota" in str(error).lower() else type(error).__name__
            self._save(job, {"status": "failed", "reason": reason})
        else:
            if output["error"]:
                self._save(job, {"status": "failed", "reason": output["error"]})
            else:
                done = {"status": "done", "data": output["data"], "seconds": output["seconds"]}
                self._save(job, done)
        return "finished"

    def result(self, job: str) -> dict[str, Any]:
        with self._lock:
            oldest = self._now() - KEEP_SECONDS
            self._results = {k: v for k, v in self._results.items() if v[0] > oldest}
            # A read still in the queue is not known here yet.
            return self._results.get(job, (0, {"status": "waiting"}))[1]

    def forget(self, job: str) -> str:
        with self._lock:
            self._results.pop(job, None)
        return "forgotten"
