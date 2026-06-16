// Enum-like value definitions shared across the app (SQLite stores these as strings).

export const PROVIDER_TYPES = [
  { value: "OPENAI", label: "OpenAI" },
  { value: "ANTHROPIC", label: "Anthropic Claude" },
  { value: "PERPLEXITY", label: "Perplexity" },
  { value: "OTHER", label: "Other / Custom" },
] as const;

export const PROVIDER_STATUS = [
  { value: "ACTIVE", label: "Active" },
  { value: "DISABLED", label: "Disabled" },
  { value: "ERROR", label: "Error" },
] as const;

export const PROVIDER_MODES = [
  { value: "MONITOR", label: "Monitor Mode" },
  { value: "CONTROL", label: "Control Mode" },
] as const;

export const AGENT_TYPES = [
  { value: "CLAUDE_CODE", label: "Claude Code" },
  { value: "CODEX", label: "Codex" },
  { value: "CHATGPT_API", label: "ChatGPT API" },
  { value: "PERPLEXITY_AGENT", label: "Perplexity Agent" },
  { value: "CURSOR_AGENT", label: "Cursor-like Agent" },
  { value: "CUSTOM", label: "Custom Agent" },
] as const;

export const AGENT_STATUS = [
  { value: "ACTIVE", label: "Active" },
  { value: "PAUSED", label: "Paused" },
  { value: "BLOCKED", label: "Blocked" },
] as const;

export const REQUEST_STATUS = [
  { value: "ALLOWED", label: "Allowed" },
  { value: "BLOCKED", label: "Blocked" },
  { value: "FAILED", label: "Failed" },
] as const;

export const LIMIT_SCOPES = [
  { value: "PROVIDER", label: "Provider-level" },
  { value: "AGENT", label: "Agent-level" },
  { value: "MODEL", label: "Model-level" },
  { value: "USER", label: "User-level" },
  { value: "PROJECT", label: "Project-level" },
] as const;

export const LIMIT_TYPES = [
  { value: "TOKEN", label: "Token limit" },
  { value: "COST", label: "Cost limit (USD)" },
  { value: "REQUEST", label: "Request count limit" },
] as const;

export const LIMIT_PERIODS = [
  { value: "DAILY", label: "Daily" },
  { value: "WEEKLY", label: "Weekly" },
  { value: "MONTHLY", label: "Monthly" },
] as const;

export const LIMIT_ACTIONS = [
  { value: "WARN", label: "Warn only" },
  { value: "PAUSE_AGENT", label: "Pause agent" },
  { value: "BLOCK", label: "Block requests" },
  { value: "MANUAL_APPROVAL", label: "Require manual approval" },
] as const;

export const ALERT_SEVERITY = [
  { value: "INFO", label: "Info" },
  { value: "WARNING", label: "Warning" },
  { value: "CRITICAL", label: "Critical" },
] as const;

export const ALERT_STATUS = [
  { value: "NEW", label: "New" },
  { value: "ACKNOWLEDGED", label: "Acknowledged" },
  { value: "RESOLVED", label: "Resolved" },
] as const;

export const HEALTH_STATUS = [
  { value: "OPERATIONAL", label: "Operational" },
  { value: "DEGRADED", label: "Degraded" },
  { value: "DOWN", label: "Down" },
] as const;

export const FAIL_POLICIES = [
  { value: "FAIL_CLOSED", label: "Fail-closed (block on outage)" },
  { value: "FAIL_OPEN", label: "Fail-open (allow on outage)" },
] as const;

// Known models for dropdowns + seed data.
export const KNOWN_MODELS = [
  "gpt-4.1",
  "gpt-4o",
  "gpt-4o-mini",
  "claude-sonnet-4",
  "claude-opus-4",
  "sonar-pro",
  "sonar",
  "custom-model",
] as const;

export function labelFor(
  list: readonly { value: string; label: string }[],
  value: string | null | undefined,
): string {
  if (!value) return "—";
  return list.find((x) => x.value === value)?.label ?? value;
}
