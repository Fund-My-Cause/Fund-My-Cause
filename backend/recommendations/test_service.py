"""
Tests for the recommendation service: TTL cache, scoring, personalisation,
caching behaviour, the error path, and the HTTP routes.

Each test builds its own RecommendationService (or overrides the dependency),
so the module-level default instance never carries state between tests.
"""
from __future__ import annotations

import time

import pytest
from fastapi.testclient import TestClient

import service as svc
from service import (
    Campaign,
    IndexedActivity,
    InMemoryCampaignRepository,
    RecommendationService,
    TTLCache,
    app,
    get_service,
)

client = TestClient(app)

VALID_TRACE = "fmc-0123abcd-0123456789abcdef"


def _campaign(cid: str, category: str = "tech", raised: int = 1000, contributors: int = 10, age_hours: float = 2.0) -> Campaign:
    return Campaign(
        id=cid,
        title=f"Campaign {cid}",
        category=category,
        total_raised=raised,
        contributor_count=contributors,
        created_at=time.time() - age_hours * 3600,
    )


@pytest.fixture
def override_service():
    """Install a custom service for the HTTP layer and restore afterwards."""
    installed: list[RecommendationService] = []

    def install(service_instance: RecommendationService) -> None:
        installed.append(service_instance)
        app.dependency_overrides[get_service] = lambda: service_instance

    yield install
    app.dependency_overrides.pop(get_service, None)


# ── TTLCache ─────────────────────────────────────────────────────────────────


class TestTTLCache:
    def test_get_returns_stored_value(self):
        cache = TTLCache(ttl_seconds=60, max_size=10)
        cache.set("k", {"v": 1})
        assert cache.get("k") == {"v": 1}

    def test_missing_key_returns_none(self):
        assert TTLCache().get("absent") is None

    def test_expired_entry_is_a_miss(self):
        cache = TTLCache(ttl_seconds=0, max_size=10)
        cache.set("k", "v")
        assert cache.get("k") is None

    def test_evicts_oldest_entry_when_full(self):
        cache = TTLCache(ttl_seconds=60, max_size=2)
        cache.set("a", 1)
        cache.set("b", 2)
        cache.set("c", 3)
        assert cache.get("a") is None
        assert cache.get("b") == 2
        assert cache.get("c") == 3

    def test_overwriting_existing_key_does_not_evict(self):
        cache = TTLCache(ttl_seconds=60, max_size=2)
        cache.set("a", 1)
        cache.set("b", 2)
        cache.set("a", 10)
        assert cache.get("a") == 10
        assert cache.get("b") == 2

    def test_clear_empties_the_cache(self):
        cache = TTLCache(ttl_seconds=60, max_size=10)
        cache.set("a", 1)
        cache.clear()
        assert cache.get("a") is None


# ── Scoring helpers ──────────────────────────────────────────────────────────


class TestScoring:
    def test_trending_score_grows_with_contributors_and_raised(self):
        low = svc._trending_score(_campaign("x", raised=100, contributors=1))
        high = svc._trending_score(_campaign("y", raised=10_000, contributors=50))
        assert high > low > 0

    def test_trending_score_decays_with_age(self):
        fresh = svc._trending_score(_campaign("f", age_hours=1))
        old = svc._trending_score(_campaign("o", age_hours=100))
        assert fresh > old

    def test_personalised_score_zero_when_already_contributed(self):
        c = _campaign("c1")
        activity = IndexedActivity(wallet="W", contributed_campaign_ids=["c1"])
        assert svc._personalised_score(c, activity) == 0.0

    def test_personalised_score_boosts_preferred_category(self):
        c = _campaign("c2", category="arts")
        base = svc._trending_score(c)
        boosted = svc._personalised_score(c, IndexedActivity(wallet="W", preferred_categories=["arts"]))
        neutral = svc._personalised_score(c, IndexedActivity(wallet="W", preferred_categories=["tech"]))
        assert boosted > neutral
        assert neutral == pytest.approx(base)


# ── Repository ───────────────────────────────────────────────────────────────


class TestInMemoryRepository:
    def test_default_campaigns_are_seeded(self):
        assert len(InMemoryCampaignRepository().list_campaigns()) == 5

    def test_list_campaigns_returns_a_copy(self):
        repo = InMemoryCampaignRepository(campaigns=[_campaign("only")])
        repo.list_campaigns().clear()
        assert len(repo.list_campaigns()) == 1

    def test_get_activity_unknown_wallet_is_none(self):
        assert InMemoryCampaignRepository(activity={}).get_activity("nobody") is None

    def test_get_activity_known_wallet(self):
        act = IndexedActivity(wallet="W1")
        assert InMemoryCampaignRepository(activity={"W1": act}).get_activity("W1") is act


# ── RecommendationService ────────────────────────────────────────────────────


