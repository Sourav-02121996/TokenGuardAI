"""Forward a normalized usage record to the TokenGuard AI gateway.

Posts to the Next.js ``/api/ingest`` endpoint, which runs the same policy engine
(`evaluate` + `recordUsageEvent`) used by the in-app simulator and returns the
ALLOWED / BLOCKED / FAILED decision.
"""

from __future__ import annotations

import json
import os
import urllib.request
import urllib.error
from typing import Any

from .usage import UsageResult


class GatewayError(RuntimeError):
    pass


def send_to_gateway(
    result: UsageResult,
    provider_account_id: str,
    agent_id: str | None = None,
    *,
    gateway_url: str | None = None,
    ingest_token: str | None = None,
    timeout: float = 30.0,
) -> dict[str, Any]:
    """POST the usage record and return the gateway's decision.

    Uses only the stdlib so the core layer stays dependency-free.
    """
    url = gateway_url or os.environ.get(
        "TOKENGUARD_GATEWAY_URL", "http://localhost:3000/api/ingest"
    )
    token = ingest_token or os.environ.get("TOKENGUARD_INGEST_TOKEN", "")
    payload = result.to_gateway_payload(provider_account_id, agent_id)
    body = json.dumps(payload).encode("utf-8")

    req = urllib.request.Request(url, data=body, method="POST")
    req.add_header("Content-Type", "application/json")
    if token:
        req.add_header("Authorization", f"Bearer {token}")

    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", "replace")
        raise GatewayError(f"Gateway returned {exc.code}: {detail}") from exc
    except urllib.error.URLError as exc:
        raise GatewayError(f"Could not reach gateway at {url}: {exc.reason}") from exc
