import crypto from "crypto";

// AES-256-GCM encryption for provider API keys at rest.
// The key is never returned to the client; the UI only ever shows the last 4
// characters (see maskApiKey / apiKeyLast4 on ProviderAccount).

const ALGO = "aes-256-gcm";

function getKey(): Buffer {
  const hex = process.env.ENCRYPTION_KEY ?? "";
  if (hex.length !== 64) {
    // 32 bytes = 64 hex chars. Fall back to a derived key so dev never crashes,
    // but warn loudly.
    if (process.env.NODE_ENV === "production") {
      throw new Error("ENCRYPTION_KEY must be a 64-char hex string (32 bytes).");
    }
    return crypto.createHash("sha256").update(hex || "dev-fallback").digest();
  }
  return Buffer.from(hex, "hex");
}

export function encryptApiKey(plain: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGO, getKey(), iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  // Store iv:tag:ciphertext, all hex.
  return `${iv.toString("hex")}:${tag.toString("hex")}:${enc.toString("hex")}`;
}

export function decryptApiKey(blob: string): string {
  const [ivHex, tagHex, dataHex] = blob.split(":");
  const decipher = crypto.createDecipheriv(ALGO, getKey(), Buffer.from(ivHex, "hex"));
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  return Buffer.concat([
    decipher.update(Buffer.from(dataHex, "hex")),
    decipher.final(),
  ]).toString("utf8");
}

export function lastFour(key: string): string {
  const trimmed = key.trim();
  return trimmed.length <= 4 ? trimmed : trimmed.slice(-4);
}

// Display form: always masked, only last 4 shown.
export function maskApiKey(last4: string | null | undefined): string {
  if (!last4) return "—";
  return `••••••••••••${last4}`;
}
