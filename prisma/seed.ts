import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import crypto from "crypto";

const prisma = new PrismaClient();

// ---- local copies of crypto/pricing so the seed has no app-import coupling ----
const ALGO = "aes-256-gcm";
function key() {
  const hex = process.env.ENCRYPTION_KEY ?? "";
  return hex.length === 64
    ? Buffer.from(hex, "hex")
    : crypto.createHash("sha256").update(hex || "dev-fallback").digest();
}
function encrypt(plain: string) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv(ALGO, key(), iv);
  const enc = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return `${iv.toString("hex")}:${c.getAuthTag().toString("hex")}:${enc.toString("hex")}`;
}
const PRICING: Record<string, { input: number; output: number }> = {
  "gpt-4.1": { input: 2, output: 8 },
  "gpt-4o": { input: 2.5, output: 10 },
  "claude-sonnet-4": { input: 3, output: 15 },
  "claude-opus-4": { input: 15, output: 75 },
  "sonar-pro": { input: 3, output: 15 },
  "custom-model": { input: 1, output: 2 },
};
function estCost(model: string, input: number, output: number) {
  const p = PRICING[model] ?? { input: 1, output: 2 };
  return Math.round(((input * p.input + output * p.output) / 1_000_000) * 1e6) / 1e6;
}
function rand(min: number, max: number) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}
function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

