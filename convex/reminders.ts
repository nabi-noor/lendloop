import { v } from "convex/values";
import { Id } from "./_generated/dataModel";
import {
  internalMutation,
  internalQuery,
  MutationCtx,
} from "./_generated/server";
import { firstName } from "./lib/auth";
import { addDays } from "./lib/dates";
import { scrub } from "./lib/signing";

const BATCH = 100;

/** Overdue loans that haven't had a reminder today. */
export const due = internalQuery({
  args: { today: v.string() },
  handler: async (ctx, { today }) => {
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_reminder_due", (q) =>
        q
          .eq("status", "approved")
          .gt("nextReminderDate", "")
          .lte("nextReminderDate", today),
      )
      .take(BATCH + 1);
    const items = await Promise.all(
      loans.slice(0, BATCH).map(async (loan) => {
        const [tool, borrower] = await Promise.all([
          ctx.db.get("tools", loan.toolId),
          ctx.db.get("users", loan.borrowerId),
        ]);
        return (
          borrower && {
            loanId: loan._id,
            date: today,
            recipient: { name: firstName(borrower), email: borrower.email },
            toolName: tool?.name ?? "a tool",
            endDate: loan.endDate,
          }
        );
      }),
    );
    return {
      loans: items.filter((item) => item !== null),
      hasMore: loans.length > BATCH,
    };
  },
});

async function save(
  ctx: MutationCtx,
  loanId: Id<"loans">,
  date: string,
  result: { status: "sent" | "failed"; lastError?: string },
) {
  const existing = await ctx.db
    .query("reminders")
    .withIndex("by_loan_and_date", (q) =>
      q.eq("loanId", loanId).eq("date", date),
    )
    .unique();
  // A late "failed" must not overwrite a "sent".
  if (existing?.status === "sent") return "already-recorded" as const;

  const fields = {
    status: result.status,
    lastError: result.lastError,
    recordedAt: Date.now(),
  };
  if (existing) await ctx.db.patch("reminders", existing._id, fields);
  else await ctx.db.insert("reminders", { loanId, date, ...fields });
  return "recorded" as const;
}

/** Also moves the loan's next reminder on, so nobody gets two in one day. */
export async function markReminderSent(
  ctx: MutationCtx,
  loanId: Id<"loans">,
  date: string,
) {
  const outcome = await save(ctx, loanId, date, { status: "sent" });
  const loan = await ctx.db.get("loans", loanId);
  const next = addDays(date, 1);
  if (loan?.status === "approved" && (loan.nextReminderDate ?? "") < next) {
    await ctx.db.patch("loans", loanId, { nextReminderDate: next });
  }
  return outcome;
}

/** n8n's write-back. Calling it twice for the same day changes nothing. */
export const record = internalMutation({
  args: {
    loanId: v.string(),
    date: v.string(),
    status: v.union(v.literal("sent"), v.literal("failed")),
    error: v.optional(v.string()),
  },
  handler: async (ctx, { loanId: rawId, date, status, error }) => {
    const loanId = ctx.db.normalizeId("loans", rawId);
    const loan = loanId && (await ctx.db.get("loans", loanId));
    if (!loan) return "unknown-loan" as const;

    if (status === "sent") return await markReminderSent(ctx, loan._id, date);
    return await save(ctx, loan._id, date, {
      status,
      lastError: scrub(error ?? "Unknown error"),
    });
  },
});

export const recordWorkflowError = internalMutation({
  args: {
    executionId: v.string(),
    workflow: v.string(),
    node: v.string(),
    message: v.string(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("workflowErrors")
      .withIndex("by_execution", (q) => q.eq("executionId", args.executionId))
      .unique();
    if (existing) return "already-recorded" as const;
    await ctx.db.insert("workflowErrors", {
      executionId: args.executionId.slice(0, 100),
      workflow: args.workflow.slice(0, 100),
      node: args.node.slice(0, 100),
      message: scrub(args.message),
      resolved: false,
    });
    return "recorded" as const;
  },
});
