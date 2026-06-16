import {
  startOfDay,
  startOfWeek,
  startOfMonth,
  endOfDay,
  endOfWeek,
  endOfMonth,
} from "date-fns";

export type Period = "DAILY" | "WEEKLY" | "MONTHLY";

export function periodRange(period: Period, ref: Date = new Date()): { start: Date; end: Date } {
  switch (period) {
    case "DAILY":
      return { start: startOfDay(ref), end: endOfDay(ref) };
    case "WEEKLY":
      return { start: startOfWeek(ref, { weekStartsOn: 1 }), end: endOfWeek(ref, { weekStartsOn: 1 }) };
    case "MONTHLY":
    default:
      return { start: startOfMonth(ref), end: endOfMonth(ref) };
  }
}
