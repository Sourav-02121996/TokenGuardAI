"""Base connector contract shared by every provider."""

from __future__ import annotations

import abc
import hashlib
import time
from dataclasses import dataclass

from .usage import UsageResult


@dataclass
class ConnectorRequest:
    """A single AI request to send to a provider."""

    model: str
    prompt: str
    max_output_tokens: int = 1024
    # Optional simulated cache hit ratio (0..1) used by mock mode.
    cached_ratio: float = 0.0


def _deterministic_int(seed: str, low: int, high: int) -> int:
    """Stable pseudo-random int from a seed, so mock runs are reproducible."""
    digest = hashlib.sha256(seed.encode("utf-8")).digest()
    span = max(1, high - low + 1)
    return low + (int.from_bytes(digest[:4], "big") % span)


class BaseConnector(abc.ABC):
    """Abstract provider connector.

    Subclasses implement :meth:`_complete_real` for the live API call. The public
    :meth:`complete` method handles mock fallback, timing, and normalization so
    every provider returns an identical :class:`UsageResult`.
    """

    provider_type: str = "OTHER"

    def __init__(self, api_key: str | None = None, *, force_mock: bool = False):
        self.api_key = api_key
        self.force_mock = force_mock

    @property
    def is_live(self) -> bool:
        """True only when a key is present, mock is not forced, and the SDK loads."""
        return bool(self.api_key) and not self.force_mock and self._sdk_available()

    # ---- subclass hooks ----
    def _sdk_available(self) -> bool:  # pragma: no cover - trivial
        """Whether the provider SDK can be imported. Default: no SDK needed."""
        return True

    @abc.abstractmethod
    def _complete_real(self, req: ConnectorRequest) -> UsageResult:
        """Perform the real API call and normalize the response."""

    def _complete_mock(self, req: ConnectorRequest) -> UsageResult:
        """Deterministic mock that estimates token usage from prompt size."""
        seed = f"{self.provider_type}:{req.model}:{req.prompt}"
        # ~1 token per 4 chars input; bounded random output.
        input_tokens = max(1, len(req.prompt) // 4)
        output_tokens = _deterministic_int(seed, 64, req.max_output_tokens)
        cached_tokens = int(input_tokens * max(0.0, min(1.0, req.cached_ratio)))
        reasoning = (
            _deterministic_int(seed + ":r", 0, 1500)
            if ("opus" in req.model or req.model.endswith("4.1"))
            else 0
        )
        return UsageResult(
            model=req.model,
            input_tokens=input_tokens,
            output_tokens=output_tokens,
            cached_tokens=cached_tokens,
            reasoning_tokens=reasoning,
            mocked=True,
        )

    def complete(self, req: ConnectorRequest) -> UsageResult:
        """Run the request (real or mock), measuring latency."""
        start = time.perf_counter()
        if self.is_live:
            result = self._complete_real(req)
            result.mocked = False
        else:
            result = self._complete_mock(req)
        result.latency_ms = int((time.perf_counter() - start) * 1000)
        # Mock latency is ~0; synthesize a realistic value for demos.
        if result.mocked and result.latency_ms < 5:
            result.latency_ms = _deterministic_int(
                f"lat:{req.model}:{req.prompt}", 180, 3200
            )
        return result
