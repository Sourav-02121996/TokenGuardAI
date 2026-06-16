"""OpenAI / ChatGPT API connector."""

from __future__ import annotations

import importlib.util

from .base import BaseConnector, ConnectorRequest
from .usage import UsageResult


class OpenAIConnector(BaseConnector):
    provider_type = "OPENAI"

    def _sdk_available(self) -> bool:
        return importlib.util.find_spec("openai") is not None

    def _complete_real(self, req: ConnectorRequest) -> UsageResult:
        from openai import OpenAI  # lazy import

        client = OpenAI(api_key=self.api_key)
        resp = client.chat.completions.create(
            model=req.model,
            messages=[{"role": "user", "content": req.prompt}],
            max_tokens=req.max_output_tokens,
        )
        u = resp.usage
        # prompt_tokens_details.cached_tokens available on newer API versions.
        cached = 0
        details = getattr(u, "prompt_tokens_details", None)
        if details is not None:
            cached = getattr(details, "cached_tokens", 0) or 0
        reasoning = 0
        completion_details = getattr(u, "completion_tokens_details", None)
        if completion_details is not None:
            reasoning = getattr(completion_details, "reasoning_tokens", 0) or 0
        return UsageResult(
            model=req.model,
            input_tokens=u.prompt_tokens,
            output_tokens=u.completion_tokens,
            cached_tokens=cached,
            reasoning_tokens=reasoning,
            raw=resp.model_dump() if hasattr(resp, "model_dump") else {},
        )
