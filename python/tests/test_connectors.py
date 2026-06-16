"""Tests for the connector layer (mock mode — no network, no keys)."""

import pytest

from tokenguard_connectors import (
    ConnectorRequest,
    UsageResult,
    estimate_cost,
    get_connector,
    available_providers,
)


def test_pricing_matches_expectation():
    # 1M input + 1M output on gpt-4o = $2.5 + $10 = $12.50
    assert estimate_cost("gpt-4o", 1_000_000, 1_000_000) == pytest.approx(12.5)


def test_cached_tokens_discounted():
    full = estimate_cost("gpt-4o", 1_000_000, 0, cached_tokens=0)
    cached = estimate_cost("gpt-4o", 1_000_000, 0, cached_tokens=1_000_000)
    assert cached < full  # cached input is billed at a discount


def test_unknown_model_uses_default_pricing():
    assert estimate_cost("totally-made-up", 1_000_000, 0) == pytest.approx(1.0)


def test_usage_result_totals_and_payload():
    r = UsageResult(model="gpt-4o", input_tokens=100, output_tokens=50, reasoning_tokens=10)
    assert r.total_tokens == 160
    assert r.estimated_cost_usd is not None
    payload = r.to_gateway_payload("prov_1", "agent_1")
    assert payload["providerAccountId"] == "prov_1"
    assert payload["agentId"] == "agent_1"
    assert payload["inputTokens"] == 100
    assert set(payload) == {
        "providerAccountId", "agentId", "model", "inputTokens", "outputTokens",
        "cachedTokens", "reasoningTokens", "latencyMs", "estimatedCostUsd",
    }


@pytest.mark.parametrize("provider", available_providers())
def test_every_connector_runs_in_mock_mode(provider):
    conn = get_connector(provider, force_mock=True)
    assert conn.is_live is False
    result = conn.complete(ConnectorRequest(model="gpt-4o", prompt="hello world " * 20))
    assert result.mocked is True
    assert result.input_tokens > 0
    assert result.output_tokens > 0
    assert result.total_tokens == result.input_tokens + result.output_tokens + result.reasoning_tokens
    assert result.latency_ms > 0
    assert result.estimated_cost_usd >= 0


def test_mock_is_deterministic():
    a = get_connector("OPENAI", force_mock=True).complete(
        ConnectorRequest(model="gpt-4o", prompt="same prompt")
    )
    b = get_connector("OPENAI", force_mock=True).complete(
        ConnectorRequest(model="gpt-4o", prompt="same prompt")
    )
    assert a.to_dict() == b.to_dict()


def test_cached_ratio_produces_cached_tokens():
    r = get_connector("OPENAI", force_mock=True).complete(
        ConnectorRequest(model="gpt-4o", prompt="x" * 4000, cached_ratio=0.5)
    )
    assert r.cached_tokens > 0
    assert r.cached_tokens <= r.input_tokens


def test_unknown_provider_raises():
    with pytest.raises(ValueError):
        get_connector("NOT_A_PROVIDER")
