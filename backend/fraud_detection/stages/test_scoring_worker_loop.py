"""
Behaviour of the background scoring worker loop (stages/scoring_worker.py).

The worker is driven directly on the real module queue with asyncio.run, so
no pytest-asyncio plugin is required. The autouse fixture in conftest.py
empties the queue before each test.
"""
from __future__ import annotations

import asyncio
from types import SimpleNamespace

from stages import scoring_worker as worker_mod
from stages.scoring_worker import ContributionPayload, ScoringJob, get_metrics, scoring_worker


def _payload(**overrides) -> ContributionPayload:
    data = dict(
        campaignId="CW1",
        contributor="GWORKER",
        amount="1000",
        transactionHash="0xW",
        timestamp=1_700_000_000.0,
    )
    data.update(overrides)
    return ContributionPayload(**data)


def _run_jobs(jobs: list) -> None:
    """Start the worker, process all jobs, then stop it.

    pipeline.py and routes.py hold references to the module queue, so the
    original object is restored afterwards. The worker runs on a fresh queue
    because asyncio.Queue binds to the loop that first awaits it and each
    asyncio.run call creates a new loop.
    """
    original_queue = worker_mod.scoring_queue

    async def drive() -> None:
        worker_mod.scoring_queue = asyncio.Queue(maxsize=worker_mod.SCORING_QUEUE_MAXSIZE)
        for job in jobs:
            worker_mod.scoring_queue.put_nowait(job)
        task = asyncio.create_task(scoring_worker())
        await asyncio.wait_for(worker_mod.scoring_queue.join(), timeout=5)
        task.cancel()
        try:
            await task
        except asyncio.CancelledError:
            pass

    try:
        asyncio.run(drive())
    finally:
        worker_mod.scoring_queue = original_queue


def _reset_metrics(monkeypatch) -> None:
    monkeypatch.setattr(worker_mod, "_JOBS_PROCESSED", 0)
    monkeypatch.setattr(worker_mod, "_TOTAL_FLAGS_FOUND", 0)
    monkeypatch.setattr(worker_mod, "_AVG_LATENCY_MS_EMA", 0.0)
    monkeypatch.setattr(worker_mod, "_LAST_JOB_AT", None)


def test_processes_job_and_stores_contribution(monkeypatch):
    _reset_metrics(monkeypatch)
    stored: list = []
    monkeypatch.setattr(worker_mod, "append_contribution", lambda ev: stored.append(ev))
    monkeypatch.setattr(worker_mod, "run_full_scan", lambda: [])

    _run_jobs([ScoringJob(payload=_payload())])

    assert len(stored) == 1
    assert stored[0].campaign_id == "CW1"
    assert stored[0].wallet == "GWORKER"
    assert stored[0].amount == 1000


def test_non_numeric_amount_is_stored_as_zero(monkeypatch):
    _reset_metrics(monkeypatch)
    stored: list = []
    monkeypatch.setattr(worker_mod, "append_contribution", lambda ev: stored.append(ev))
    monkeypatch.setattr(worker_mod, "run_full_scan", lambda: [])

    _run_jobs([ScoringJob(payload=_payload(amount="1.5"))])

    assert stored[0].amount == 0


def test_metrics_track_processed_jobs_and_flags(monkeypatch):
    _reset_metrics(monkeypatch)
    monkeypatch.setattr(worker_mod, "append_contribution", lambda ev: None)
    monkeypatch.setattr(worker_mod, "run_full_scan", lambda: ["flag-a", "flag-b"])

    _run_jobs([ScoringJob(payload=_payload()), ScoringJob(payload=_payload(contributor="GTWO"))])

    metrics = get_metrics()
    assert metrics["total_jobs_processed"] == 2
    assert metrics["total_flags_found"] == 4
    assert metrics["last_job_at"] is not None
    assert metrics["queue_depth"] == 0


def test_latency_ema_is_seeded_then_smoothed(monkeypatch):
    _reset_metrics(monkeypatch)
    monkeypatch.setattr(worker_mod, "append_contribution", lambda ev: None)
    monkeypatch.setattr(worker_mod, "run_full_scan", lambda: [])

    _run_jobs([ScoringJob(payload=_payload(), enqueued_at=0.0)])
    first = worker_mod._AVG_LATENCY_MS_EMA
    assert first > 0  # seeded from the first job's latency

    _run_jobs([ScoringJob(payload=_payload(), enqueued_at=0.0)])
    second = worker_mod._AVG_LATENCY_MS_EMA
    assert second != first  # subsequent jobs are blended in


def test_failing_job_is_logged_and_does_not_stop_the_worker(monkeypatch):
    _reset_metrics(monkeypatch)
    stored: list = []
    monkeypatch.setattr(worker_mod, "append_contribution", lambda ev: stored.append(ev))
    monkeypatch.setattr(worker_mod, "run_full_scan", lambda: [])

    malformed = ScoringJob(payload=SimpleNamespace(contributor="G", amount="1", timestamp=1.0))
    good = ScoringJob(payload=_payload())
    _run_jobs([malformed, good])

    # The malformed job fails on attribute access; the next job still completes.
    assert len(stored) == 1
    assert stored[0].campaign_id == "CW1"
    assert worker_mod._JOBS_PROCESSED == 1


def test_queue_is_drained_even_when_a_job_fails(monkeypatch):
    _reset_metrics(monkeypatch)
    monkeypatch.setattr(worker_mod, "append_contribution", lambda ev: None)
    monkeypatch.setattr(worker_mod, "run_full_scan", lambda: [])

    _run_jobs([ScoringJob(payload=SimpleNamespace(contributor="G", amount="1", timestamp=1.0))])

    assert worker_mod.scoring_queue.qsize() == 0
    assert worker_mod.scoring_queue._unfinished_tasks == 0
