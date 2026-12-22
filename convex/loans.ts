import { paginationOptsValidator } from "convex/server";
import { ConvexError, v } from "convex/values";
import { Doc, Id } from "./_generated/dataModel";
import { mutation, MutationCtx, query, QueryCtx } from "./_generated/server";
import { firstName, requireAdmin, requireUser } from "./lib/auth";
import { addDays, assertDate, occupied, overlaps, today } from "./lib/dates";
import { rating } from "./lib/ratings";
import { enqueue } from "./outbox";
import { photoUrls } from "./photos";

const MAX_LOAN_DAYS = 60;

function loansFor(
  ctx: QueryCtx | MutationCtx,
  toolId: Id<"tools">,
  status: "approved" | "requested",
) {
  return ctx.db
    .query("loans")
    .withIndex("by_tool", (q) => q.eq("toolId", toolId).eq("status", status))
    .take(500);
}

async function hasConflict(
  ctx: MutationCtx,
  loan: { toolId: Id<"tools">; startDate: string; endDate: string },
) {
  const approved = await loansFor(ctx, loan.toolId, "approved");
  const now = today();
  return approved.some((other) => overlaps(occupied(other, now), loan));
}

export const request = mutation({
  args: { toolId: v.id("tools"), startDate: v.string(), endDate: v.string() },
  handler: async (ctx, { toolId, startDate, endDate }) => {
    const user = await requireUser(ctx);
    assertDate(startDate);
    assertDate(endDate);
    // One day of slack, since "today" may still be yesterday in UTC terms.
    if (startDate < addDays(today(), -1)) {
      throw new ConvexError("The start date is in the past.");
    }
    if (endDate < startDate) {
      throw new ConvexError("The end date is before the start date.");
    }
    if (endDate > addDays(startDate, MAX_LOAN_DAYS - 1)) {
      throw new ConvexError(`Loans can last up to ${MAX_LOAN_DAYS} days.`);
    }

    const tool = await ctx.db.get("tools", toolId);
    if (!tool || tool.hidden) throw new ConvexError("Tool not found.");
    if (tool.ownerId === user._id) {
      throw new ConvexError("This tool is already yours.");
    }
    if (await hasConflict(ctx, { toolId, startDate, endDate })) {
      throw new ConvexError("The tool is already booked for those dates.");
    }
    const pending = await loansFor(ctx, toolId, "requested");
    const duplicate = pending.some(
      (loan) =>
        loan.borrowerId === user._id && overlaps(loan, { startDate, endDate }),
    );
    if (duplicate) {
      throw new ConvexError("You already asked for this tool on those dates.");
    }

    const loanId = await ctx.db.insert("loans", {
      toolId,
      ownerId: tool.ownerId,
      borrowerId: user._id,
      startDate,
      endDate,
      status: "requested",
    });
    await enqueue(ctx, "loan.requested", loanId, tool.ownerId);
    return loanId;
  },
});

async function requireOwnedLoan(ctx: MutationCtx, loanId: Id<"loans">) {
  const user = await requireUser(ctx);
  const loan = await ctx.db.get("loans", loanId);
  // Same answer for "missing" and "not yours", so IDs can't be probed.
  if (!loan || loan.ownerId !== user._id) {
    throw new ConvexError("Loan not found.");
  }
  return loan;
}

export const approve = mutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, { loanId }) => {
    const loan = await requireOwnedLoan(ctx, loanId);
    if (loan.status !== "requested") {
      throw new ConvexError("This request was already answered.");
    }
    if (loan.endDate < addDays(today(), -1)) {
      throw new ConvexError("Those dates have passed.");
    }
    // Checked in the same transaction as the write, so two approvals at the
    // same moment can't double-book a tool.
    if (await hasConflict(ctx, loan)) {
      throw new ConvexError("The tool is already booked for those dates.");
    }
    const tool = await ctx.db.get("tools", loan.toolId);
    await ctx.db.patch("loans", loanId, {
      status: "approved",
      handover: tool
        ? { condition: tool.condition, notes: tool.conditionNotes ?? "" }
        : undefined,
      nextReminderDate: addDays(loan.endDate, 1),
    });
    await enqueue(ctx, "loan.approved", loanId, loan.borrowerId);

    const waiting = await loansFor(ctx, loan.toolId, "requested");
    for (const other of waiting.filter((other) => overlaps(other, loan))) {
      await ctx.db.patch("loans", other._id, { status: "declined" });
      await enqueue(ctx, "loan.declined", other._id, other.borrowerId);
    }
  },
});

export const decline = mutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, { loanId }) => {
    const loan = await requireOwnedLoan(ctx, loanId);
    if (loan.status !== "requested") {
      throw new ConvexError("This request was already answered.");
    }
    await ctx.db.patch("loans", loanId, { status: "declined" });
    await enqueue(ctx, "loan.declined", loanId, loan.borrowerId);
  },
});

export const markReturned = mutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, { loanId }) => {
    const loan = await requireOwnedLoan(ctx, loanId);
    if (loan.status !== "approved") {
      throw new ConvexError("This tool isn't out on loan.");
    }
    await ctx.db.patch("loans", loanId, {
      status: "returned",
      nextReminderDate: undefined,
    });
    await enqueue(ctx, "loan.returned", loanId, loan.borrowerId);
  },
});

