// Shows a warning banner when the simulated gateway is degraded or down
// (availability requirement).
export function GatewayBanner({ status }: { status: string }) {
  if (status === "OPERATIONAL") return null;
  const isDown = status === "DOWN";
  return (
    <div
      className={
        isDown
          ? "border-b border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700"
          : "border-b border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-700"
      }
    >
      <span className="font-semibold">
        {isDown ? "⛔ Gateway DOWN — " : "⚠️ Gateway DEGRADED — "}
      </span>
      {isDown
        ? "Policy enforcement is unavailable. Requests follow your fail-open / fail-closed setting (Settings)."
        : "The AI gateway is experiencing elevated latency. Policy checks may be slower than usual."}
    </div>
  );
}
