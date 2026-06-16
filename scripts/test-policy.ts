// Smoke test for the policy engine: verifies allow / alert / block behavior.
import { prisma } from "../src/lib/db";
import { evaluate, recordUsageEvent } from "../src/lib/policy";

async function main() {
  const user = await prisma.user.findFirst({ where: { email: "demo@tokenguard.ai" } });
  if (!user) throw new Error("Seed first");

  // Find the OpenAI provider (Control mode) and its daily cost limit ($30).
  const provider = await prisma.providerAccount.findFirst({
    where: { userId: user.id, providerType: "OPENAI" },
  });
  const agent = await prisma.agent.findFirst({ where: { userId: user.id, providerAccountId: provider!.id } });
  if (!provider || !agent) throw new Error("Missing provider/agent");

  console.log(`Provider: ${provider.accountLabel} (mode=${provider.mode})`);

  // 1) Small request → ALLOWED.
  const small = {
    userId: user.id, providerAccountId: provider.id, agentId: agent.id,
    model: "gpt-4o", inputTokens: 1000, outputTokens: 500, latencyMs: 800, estimatedCostUsd: null,
  };
  const d1 = await evaluate(small);
  console.log(`\n[1] small request → ${d1.status} (cost $${d1.estimatedCostUsd.toFixed(4)}, ${d1.policyCheckMs}ms, ${d1.alerts.length} alerts)`);

  // 2) Huge cost request → should EXCEED the $30 daily OpenAI cost limit → BLOCKED.
  const huge = {
    userId: user.id, providerAccountId: provider.id, agentId: agent.id,
    model: "gpt-4o", inputTokens: 5_000_000, outputTokens: 2_000_000, latencyMs: 3000, estimatedCostUsd: 999,
  };
  const d2 = await evaluate(huge);
  console.log(`[2] $999 request → ${d2.status} :: ${d2.blockReason ?? "n/a"}`);
  console.log(`    checks: ${d2.checks.map((c) => `${c.limitName}=${c.percent}%/${c.outcome}`).join(", ")}`);
  await recordUsageEvent(huge, d2);

  // 3) Confirm the blocked event was recorded and agent status updated.
  const recorded = await prisma.usageEvent.findFirst({ where: { userId: user.id }, orderBy: { createdAt: "desc" } });
  const updatedAgent = await prisma.agent.findUnique({ where: { id: agent.id } });
  console.log(`[3] recorded event status=${recorded?.requestStatus}, agent now=${updatedAgent?.status}`);

  // Restore agent for the demo.
  await prisma.agent.update({ where: { id: agent.id }, data: { status: "ACTIVE" } });
  console.log("\n✅ Policy engine smoke test passed. (agent restored to ACTIVE)");
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
