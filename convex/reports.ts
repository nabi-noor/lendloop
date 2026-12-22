import { paginationOptsValidator } from "convex/server";
import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireAdmin, requireUser } from "./lib/auth";
import { cleanText } from "./lib/ratings";
import { returnCondition } from "./lib/validators";
import { attachPhotos, photoUrls } from "./photos";

const NOTES_MAX = 1000;

/** The owner's record of how a tool came back. One per loan, never edited. */
export const submit = mutation({
  args: {
    loanId: v.id("loans"),
    condition: returnCondition,
    notes: v.string(),
    photos: v.array(v.id("photos")),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const loan = await ctx.db.get("loans", args.loanId);
    if (!loan || loan.ownerId !== user._id) {
      throw new ConvexError("Loan not found.");
    }
    if (loan.status !== "returned") {
      throw new ConvexError("Mark the tool returned first.");
    }
    const existing = await ctx.db
      .query("reports")
      .withIndex("by_loan", (q) => q.eq("loanId", loan._id))
      .unique();
    if (existing) throw new ConvexError("You already reported this return.");
    const notes = cleanText(args.notes, NOTES_MAX, "the notes");
    const problem =
      args.condition === "damaged" || args.condition === "incomplete";
    if (problem && !notes) {
      throw new ConvexError("Describe what's damaged or missing.");
    }
    await ctx.db.insert("reports", {
      loanId: loan._id,
      condition: args.condition,
      notes,
      photos: await attachPhotos(ctx, user, args.photos),
      needsReview: problem,
    });
  },
});

export const listAll = query({
  args: { paginationOpts: paginationOptsValidator, open: v.boolean() },
  handler: async (ctx, { paginationOpts, open }) => {
    await requireAdmin(ctx);
    const result = await (
      open
        ? ctx.db
            .query("reports")
            .withIndex("by_needs_review", (q) => q.eq("needsReview", true))
        : ctx.db.query("reports")
    )
      .order("desc")
      .paginate(paginationOpts);
    const page = await Promise.all(
      result.page.map(async (report) => {
        const loan = await ctx.db.get("loans", report.loanId);
        const [tool, owner, borrower] = await Promise.all([
          loan && ctx.db.get("tools", loan.toolId),
          loan && ctx.db.get("users", loan.ownerId),
          loan && ctx.db.get("users", loan.borrowerId),
        ]);
        return {
          _id: report._id,
          at: report._creationTime,
          condition: report.condition,
          notes: report.notes,
          photos: await photoUrls(ctx, report.photos),
          needsReview: report.needsReview,
          toolName: tool?.name ?? "Removed tool",
          listingPhotos: await photoUrls(ctx, tool?.photos),
          before: loan?.handover ?? null,
          startDate: loan?.startDate ?? "",
          endDate: loan?.endDate ?? "",
          owner: owner && { name: owner.name, email: owner.email },
          borrower: borrower && { name: borrower.name, email: borrower.email },
        };
      }),
    );
    return { ...result, page };
  },
});

/** For the number on the admin tab. */
export const openCount = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const open = await ctx.db
      .query("reports")
      .withIndex("by_needs_review", (q) => q.eq("needsReview", true))
      .take(100);
    return open.length;
  },
});

export const settle = mutation({
  args: { reportId: v.id("reports") },
  handler: async (ctx, { reportId }) => {
    await requireAdmin(ctx);
    if (!(await ctx.db.get("reports", reportId))) {
      throw new ConvexError("Report not found.");
    }
    await ctx.db.patch("reports", reportId, { needsReview: false });
  },
});