export const cancel = mutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, { loanId }) => {
    const user = await requireUser(ctx);
    const loan = await ctx.db.get("loans", loanId);
    if (!loan || loan.borrowerId !== user._id) {
      throw new ConvexError("Loan not found.");
    }
    if (loan.status !== "requested") {
      throw new ConvexError("Only a request that's waiting can be cancelled.");
    }
    await ctx.db.patch("loans", loanId, { status: "cancelled" });
    await enqueue(ctx, "loan.cancelled", loanId, loan.ownerId);
  },
});

/** What the automations did for a loan, newest first. */
async function activity(ctx: QueryCtx, loanId: Id<"loans">) {
  const [events, reminders] = await Promise.all([
    ctx.db
      .query("outbox")
      .withIndex("by_loan", (q) => q.eq("loanId", loanId))
      .order("desc")
      .take(10),
    ctx.db
      .query("reminders")
      .withIndex("by_loan_and_date", (q) => q.eq("loanId", loanId))
      .order("desc")
      .take(10),
  ]);
  return [
    ...events
      // A retried reminder already shows up through its reminder row.
      .filter((event) => event.type !== "loan.overdue")
      .map((event) => ({
        type: event.type as string,
        state: event.state,
        at: event.deliveredAt ?? event._creationTime,
      })),
    ...reminders.map((reminder) => ({
      type: "loan.overdue" as string,
      state: reminder.status === "sent" ? "delivered" : "failed",
      at: reminder.recordedAt,
    })),
  ].sort((a, b) => b.at - a.at);
}

async function describe(
  ctx: QueryCtx,
  loan: Doc<"loans">,
  viewer: Id<"users">,
) {
  const otherId = loan.ownerId === viewer ? loan.borrowerId : loan.ownerId;
  const [tool, other, history, report, reviews] = await Promise.all([
    ctx.db.get("tools", loan.toolId),
    ctx.db.get("users", otherId),
    activity(ctx, loan._id),
    ctx.db
      .query("reports")
      .withIndex("by_loan", (q) => q.eq("loanId", loan._id))
      .unique(),
    ctx.db
      .query("reviews")
      .withIndex("by_loan", (q) => q.eq("loanId", loan._id))
      .take(2),
  ]);
  const review = (byViewer: boolean) => {
    const found = reviews.find(
      ({ authorId }) => (authorId === viewer) === byViewer,
    );
    if (!found) return null;
    return found.hidden
      ? { stars: 0, comment: "", removed: true }
      : { stars: found.stars, comment: found.comment, removed: false };
  };
  return {
    _id: loan._id,
    toolId: tool && !tool.hidden ? tool._id : null,
    category: tool?.category ?? ("other" as const),
    cover: (await photoUrls(ctx, tool?.photos?.slice(0, 1)))[0]?.url ?? null,
    // Owners see how someone borrows, borrowers see how someone lends.
    otherRating: rating(
      loan.ownerId === viewer ? other?.asBorrower : other?.asLender,
    ),
    // Both sides see the same report, so the borrower knows what was said.
    report: report && {
      condition: report.condition,
      notes: report.notes,
      photos: await photoUrls(ctx, report.photos),
    },
    yourReview: review(true),
    theirReview: review(false),
    toolName: tool?.name ?? "Removed tool",
    startDate: loan.startDate,
    endDate: loan.endDate,
    status: loan.status,
    otherName: firstName(other),
    // The two sides need to arrange a handover, but only once it's agreed.
    otherEmail: loan.status === "approved" ? (other?.email ?? null) : null,
    activity: history,
  };
}

export const myRequests = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_borrower", (q) => q.eq("borrowerId", user._id))
      .order("desc")
      .take(50);
    return await Promise.all(
      loans.map((loan) => describe(ctx, loan, user._id)),
    );
  },
});

export const incoming = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_owner", (q) => q.eq("ownerId", user._id))
      .order("desc")
      .take(50);
    return await Promise.all(
      loans.map((loan) => describe(ctx, loan, user._id)),
    );
  },
});

export const listAll = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, { paginationOpts }) => {
    await requireAdmin(ctx);
    const result = await ctx.db
      .query("loans")
      .order("desc")
      .paginate(paginationOpts);
    const page = await Promise.all(
      result.page.map(async (loan) => {
        const [tool, owner, borrower] = await Promise.all([
          ctx.db.get("tools", loan.toolId),
          ctx.db.get("users", loan.ownerId),
          ctx.db.get("users", loan.borrowerId),
        ]);
        return {
          _id: loan._id,
          toolName: tool?.name ?? "Removed tool",
          toolHidden: tool?.hidden ?? true,
          ownerName: owner?.name ?? "Unknown",
          borrowerName: borrower?.name ?? "Unknown",
          startDate: loan.startDate,
          endDate: loan.endDate,
          status: loan.status,
        };
      }),
    );
    return { ...result, page };
  },
});
