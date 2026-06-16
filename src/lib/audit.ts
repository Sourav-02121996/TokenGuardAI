import "server-only";
import { prisma } from "./db";

// Append an audit record for sensitive changes (limits, providers, agents, settings).
export async function audit(args: {
  userId: string;
  action: "CREATE" | "UPDATE" | "DELETE" | "ENFORCE";
  entityType: "PROVIDER" | "AGENT" | "LIMIT" | "ALERT" | "SETTINGS";
  entityId?: string | null;
  oldValue?: unknown;
  newValue?: unknown;
}) {
  await prisma.auditLog.create({
    data: {
      userId: args.userId,
      action: args.action,
      entityType: args.entityType,
      entityId: args.entityId ?? null,
      oldValue: args.oldValue != null ? JSON.stringify(args.oldValue) : null,
      newValue: args.newValue != null ? JSON.stringify(args.newValue) : null,
    },
  });
}
