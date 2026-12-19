"""Tests for DB pool configuration loading and slow-query logging (db_config.py)."""
from __future__ import annotations

import logging

import pytest

import db_config
from db_config import (
    DEFAULT_DB_POOL_CONFIG,
    load_db_pool_config,
    log_slow_query,
    time_query,
)

ENV_KEYS = [
    "DB_POOL_MAX",
    "DB_POOL_MIN",
    "DB_POOL_IDLE_TIMEOUT_MS",
    "DB_POOL_CONNECTION_TIMEOUT_MS",
    "DB_POOL_RETRY_ATTEMPTS",
    "DB_POOL_RETRY_BACKOFF_MS",
    "DB_QUERY_LOG_SLOW_MS",
]


@pytest.fixture(autouse=True)
def clean_env(monkeypatch):
    for key in ENV_KEYS:
        monkeypatch.delenv(key, raising=False)


class TestLoadDbPoolConfig:
    def test_defaults_when_env_unset(self):
        assert load_db_pool_config() == DEFAULT_DB_POOL_CONFIG

    def test_every_field_is_read_from_env(self, monkeypatch):
        overrides = {
            "DB_POOL_MAX": "20",
            "DB_POOL_MIN": "2",
            "DB_POOL_IDLE_TIMEOUT_MS": "1000",
            "DB_POOL_CONNECTION_TIMEOUT_MS": "2000",
            "DB_POOL_RETRY_ATTEMPTS": "5",
            "DB_POOL_RETRY_BACKOFF_MS": "100",
            "DB_QUERY_LOG_SLOW_MS": "250",
        }
        for key, value in overrides.items():
            monkeypatch.setenv(key, value)

        cfg = load_db_pool_config()

        assert cfg.max == 20
        assert cfg.min == 2
        assert cfg.idle_timeout_ms == 1000
        assert cfg.connection_timeout_ms == 2000
        assert cfg.retry_attempts == 5
        assert cfg.retry_backoff_ms == 100
        assert cfg.query_log_slow_ms == 250

    def test_empty_string_falls_back_to_default(self, monkeypatch):
        monkeypatch.setenv("DB_POOL_MAX", "")
        assert load_db_pool_config().max == DEFAULT_DB_POOL_CONFIG.max

    def test_non_integer_value_falls_back_to_default(self, monkeypatch):
        monkeypatch.setenv("DB_POOL_MAX", "many")
        assert load_db_pool_config().max == DEFAULT_DB_POOL_CONFIG.max


class TestLogSlowQuery:
    def test_below_threshold_is_not_logged(self, caplog):
        with caplog.at_level(logging.WARNING, logger=db_config.logger.name):
            assert log_slow_query("select", 10.0, threshold_ms=100) is False
        assert not caplog.records

    def test_at_threshold_is_not_slow(self):
        assert log_slow_query("select", 100.0, threshold_ms=100) is False

    def test_above_threshold_is_logged_with_structured_fields(self, caplog):
        with caplog.at_level(logging.WARNING, logger=db_config.logger.name):
            assert log_slow_query("insert_contribution", 500.0, threshold_ms=100) is True

        record = caplog.records[-1]
        assert record.levelno == logging.WARNING
        assert record.event == "db_slow_query"
        assert record.operation == "insert_contribution"
        assert record.threshold_ms == 100

    def test_default_threshold_comes_from_env(self, monkeypatch):
        monkeypatch.setenv("DB_QUERY_LOG_SLOW_MS", "50")
        assert log_slow_query("scan", 75.0) is True
        assert log_slow_query("scan", 25.0) is False


class TestTimeQuery:
    def test_fast_block_is_not_logged(self, caplog):
        with caplog.at_level(logging.WARNING, logger=db_config.logger.name):
            with time_query("quick", threshold_ms=10_000):
                pass
        assert not caplog.records

    def test_slow_block_is_logged_even_when_it_raises(self, caplog):
        with caplog.at_level(logging.WARNING, logger=db_config.logger.name):
            with pytest.raises(RuntimeError):
                with time_query("failing", threshold_ms=0):
                    raise RuntimeError("query failed")

        assert any(getattr(r, "operation", None) == "failing" for r in caplog.records)
