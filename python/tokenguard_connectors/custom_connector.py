"""Custom / self-hosted provider connector.

A template for any OpenAI-compatible endpoint (vLLM, Ollama, LiteLLM proxy, an
internal gateway, …). Point ``base_url`` at your server and implement the parse.
"""

from __future__ import annotations

import importlib.util

from .base import BaseConnector, ConnectorRequest
from .usage import UsageResult


class CustomConnector(BaseConnector):
    provider_type = "OTHER"

    def __init__(
        self,
        api_key: str | None = None,
        *,
        base_url: str = "http://localhost:8000/v1/chat/completions",
        force_mock: bool = False,
    ):
        super().__init__(api_key, force_mock=force_mock)
        self.base_url = base_url

    def _sdk_available(self) -> bool:
        return importlib.util.find_spec("httpx") is not None

    def _complete_real(self, req: ConnectorRequest) -> UsageResult:
        import httpx  # lazy import

        headers = {"Authorization": f"Bearer {self.api_key}"} if self.api_key else {}
        resp = httpx.post(
            self.base_url,
            headers=headers,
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
            raw=data,
        )
