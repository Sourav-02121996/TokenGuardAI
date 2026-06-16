"""TokenGuard AI — Python provider connector layer.

Mirrors the app's gateway architecture (see ../src/lib/policy.ts). Each connector
normalizes a provider response into a :class:`UsageResult` whose fields map 1:1
to the ``ProposedRequest`` the TypeScript policy engine consumes, so the same
usage record can flow through Monitor or Control mode unchanged.

Connectors run in MOCK mode out of the box (no API key / SDK required) and switch
to real API calls automatically once a key is present and the SDK is installed.
"""

from .usage import UsageResult, estimate_cost
from .base import BaseConnector, ConnectorRequest
from .registry import get_connector, available_providers

__all__ = [
    "UsageResult",
    "estimate_cost",
    "BaseConnector",
    "ConnectorRequest",
    "get_connector",
    "available_providers",
]
