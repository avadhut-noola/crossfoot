import base64
import time
import uuid

import pytest
from jobs import KEEP_SECONDS, Jobs

IMAGE = base64.b64encode(b"page").decode()
GOOD = {"data": {"grand_total": "1,200"}, "error": None, "seconds": 9.5}


def new_id() -> str:
    return str(uuid.uuid4())


def test_a_result_can_be_collected_more_than_once_and_then_forgotten():
    jobs, job = Jobs(lambda image, prompt: GOOD), new_id()
    assert jobs.result(job) == {"status": "waiting"}
    # The answer to the first call must not carry the invoice.
    assert jobs.read(job, IMAGE, "v2") == "finished"
    done = {"status": "done", "data": {"grand_total": "1,200"}, "seconds": 9.5}
    assert jobs.result(job) == done == jobs.result(job)
    jobs.forget(job)
    assert jobs.result(job) == {"status": "waiting"}


def test_results_are_dropped_after_a_while():
    clock = [0.0]
    jobs, job = Jobs(lambda image, prompt: GOOD, now=lambda: clock[0]), new_id()
    jobs.read(job, IMAGE, "v2")
    clock[0] = KEEP_SECONDS + 1
    assert jobs.result(job) == {"status": "waiting"}
    assert jobs._results == {}


@pytest.mark.parametrize(
    ("error", "reason"),
    [
        (RuntimeError("You have exceeded your GPU quota (60s requested)"), "gpu_quota"),
        (ValueError("secret invoice text"), "ValueError"),
    ],
)
def test_a_crash_is_reported_without_its_message(error, reason):
    def read(image, prompt):
        raise error

    jobs, job = Jobs(read), new_id()
    jobs.read(job, IMAGE, "v2")
    assert jobs.result(job) == {"status": "failed", "reason": reason}


def test_a_failed_read_keeps_its_reason():
    jobs, job = Jobs(lambda *_: {"data": None, "error": "no_json", "seconds": 1}), new_id()
    jobs.read(job, IMAGE, "v2")
    assert jobs.result(job) == {"status": "failed", "reason": "no_json"}


def test_bad_requests_never_reach_the_model():
    calls = []
    jobs = Jobs(lambda *a: calls.append(a) or GOOD)
    assert jobs.read("1", IMAGE, "v2") == "refused"
    assert jobs.read(new_id(), IMAGE, "../../secrets") == "refused"
    job = new_id()
    jobs.read(job, "not base64!", "v2")
    assert jobs.result(job) == {"status": "failed", "reason": "image_unreadable"}
    assert calls == []
    # An id cannot be used twice.
    job = new_id()
    jobs.read(job, IMAGE, "v2")
    assert jobs.read(job, IMAGE, "v2") == "refused"
    assert len(calls) == 1


def test_a_result_nobody_asks_about_is_deleted_too(monkeypatch):
    monkeypatch.setattr("jobs.KEEP_SECONDS", 0.05)
    jobs, job = Jobs(lambda image, prompt: GOOD), new_id()
    jobs.read(job, IMAGE, "v2")
    assert job in jobs._results
    time.sleep(0.3)
    assert jobs._results == {}
