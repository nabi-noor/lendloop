import { ConvexError } from "convex/values";

const DAY = 24 * 60 * 60 * 1000;

/** Today in UTC. Used by mutations and actions only: queries must stay cacheable. */
export function today(): string {
  return new Date(Date.now()).toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10);
}

export function assertDate(date: string): void {
  const time = Date.parse(date);
  const valid =
    /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    !Number.isNaN(time) &&
    new Date(time).toISOString().slice(0, 10) === date;
  if (!valid) throw new ConvexError("Enter a valid date.");
}

type Range = { startDate: string; endDate: string };

/** ISO dates sort correctly as text, so plain comparison is enough. */
export function overlaps(a: Range, b: Range): boolean {
  return a.startDate <= b.endDate && b.startDate <= a.endDate;
}

/** A tool that is overdue is still out, so its loan runs until at least today. */
export function occupied(loan: Range, now: string): Range {
  return {
    startDate: loan.startDate,
    endDate: loan.endDate < now ? now : loan.endDate,
  };
}
