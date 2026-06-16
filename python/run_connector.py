#!/usr/bin/env python3
"""CLI for the TokenGuard connector layer.

Run a provider request (mock by default), print the normalized usage record, and
optionally forward it to the running gateway for a policy decision.

Examples
--------
  # Mock OpenAI request, just print the normalized usage:
  python run_connector.py --provider OPENAI --model gpt-4o --prompt "Summarize this PR"

  # Use a real key if present in the environment (else falls back to mock):
  python run_connector.py --provider ANTHROPIC --model claude-sonnet-4 --prompt "hi"

  # Forward the usage to the gateway and apply policy enforcement:
  python run_connector.py --provider OPENAI --model gpt-4o --prompt "hi" \\
      --send --provider-account-id <id> --agent-id <id>
"""

from __future__ import annotations

import argparse
import json
import sys

try:
    from dotenv import load_dotenv

    load_dotenv()
except Exception:  # python-dotenv optional
    pass

from tokenguard_connectors import ConnectorRequest, get_connector, available_providers
from tokenguard_connectors.gateway_client import send_to_gateway, GatewayError


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description="TokenGuard AI provider connector CLI")
    p.add_argument("--provider", required=True, choices=available_providers())
    p.add_argument("--model", required=True)
    p.add_argument("--prompt", default="Hello from TokenGuard AI.")
    p.add_argument("--max-output-tokens", type=int, default=1024)
    p.add_argument("--cached-ratio", type=float, default=0.0)
    p.add_argument("--mock", action="store_true", help="Force mock mode even if a key is set.")
    p.add_argument("--send", action="store_true", help="Forward usage to the gateway.")
    p.add_argument("--provider-account-id", help="Required with --send.")
    p.add_argument("--agent-id")
    args = p.parse_args(argv)

    connector = get_connector(args.provider, force_mock=args.mock)
    req = ConnectorRequest(
        model=args.model,
        prompt=args.prompt,
        max_output_tokens=args.max_output_tokens,
        cached_ratio=args.cached_ratio,
    )
    result = connector.complete(req)

    print(f"# {args.provider} · {'LIVE' if not result.mocked else 'MOCK'} mode")
    print(json.dumps(result.to_dict(), indent=2))

    if args.send:
        if not args.provider_account_id:
            print("\nerror: --send requires --provider-account-id", file=sys.stderr)
            return 2
        try:
            decision = send_to_gateway(result, args.provider_account_id, args.agent_id)
        except GatewayError as exc:
            print(f"\ngateway error: {exc}", file=sys.stderr)
            return 1
        print("\n# Gateway decision")
        print(json.dumps(decision, indent=2))
        if decision.get("status") == "BLOCKED":
            return 3  # non-zero so callers/CI can react to a block

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
