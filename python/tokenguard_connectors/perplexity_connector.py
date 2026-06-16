"""Perplexity API connector (OpenAI-compatible REST over httpx)."""

from __future__ import annotations

import importlib.util

from .base import BaseConnector, ConnectorRequest
from .usage import UsageResult

_API_URL = "https://api.perplexity.ai/chat/completions"


class PerplexityConnector(BaseConnector):
    provider_type = "PERPLEXITY"

    def _sdk_available(self) -> bool:
        return importlib.util.find_spec("httpx") is not None

    def _complete_real(self, req: ConnectorRequest) -> UsageResult:
        import httpx  # lazy import

        resp = httpx.post(
            _API_URL,
            headers={"Authorization": f"Bearer {self.api_key}"},
            json={
                "model": req.model,
                "messages": [{"role": "user", "content": req.prompt}],
                "max_tokens": req.max_output_tokens,
            },
            timeout=60.0,
        )
        resp.raise_for_status()
        data = resp.json()
        usage = data.get("usage", {})
        return UsageResult(
            model=req.model,
            input_tokens=usage.get("prompt_tokens", 0),
            output_tokens=usage.get("completion_tokens", 0),
            cached_tokens=0,
            reasoning_tokens=0,
            raw=data,
        )