class TestRecommendationService:
    def _service(self, campaigns, activity=None, cache=None):
        repo = InMemoryCampaignRepository(campaigns=campaigns, activity=activity or {})
        return RecommendationService(repository=repo, cache=cache)

    def test_cold_start_ranks_by_trending_score(self):
        strong = _campaign("strong", raised=100_000, contributors=500, age_hours=1)
        weak = _campaign("weak", raised=10, contributors=1, age_hours=500)
        result = self._service([weak, strong]).recommend(None, limit=5)
        assert [r["campaign_id"] for r in result] == ["strong", "weak"]

    def test_limit_truncates_results(self):
        campaigns = [_campaign(f"c{i}", contributors=i + 1) for i in range(6)]
        assert len(self._service(campaigns).recommend(None, limit=3)) == 3

    def test_personalised_excludes_contributed_campaigns(self):
        campaigns = [_campaign("done"), _campaign("fresh")]
        activity = {"W": IndexedActivity(wallet="W", contributed_campaign_ids=["done"])}
        result = self._service(campaigns, activity).recommend("W", limit=5)
        assert [r["campaign_id"] for r in result] == ["fresh"]

    def test_personalised_prefers_category_affinity(self):
        arts = _campaign("arts-c", category="arts", raised=1000, contributors=10)
        tech = _campaign("tech-c", category="tech", raised=1000, contributors=10)
        activity = {"W": IndexedActivity(wallet="W", preferred_categories=["arts"])}
        result = self._service([tech, arts], activity).recommend("W", limit=2)
        assert result[0]["campaign_id"] == "arts-c"

    def test_unknown_wallet_falls_back_to_cold_start(self):
        campaigns = [_campaign("a"), _campaign("b")]
        svc_ = self._service(campaigns)
        assert svc_.is_personalised("nobody") is False
        assert len(svc_.recommend("nobody", limit=5)) == 2

    def test_is_personalised_false_without_wallet(self):
        assert self._service([]).is_personalised(None) is False

    def test_payload_shape_and_rounded_score(self):
        result = self._service([_campaign("only")]).recommend(None, limit=5)
        row = result[0]
        assert set(row) == {"campaign_id", "title", "category", "total_raised", "contributor_count", "score"}
        assert row["score"] == round(row["score"], 4)

    def test_second_call_is_a_cache_hit(self):
        s = self._service([_campaign("a")], cache=TTLCache(ttl_seconds=60, max_size=10))
        first, hit1 = s.get_recommendations(None, 5)
        second, hit2 = s.get_recommendations(None, 5)
        assert hit1 is False
        assert hit2 is True
        assert second is first

    def test_cache_is_keyed_by_wallet_and_limit(self):
        s = self._service([_campaign("a"), _campaign("b")], cache=TTLCache(ttl_seconds=60, max_size=10))
        _, hit_a = s.get_recommendations(None, 1)
        _, hit_b = s.get_recommendations(None, 2)
        assert hit_a is False
        assert hit_b is False

    def test_payload_reports_personalisation_flag(self):
        activity = {"W": IndexedActivity(wallet="W")}
        s = self._service([_campaign("a")], activity)
        payload, _ = s.get_recommendations("W", 5)
        assert payload["personalised"] is True
        assert payload["wallet"] == "W"
        assert "cached_at" in payload


# ── Trace ID validation ──────────────────────────────────────────────────────


class TestTraceIdValidation:
    def test_accepts_well_formed_id(self):
        assert svc._is_valid_trace_id(VALID_TRACE) is True

    @pytest.mark.parametrize("value", ["", "fmc-short", "xyz-0123abcd-0123456789abcdef", "fmc-0123abcd-0123456789ABCDEF"])
    def test_rejects_malformed_id(self, value):
        assert svc._is_valid_trace_id(value) is False


# ── HTTP routes ──────────────────────────────────────────────────────────────


class TestHealthRoutes:
    def test_healthz_ok(self):
        r = client.get("/healthz")
        assert r.status_code == 200
        assert r.json()["status"] == "ok"

    def test_readyz_reports_ready(self):
        r = client.get("/readyz")
        assert r.status_code == 200
        assert r.json()["ready"] is True
        assert r.json()["checks"] == {"service": "ready"}


class TestRecommendationsRoute:
    def test_returns_recommendations_with_cache_header(self, override_service):
        override_service(RecommendationService(
            repository=InMemoryCampaignRepository(campaigns=[_campaign("r1")]),
            cache=TTLCache(ttl_seconds=60, max_size=10),
        ))
        first = client.get("/recommendations")
        second = client.get("/recommendations")
        assert first.status_code == 200
        assert first.headers["X-Cache"] == "MISS"
        assert second.headers["X-Cache"] == "HIT"
        assert first.json()["recommendations"][0]["campaign_id"] == "r1"

    def test_wallet_query_is_passed_through(self, override_service):
        override_service(RecommendationService(
            repository=InMemoryCampaignRepository(
                campaigns=[_campaign("r1")],
                activity={"GWALLET": IndexedActivity(wallet="GWALLET")},
            ),
            cache=TTLCache(ttl_seconds=60, max_size=10),
        ))
        body = client.get("/recommendations", params={"wallet": "GWALLET", "limit": 1}).json()
        assert body["wallet"] == "GWALLET"
        assert body["personalised"] is True

    @pytest.mark.parametrize("limit", [0, 21])
    def test_limit_outside_bounds_is_rejected(self, limit):
        assert client.get("/recommendations", params={"limit": limit}).status_code == 422

    def test_scoring_failure_returns_internal_error_envelope(self, override_service, monkeypatch):
        class BrokenRepo:
            def list_campaigns(self):
                raise RuntimeError("store unavailable")

            def get_activity(self, wallet):
                return None

        override_service(RecommendationService(repository=BrokenRepo(), cache=TTLCache(ttl_seconds=60, max_size=10)))
        monkeypatch.setenv("LOG_FORMAT", "json")
        r = client.get("/recommendations")
        assert r.status_code == 500
        error = r.json()["error"]
        assert error["message"] == "Failed to compute recommendations"
        assert "detail" not in error or error["detail"] is None


class TestTraceIdMiddleware:
    def test_valid_inbound_trace_id_is_echoed(self):
        r = client.get("/healthz", headers={"X-Trace-ID": VALID_TRACE})
        assert r.headers["x-trace-id"] == VALID_TRACE

    def test_invalid_inbound_trace_id_is_replaced(self):
        r = client.get("/healthz", headers={"X-Trace-ID": "not-a-trace"})
        echoed = r.headers["x-trace-id"]
        assert echoed != "not-a-trace"
        assert echoed.startswith("unknown-")