async function main() {
  console.log("🌱 Seeding TokenGuard AI...");

  // Fresh start for deterministic demo data.
  await prisma.auditLog.deleteMany();
  await prisma.alert.deleteMany();
  await prisma.usageEvent.deleteMany();
  await prisma.usageLimit.deleteMany();
  await prisma.providerHealth.deleteMany();
  await prisma.agent.deleteMany();
  await prisma.providerAccount.deleteMany();
  await prisma.userSettings.deleteMany();
  await prisma.user.deleteMany();

  const passwordHash = await bcrypt.hash("password123", 10);
  const user = await prisma.user.create({
    data: {
      name: "Demo User",
      email: "demo@tokenguard.ai",
      passwordHash,
      settings: { create: { defaultCurrency: "USD", defaultPeriod: "MONTHLY", failPolicy: "FAIL_CLOSED" } },
    },
  });
  console.log(`👤 Demo user: demo@tokenguard.ai / password123`);

  // ---- Provider accounts ----
  const openai = await prisma.providerAccount.create({
    data: {
      userId: user.id,
      providerName: "OpenAI",
      providerType: "OPENAI",
      accountLabel: "Personal OpenAI",
      encryptedApiKey: encrypt("sk-proj-DEMOkey1234abcd5678efgh9012"),
      apiKeyLast4: "9012",
      status: "ACTIVE",
      mode: "CONTROL",
      monthlyBudget: 200,
      notes: "Personal account for side projects.",
      health: { create: { status: "OPERATIONAL", message: "All systems normal" } },
    },
  });

  const claude = await prisma.providerAccount.create({
    data: {
      userId: user.id,
      providerName: "Anthropic",
      providerType: "ANTHROPIC",
      accountLabel: "Work Claude",
      encryptedApiKey: encrypt("sk-ant-DEMOkeyABCD1234wxyz5678lmno"),
      apiKeyLast4: "lmno",
      status: "ACTIVE",
      mode: "CONTROL",
      monthlyBudget: 500,
      notes: "Team workspace key. Control mode enabled.",
      health: { create: { status: "OPERATIONAL", message: "All systems normal" } },
    },
  });

  const perplexity = await prisma.providerAccount.create({
    data: {
      userId: user.id,
      providerName: "Perplexity",
      providerType: "PERPLEXITY",
      accountLabel: "Perplexity Research",
      encryptedApiKey: encrypt("pplx-DEMOkey4321dcba8765hgfe2109"),
      apiKeyLast4: "2109",
      status: "ACTIVE",
      mode: "MONITOR",
      monthlyBudget: 100,
      notes: "Research subscription. Monitor only.",
      health: { create: { status: "DEGRADED", message: "Elevated latency reported" } },
    },
  });

  // ---- Agents ----
  const claudeCode = await prisma.agent.create({
    data: {
      userId: user.id, providerAccountId: claude.id, name: "Claude Code - Personal",
      type: "CLAUDE_CODE", defaultModel: "claude-sonnet-4", status: "ACTIVE",
      description: "Local coding agent for personal repos.",
      dailyTokenLimit: 2_000_000, monthlyTokenLimit: 40_000_000,
      dailyCostLimit: 25, monthlyCostLimit: 400,
    },
  });
  const codex = await prisma.agent.create({
    data: {
      userId: user.id, providerAccountId: openai.id, name: "Codex CLI - Project",
      type: "CODEX", defaultModel: "gpt-4.1", status: "ACTIVE",
      description: "CI automation agent.",
      dailyTokenLimit: 1_000_000, monthlyTokenLimit: 20_000_000,
      dailyCostLimit: 15, monthlyCostLimit: 150,
    },
  });
  const chatgpt = await prisma.agent.create({
    data: {
      userId: user.id, providerAccountId: openai.id, name: "ChatGPT API - Resume Helper",
      type: "CHATGPT_API", defaultModel: "gpt-4o", status: "ACTIVE",
      description: "User-facing resume assistant.",
      dailyTokenLimit: 500_000, monthlyTokenLimit: 10_000_000,
      dailyCostLimit: 10, monthlyCostLimit: 80,
    },
  });
  const pplxAgent = await prisma.agent.create({
    data: {
      userId: user.id, providerAccountId: perplexity.id, name: "Perplexity Agent - Research",
      type: "PERPLEXITY_AGENT", defaultModel: "sonar-pro", status: "ACTIVE",
      description: "Background research crawler.",
      dailyTokenLimit: 300_000, monthlyTokenLimit: 6_000_000,
      dailyCostLimit: 8, monthlyCostLimit: 60,
    },
  });

  const agents = [
    { agent: claudeCode, provider: claude, models: ["claude-sonnet-4", "claude-opus-4"] },
    { agent: codex, provider: openai, models: ["gpt-4.1"] },
    { agent: chatgpt, provider: openai, models: ["gpt-4o"] },
    { agent: pplxAgent, provider: perplexity, models: ["sonar-pro"] },
  ];

  // ---- Usage limits ----
  await prisma.usageLimit.createMany({
    data: [
      {
        userId: user.id, scopeType: "USER", scopeId: null, scopeLabel: "All usage",
        name: "Org monthly cost cap", limitType: "COST", limitValue: 600, period: "MONTHLY",
        actionOnExceed: "BLOCK", warningThreshold1: 50, warningThreshold2: 80, warningThreshold3: 90,
      },
      {
        userId: user.id, scopeType: "AGENT", scopeId: claudeCode.id, scopeLabel: claudeCode.name,
        name: "Claude Code daily tokens", limitType: "TOKEN", limitValue: 2_000_000, period: "DAILY",
        actionOnExceed: "PAUSE_AGENT", warningThreshold1: 50, warningThreshold2: 80, warningThreshold3: 90,
      },
      {
        userId: user.id, scopeType: "PROVIDER", scopeId: openai.id, scopeLabel: openai.accountLabel,
        name: "OpenAI daily cost", limitType: "COST", limitValue: 30, period: "DAILY",
        actionOnExceed: "BLOCK", warningThreshold1: 50, warningThreshold2: 80, warningThreshold3: 90,
      },
      {
        userId: user.id, scopeType: "MODEL", scopeId: "claude-opus-4", scopeLabel: "claude-opus-4",
        name: "Opus monthly tokens", limitType: "TOKEN", limitValue: 8_000_000, period: "MONTHLY",
        actionOnExceed: "WARN", warningThreshold1: 50, warningThreshold2: 80, warningThreshold3: 90,
      },
      {
        userId: user.id, scopeType: "AGENT", scopeId: chatgpt.id, scopeLabel: chatgpt.name,
        name: "Resume Helper daily requests", limitType: "REQUEST", limitValue: 200, period: "DAILY",
        actionOnExceed: "MANUAL_APPROVAL", warningThreshold1: 50, warningThreshold2: 80, warningThreshold3: 90,
      },
    ],
  });

  // ---- Usage events: last 14 days ----
  console.log("📊 Generating 14 days of usage events...");
  const now = new Date();
  let eventCount = 0;
  const events: any[] = [];

  for (let dayOffset = 13; dayOffset >= 0; dayOffset--) {
    const eventsToday = rand(8, 18);
    for (let i = 0; i < eventsToday; i++) {
      const { agent, provider, models } = pick(agents);
      const model = pick(models);
      const ts = new Date(now);
      ts.setDate(now.getDate() - dayOffset);
      ts.setHours(rand(7, 22), rand(0, 59), rand(0, 59), 0);

      const inputTokens = rand(500, 40_000);
      const outputTokens = rand(200, 12_000);
      const cachedTokens = Math.random() < 0.4 ? rand(0, Math.floor(inputTokens * 0.5)) : 0;
      const reasoningTokens = model.includes("opus") || model.includes("4.1") ? rand(0, 3000) : 0;
      const totalTokens = inputTokens + outputTokens + reasoningTokens;
      const cost = estCost(model, inputTokens, outputTokens);

      // ~6% blocked, ~4% failed, rest allowed.
      const roll = Math.random();
      let status = "ALLOWED";
      let blockReason: string | null = null;
      if (roll < 0.04) {
        status = "FAILED";
        blockReason = "Provider timeout";
      } else if (roll < 0.10) {
        status = "BLOCKED";
        blockReason = "Daily cost limit exceeded";
      }

      events.push({
        userId: user.id,
        providerAccountId: provider.id,
        agentId: agent.id,
        model,
        inputTokens,
        outputTokens,
        cachedTokens,
        reasoningTokens,
        totalTokens,
        estimatedCostUsd: cost,
        latencyMs: rand(180, 4200),
        policyCheckMs: rand(1, 9),
        requestStatus: status,
        blockReason,
        createdAt: ts,
      });
      eventCount++;
    }
  }
  await prisma.usageEvent.createMany({ data: events });
  console.log(`   ${eventCount} usage events created.`);

  // ---- A few alerts ----
  await prisma.alert.createMany({
    data: [
      {
        userId: user.id, providerAccountId: openai.id, agentId: codex.id,
        title: "OpenAI daily cost: 80% threshold reached",
        message: "Provider OpenAI daily cost usage reached 82% of the $30 limit.",
        severity: "WARNING", thresholdPercent: 80, currentUsage: 24.6, limitValue: 30, status: "NEW",
      },
      {
        userId: user.id, providerAccountId: claude.id, agentId: claudeCode.id,
        title: "Claude Code daily tokens: 90% threshold reached",
        message: "Agent Claude Code daily token usage reached 91% of the 2,000,000 limit.",
        severity: "WARNING", thresholdPercent: 90, currentUsage: 1_820_000, limitValue: 2_000_000, status: "NEW",
      },
      {
        userId: user.id, providerAccountId: openai.id, agentId: chatgpt.id,
        title: "Org monthly cost cap: 50% threshold reached",
        message: "User-level monthly cost reached 53% of the $600 cap.",
        severity: "INFO", thresholdPercent: 50, currentUsage: 318, limitValue: 600, status: "ACKNOWLEDGED",
      },
    ],
  });

  await prisma.auditLog.create({
    data: {
      userId: user.id, action: "CREATE", entityType: "SETTINGS", entityId: user.id,
      newValue: JSON.stringify({ event: "Account seeded with demo data" }),
    },
  });

  console.log("✅ Seed complete.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
