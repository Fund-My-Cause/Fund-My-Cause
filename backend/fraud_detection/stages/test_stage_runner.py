"""Tests for the Stage protocol helpers in stages/base.py."""
from __future__ import annotations

from stages.base import Stage, run_stages, stage_names


class _Recorder:
    """Minimal stage: records the context it saw and returns a fixed value."""

    def __init__(self, name: str, value: object) -> None:
        self.name = name
        self._value = value
        self.seen: list[dict] = []

    def run(self, context: dict) -> object:
        self.seen.append(dict(context))
        return self._value


def test_run_stages_executes_in_order_and_collects_results():
    first = _Recorder("first", 1)
    second = _Recorder("second", 2)

    results = run_stages([first, second], {})

    assert results == {"first": 1, "second": 2}


def test_later_stage_sees_earlier_output_in_context():
    first = _Recorder("first", "A")
    second = _Recorder("second", "B")

    run_stages([first, second], {})

    assert second.seen[0].get("first") == "A"


def test_results_are_written_back_to_shared_context():
    context: dict = {"input": 7}

    run_stages([_Recorder("only", 42)], context)

    assert context == {"input": 7, "only": 42}


def test_empty_pipeline_returns_empty_results():
    assert run_stages([], {"k": "v"}) == {}


def test_stage_names_preserves_order():
    stages = [_Recorder("b", 0), _Recorder("a", 0)]
    assert stage_names(stages) == ["b", "a"]


def test_recorder_satisfies_stage_protocol():
    assert isinstance(_Recorder("x", None), Stage)


def test_object_without_run_is_not_a_stage():
    class NotAStage:
        name = "nope"

    assert not isinstance(NotAStage(), Stage)
