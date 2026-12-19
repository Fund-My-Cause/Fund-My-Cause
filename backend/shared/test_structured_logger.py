"""Tests for the shared structured logging configuration."""

import os
import sys

import structlog

sys.path.insert(0, os.path.dirname(__file__))

from structured_logger import configure_structlog


def test_configured_logger_merges_trace_id_context():
    previous_config = structlog.get_config()
    try:
        configure_structlog()
        processors = structlog.get_config()["processors"]
        assert processors[0] is structlog.contextvars.merge_contextvars

        structlog.contextvars.bind_contextvars(trace_id="fmc-12345678-abcdef0123456789")
        event = processors[0](None, "info", {"event": "fraud_decision"})
        assert event["trace_id"] == "fmc-12345678-abcdef0123456789"
    finally:
        structlog.contextvars.clear_contextvars()
        structlog.configure(**previous_config)


def test_service_logger_emits_canonical_fields_and_trace_id(monkeypatch):
    """A service event includes the stable event, logger and trace fields."""
    import io
    import json

    previous_config = structlog.get_config()
    stream = io.StringIO()
    try:
        structlog.configure(
            processors=[
                structlog.contextvars.merge_contextvars,
                structlog.processors.add_log_level,
                structlog.processors.JSONRenderer(),
            ],
            logger_factory=structlog.PrintLoggerFactory(file=stream),
            cache_logger_on_first_use=False,
        )
        from structured_logger import get_logger

        structlog.contextvars.bind_contextvars(trace_id="fmc-12345678-abcdef0123456789")
        get_logger("fraud_detection").info("campaign_processed", campaign_id="campaign-1")
        event = json.loads(stream.getvalue())
        assert event["event"] == "campaign_processed"
        assert event["trace_id"] == "fmc-12345678-abcdef0123456789"
        assert event["logger"] == "fraud_detection"
        assert event["campaign_id"] == "campaign-1"
        assert event["level"] == "info"
    finally:
        structlog.contextvars.clear_contextvars()
        structlog.configure(**previous_config)
