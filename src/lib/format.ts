import type { Doc } from "../../convex/_generated/dataModel";
import type { Tone } from "@/components/ui";

export type Category = Doc<"tools">["category"];
export type Condition = Doc<"tools">["condition"];
type LoanStatus = Doc<"loans">["status"];

export const categories: Record<Category, string> = {
  "power-tools": "Power tools",
  "hand-tools": "Hand tools",
  garden: "Garden",
  kitchen: "Kitchen",
  camping: "Camping",
  cleaning: "Cleaning",
  other: "Other",
};

export type ReturnCondition = Doc<"reports">["condition"];

export const returnConditions: Record<
  ReturnCondition,
  { label: string; detail: string; tone: Tone }
> = {
  "as-lent": {
    label: "Same as I lent it",
    detail: "Nothing to report",
    tone: "green",
  },
  worn: { label: "A bit more worn", detail: "Works fine", tone: "plain" },
  damaged: {
    label: "Damaged",
    detail: "Broken, or doesn't work as before",
    tone: "red",
  },
  incomplete: {
    label: "Parts missing",
    detail: "Something didn't come back",
    tone: "red",
  },
};

export const conditionDetails: Record<Condition, string> = {
  "like-new": "No visible wear",
  good: "Light wear, works perfectly",
  "well-used": "Clear wear, still does the job",
};

export const conditions: Record<Condition, string> = {
  "like-new": "Like new",
  good: "Good",
  "well-used": "Well used",
};

const loanStatuses: Record<LoanStatus, { label: string; tone: Tone }> = {
  requested: { label: "Waiting for an answer", tone: "amber" },
  approved: { label: "Approved", tone: "green" },
  declined: { label: "Declined", tone: "plain" },
  cancelled: { label: "Cancelled", tone: "plain" },
  returned: { label: "Returned", tone: "plain" },
};

export function loanStatus(loan: {
  status: LoanStatus;
  startDate: string;
  endDate: string;
}): { label: string; tone: Tone } {
  if (loan.status === "approved") {
    const now = localToday();
    if (loan.endDate < now) return { label: "Overdue", tone: "red" };
    if (loan.startDate <= now) return { label: "On loan", tone: "green" };
  }
  return loanStatuses[loan.status];
}

/** Today where the person is, as YYYY-MM-DD. */
export function localToday(): string {
  return new Date().toLocaleDateString("en-CA");
}

const dayFormat = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

export function dateRange(startDate: string, endDate: string): string {
  const start = dayFormat.format(new Date(startDate));
  return startDate === endDate
    ? start
    : `${start} to ${dayFormat.format(new Date(endDate))}`;
}

const relative = new Intl.RelativeTimeFormat("en-US", { numeric: "auto" });

export function timeAgo(time: number): string {
  const minutes = Math.round((time - Date.now()) / 60_000);
  if (minutes > -1) return "just now";
  if (minutes > -60) return relative.format(minutes, "minute");
  if (minutes > -60 * 24) {
    return relative.format(Math.round(minutes / 60), "hour");
  }
  return relative.format(Math.round(minutes / 60 / 24), "day");
}
