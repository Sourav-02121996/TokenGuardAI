# TokenGuard AI — Python connector layer

A Python package (with its own **virtual environment**) that connects to real AI
providers and normalizes their responses into the exact usage shape the
TokenGuard gateway consumes. This is where you replace mock usage with real
OpenAI / Anthropic / Perplexity / custom API calls.

It mirrors the app's gateway architecture: a connector produces a `UsageResult`
whose fields map 1:1 to the TypeScript `ProposedRequest` (`src/lib/policy.ts`),
then `gateway_client` forwards it to the Next.js `/api/ingest` endpoint, which
runs the **same** `evaluate()` + `recordUsageEvent()` policy engine as the
in-app simulator.

```
provider API ──▶ Connector ──▶ UsageResult ──▶ /api/ingest ──▶ policy engine
 (or mock)      (normalize)   (camelCase)      (Next.js)      (allow/block)
```

## Setup (virtual environment)

```bash
cd python
python3 -m venv .venv
source .venv/bin/activate            # Windows: .venv\Scripts\activate

# Lightweight: mock mode only (no provider SDKs)
pip install -r requirements-core.txt

# Full: real OpenAI / Anthropic / Perplexity calls
pip install -r requirements.txt

cp .env.example .env                 # add API keys when you go live
```

Deactivate with `deactivate`.

## Mock vs. live

Connectors run in **mock mode** by default — deterministic, offline, no keys
needed. A connector switches to **live** automatically when both are true:

1. an API key is available (constructor arg or the provider's env var), and
2. the provider SDK is installed.

Force mock with `--mock` (CLI) or `force_mock=True` (API), regardless of keys.

## CLI

```bash
# Normalize a (mock) request and print the usage record:
python run_connector.py --provider OPENAI --model gpt-4o --prompt "Summarize this PR"

# Forward through the gateway and apply policy enforcement
# (start the Next.js app first: `npm start` in the repo root):
python run_connector.py --provider OPENAI --model gpt-4o --prompt "hi" \
    --send --provider-account-id <id> --agent-id <id>
```

Exit codes: `0` allowed, `3` blocked, `1` gateway error, `2` bad args — so CI
or an agent wrapper can react to a block.

## Library usage

```python
from tokenguard_connectors import get_connector, ConnectorRequest
from tokenguard_connectors.gateway_client import send_to_gateway

conn = get_connector("ANTHROPIC")                       # reads ANTHROPIC_API_KEY
usage = conn.complete(ConnectorRequest(
    model="claude-sonnet-4", prompt="Explain async IO", max_output_tokens=512,
))
print(usage.to_dict())

decision = send_to_gateway(usage, provider_account_id="<id>", agent_id="<id>")
if decision["status"] == "BLOCKED":
    raise SystemExit(decision["blockReason"])
```

## The `/api/ingest` endpoint

`POST /api/ingest` (`src/app/api/ingest/route.ts`)

- Auth: `Authorization: Bearer <INGEST_TOKEN>` (set `INGEST_TOKEN` in the repo
  root `.env`; the Python side reads `TOKENGUARD_INGEST_TOKEN`).
- Body: the camelCase payload from `UsageResult.to_gateway_payload()`.
- The owning user is derived from `providerAccountId` — callers never pass a user id.
- Returns: `{ status, blockReason, totalTokens, estimatedCostUsd, policyCheckMs, alertsCreated, checks }`.

## Tests

```bash
source .venv/bin/activate
python -m pytest -q          # 11 tests, mock-only, no network
```

## Layout

```
python/
├── requirements.txt          # full (with provider SDKs)
├── requirements-core.txt     # mock-only
├── .env.example
├── run_connector.py          # CLI
├── conftest.py
├── tests/test_connectors.py
└── tokenguard_connectors/
    ├── usage.py              # UsageResult + pricing (mirrors src/lib/pricing.ts)
    ├── base.py               # BaseConnector (mock fallback, timing, normalize)
    ├── openai_connector.py
    ├── anthropic_connector.py
    ├── perplexity_connector.py
    ├── custom_connector.py   # template for any OpenAI-compatible endpoint
    ├── registry.py           # provider type → connector factory
    └── gateway_client.py     # POST to /api/ingest
```

## Adding a new provider

1. Subclass `BaseConnector`, set `provider_type`, implement `_sdk_available()`
   and `_complete_real()` (return a `UsageResult`).
2. Register it in `registry.py` and add pricing in `usage.py`.
3. The mock path, timing, CLI, gateway forwarding, and tests work automatically.
