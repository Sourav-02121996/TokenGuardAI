import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { evaluate, recordUsageEvent } from "@/lib/policy";

/**
 * Machine-to-machine usage ingestion endpoint.
 *
 * Used by the Python connector layer (python/) and, later, real provider
 * connectors. Authenticated with a static bearer token (INGEST_TOKEN) rather
 * than a user session. The owning user is derived from the provider account, so
 * callers never pass a user id.
 *
 * Runs the SAME policy engine as the in-app simulator (evaluate +
 * recordUsageEvent) and returns the ALLOWED / BLOCKED / FAILED decision.
 */

const schema = z.object({
  providerAccountId: z.string().min(1),
  agentId: z.string().nullish(),
  model: z.string().min(1),
  inputTokens: z.coerce.number().int().min(0).default(0),
  outputTokens: z.coerce.number().int().min(0).default(0),
  cachedTokens: z.coerce.number().int().min(0).default(0),
  reasoningTokens: z.coerce.number().int().min(0).default(0),
  latencyMs: z.coerce.number().int().min(0).default(0),
  estimatedCostUsd: z.coerce.number().min(0).nullish(),
});

function unauthorized() {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}

export async function POST(req: NextRequest) {
  const expected = process.env.INGEST_TOKEN;
  if (!expected) {
    return NextResponse.json({ error: "Ingest endpoint not configured" }, { status: 503 });
  }
  const auth = req.headers.get("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (token !== expected) return unauthorized();

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.errors[0]?.message ?? "Invalid payload" },
      { status: 422 },
    );
  }
  const d = parsed.data;

  // Derive the user from the provider account (ownership is implicit).
  const provider = await prisma.providerAccount.findUnique({
    where: { id: d.providerAccountId },
    select: { userId: true },
  });
  if (!provider) {
    return NextResponse.json({ error: "Provider account not found" }, { status: 404 });
  }

  const request = {
    userId: provider.userId,
    providerAccountId: d.providerAccountId,
    agentId: d.agentId ?? null,
    model: d.model,
    inputTokens: d.inputTokens,
    outputTokens: d.outputTokens,
    cachedTokens: d.cachedTokens,
    reasoningTokens: d.reasoningTokens,
    latencyMs: d.latencyMs,
    estimatedCostUsd: d.estimatedCostUsd ?? null,
  };

  const decision = await evaluate(request);
  const event = await recordUsageEvent(request, decision);

  return NextResponse.json({
    eventId: event.id,
    status: decision.status,
    blockReason: decision.blockReason,
    totalTokens: decision.totalTokens,
    estimatedCostUsd: decision.estimatedCostUsd,
    policyCheckMs: decision.policyCheckMs,
    alertsCreated: decision.alerts.length,
    checks: decision.checks,
  });
}
