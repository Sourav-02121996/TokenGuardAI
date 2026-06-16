// Mock pricing table (USD per 1M tokens). Used to estimate cost when the
// simulator does not supply an explicit cost. Replace with live provider
// pricing when wiring real connectors.

type Price = { input: number; output: number; cachedDiscount?: number };

const PRICING: Record<string, Price> = {
  "gpt-4.1": { input: 2.0, output: 8.0, cachedDiscount: 0.25 },
  "gpt-4o": { input: 2.5, output: 10.0, cachedDiscount: 0.5 },
  "gpt-4o-mini": { input: 0.15, output: 0.6, cachedDiscount: 0.5 },
  "claude-sonnet-4": { input: 3.0, output: 15.0, cachedDiscount: 0.1 },
  "claude-opus-4": { input: 15.0, output: 75.0, cachedDiscount: 0.1 },
  "sonar-pro": { input: 3.0, output: 15.0 },
  sonar: { input: 1.0, output: 1.0 },
  "custom-model": { input: 1.0, output: 2.0 },
};

const DEFAULT_PRICE: Price = { input: 1.0, output: 2.0 };

export function estimateCost(args: {
  model: string;
  inputTokens: number;
  outputTokens: number;
  cachedTokens?: number;
}): number {
  const p = PRICING[args.model] ?? DEFAULT_PRICE;
  const cached = args.cachedTokens ?? 0;
  const billedInput = Math.max(0, args.inputTokens - cached);
  const cachedRate = p.input * (p.cachedDiscount ?? 1);
  const cost =
    (billedInput * p.input) / 1_000_000 +
    (cached * cachedRate) / 1_000_000 +
    (args.outputTokens * p.output) / 1_000_000;
  return Math.round(cost * 1_000_000) / 1_000_000;
}

export function modelPriceLabel(model: string): string {
  const p = PRICING[model] ?? DEFAULT_PRICE;
  return `$${p.input}/1M in · $${p.output}/1M out`;
}
