"""Anthropic Claude API connector."""

from __future__ import annotations

import importlib.util

from .base import BaseConnector, ConnectorRequest
from .usage import UsageResult


class AnthropicConnector(BaseConnector):
    provider_type = "ANTHROPIC"

    def _sdk_available(self) -> bool:
        return importlib.util.find_spec("anthropic") is not None

    def _complete_real(self, req: ConnectorRequest) -> UsageResult:
        import anthropic  # lazy import

        client = anthropic.Anthropic(api_key=self.api_key)
        resp = client.messages.create(
            model=req.model,
            max_tokens=req.max_output_tokens,
            messages=[{"role": "user", "content": req.prompt}],
        )
        u = resp.usage
        # Anthropic reports cache read/creation separately.
        cached = (getattr(u, "cache_read_input_tokens", 0) or 0)
        input_tokens = (u.input_tokens or 0) + cached + (
            getattr(u, "cache_creation_input_tokens", 0) or 0
        )
        return UsageResult(
            model=req.model,
            input_tokens=input_tokens,
            output_tokens=u.output_tokens or 0,
            cached_tokens=cached,
            reasoning_tokens=0,
            raw=resp.model_dump() if hasattr(resp, "model_dump") else {},
        )
