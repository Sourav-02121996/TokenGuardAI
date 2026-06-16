"""Factory that maps a provider type → connector, reading keys from the env.

Provider types match the Next.js app (see src/lib/constants.ts):
OPENAI | ANTHROPIC | PERPLEXITY | OTHER.
"""

from __future__ import annotations

import os

from .base import BaseConnector
from .openai_connector import OpenAIConnector
from .anthropic_connector import AnthropicConnector
from .perplexity_connector import PerplexityConnector
from .custom_connector import CustomConnector

_ENV_KEYS = {
    "OPENAI": "OPENAI_API_KEY",
    "ANTHROPIC": "ANTHROPIC_API_KEY",
    "PERPLEXITY": "PERPLEXITY_API_KEY",
}

_CONNECTORS = {
    "OPENAI": OpenAIConnector,
    "ANTHROPIC": AnthropicConnector,
    "PERPLEXITY": PerplexityConnector,
    "OTHER": CustomConnector,
}


def available_providers() -> list[str]:
    return list(_CONNECTORS.keys())


def get_connector(
    provider_type: str,
    api_key: str | None = None,
    *,
    force_mock: bool = False,
) -> BaseConnector:
    """Build a connector for ``provider_type``. If ``api_key`` is omitted, it is
    read from the matching environment variable; absent that, the connector runs
    in mock mode."""
    pt = provider_type.upper()
    if pt not in _CONNECTORS:
        raise ValueError(
            f"Unknown provider type {provider_type!r}. "
            f"Expected one of {available_providers()}."
        )
    if api_key is None:
        api_key = os.environ.get(_ENV_KEYS.get(pt, ""), "") or None
    return _CONNECTORS[pt](api_key=api_key, force_mock=force_mock)
