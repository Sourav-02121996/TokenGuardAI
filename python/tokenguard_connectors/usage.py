"""Normalized usage record + cost estimation.

The pricing table mirrors ``src/lib/pricing.ts`` so the Python layer and the
Next.js app agree on cost. Keep them in sync when you change prices.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

# USD per 1M tokens. Mirror of src/lib/pricing.ts.
_PRICING: dict[str, dict[str, float]] = {
    "gpt-4.1": {"input": 2.0, "output": 8.0, "cached_discount": 0.25},
    "gpt-4o": {"input": 2.5, "output": 10.0, "cached_discount": 0.5},
    "gpt-4o-mini": {"input": 0.15, "output": 0.6, "cached_discount": 0.5},
    "claude-sonnet-4": {"input": 3.0, "output": 15.0, "cached_discount": 0.1},
    "claude-opus-4": {"input": 15.0, "output": 75.0, "cached_discount": 0.1},
    "sonar-pro": {"input": 3.0, "output": 15.0},
    "sonar": {"input": 1.0, "output": 1.0},
    "custom-model": {"input": 1.0, "output": 2.0},
}
_DEFAULT_PRICE = {"input": 1.0, "output": 2.0}


def estimate_cost(
    model: str,
    input_tokens: int,
    output_tokens: int,
    cached_tokens: int = 0,
) -> float:
    """Estimate request cost in USD. Cached input tokens are billed at a
    discounted rate when the model supports prompt caching."""
    price = _PRICING.get(model, _DEFAULT_PRICE)
    cached = max(0, cached_tokens)
    billed_input = max(0, input_tokens - cached)
    cached_rate = price["input"] * price.get("cached_discount", 1.0)
    cost = (
        billed_input * price["input"] / 1_000_000
        + cached * cached_rate / 1_000_000
        + output_tokens * price["output"] / 1_000_000
    )
    return round(cost, 6)


@dataclass
class UsageResult:
    """Provider-agnostic usage record. Field names map to the TypeScript
    ``ProposedRequest`` once camelCased (see :meth:`to_gateway_payload`)."""

    model: str
    input_tokens: int = 0
    output_tokens: int = 0
    cached_tokens: int = 0
    reasoning_tokens: int = 0
    latency_ms: int = 0
    estimated_cost_usd: float | None = None
    # Whether this came from a real API call or the deterministic mock.
    mocked: bool = True
    # Raw provider payload, kept for debugging (never sent to the gateway).
    raw: dict[str, Any] = field(default_factory=dict)

    def __post_init__(self) -> None:
        if self.estimated_cost_usd is None:
            self.estimated_cost_usd = estimate_cost(
                self.model, self.input_tokens, self.output_tokens, self.cached_tokens
            )

    @property
    def total_tokens(self) -> int:
        return self.input_tokens + self.output_tokens + self.reasoning_tokens

    def to_gateway_payload(
        self,
        provider_account_id: str | None = None,
        agent_id: str | None = None,
    ) -> dict[str, Any]:
        """camelCase payload accepted by the Next.js gateway / simulate flow."""
        return {
            "providerAccountId": provider_account_id,
            "agentId": agent_id,
            "model": self.model,
            "inputTokens": self.input_tokens,
            "outputTokens": self.output_tokens,
            "cachedTokens": self.cached_tokens,
            "reasoningTokens": self.reasoning_tokens,
            "latencyMs": self.latency_ms,
            "estimatedCostUsd": round(self.estimated_cost_usd or 0.0, 6),
        }

    def to_dict(self) -> dict[str, Any]:
        return {
            "model": self.model,
            "input_tokens": self.input_tokens,
            "output_tokens": self.output_tokens,
            "cached_tokens": self.cached_tokens,
            "reasoning_tokens": self.reasoning_tokens,
            "total_tokens": self.total_tokens,
            "estimated_cost_usd": round(self.estimated_cost_usd or 0.0, 6),
            "latency_ms": self.latency_ms,
            "mocked": self.mocked,
        }
