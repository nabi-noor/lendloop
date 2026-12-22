import { paginationOptsValidator } from "convex/server";
import { ConvexError, v } from "convex/values";
import { Doc } from "./_generated/dataModel";
import { mutation, query, QueryCtx } from "./_generated/server";
import { firstName, requireAdmin, requireUser } from "./lib/auth";
import { addRating, assertStars, cleanText } from "./lib/ratings";

const COMMENT_MAX = 300;

async function present(ctx: QueryCtx, review: Doc<"reviews">) {
  const [author, loan] = await Promise.all([
    ctx.db.get("users", review.authorId),
    ctx.db.get("loans", review.loanId),
  ]);
  return {
    _id: review._id,
    stars: review.stars,
    comment: review.comment,
    authorName: firstName(author),
    loanEnd: loan?.endDate ?? null,
  };
}

/**
 * One review per side per loan, once the tool is back. The borrower rates the
 * tool, the owner rates the borrower: who is calling decides which.
 */
export const submit = mutation({
  args: { loanId: v.id("loans"), stars: v.number(), comment: v.string() },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const loan = await ctx.db.get("loans", args.loanId);
    if (!loan || ![loan.ownerId, loan.borrowerId].includes(user._id)) {
      throw new ConvexError("Loan not found.");
    }
    if (loan.status !== "returned") {
      throw new ConvexError("You can leave a rating once the tool is back.");
    }
    assertStars(args.stars);
    const comment = cleanText(args.comment, COMMENT_MAX, "the comment");
    const about = user._id === loan.ownerId ? "borrower" : "tool";
    const existing = await ctx.db
      .query("reviews")
      .withIndex("by_loan", (q) => q.eq("loanId", loan._id).eq("about", about))
      .unique();
    if (existing) throw new ConvexError("You already rated this loan.");

    const personId = about === "tool" ? loan.ownerId : loan.borrowerId;
    await ctx.db.insert("reviews", {
      loanId: loan._id,
      toolId: loan.toolId,
      about,
      authorId: user._id,
      personId,
      stars: args.stars,
      comment,
      hidden: false,
    });
    const [tool, person] = await Promise.all([
      ctx.db.get("tools", loan.toolId),
      ctx.db.get("users", personId),
    ]);
    if (about === "borrower") {
      await ctx.db.patch("users", personId, {
        asBorrower: addRating(person?.asBorrower, args.stars),
      });
      return;
    }
    await ctx.db.patch("users", personId, {
      asLender: addRating(person?.asLender, args.stars),
    });
    await ctx.db.patch("tools", loan.toolId, {
      rating: addRating(tool?.rating, args.stars),
    });
  },
});

export const forTool = query({
  args: { toolId: v.id("tools") },
  handler: async (ctx, { toolId }) => {
    await requireUser(ctx);
    const tool = await ctx.db.get("tools", toolId);
    if (!tool || tool.hidden) return [];
    const reviews = await ctx.db
      .query("reviews")
      .withIndex("by_tool", (q) =>
        q.eq("toolId", toolId).eq("about", "tool").eq("hidden", false),
      )
      .order("desc")
      .take(50);
    return await Promise.all(reviews.map((review) => present(ctx, review)));
  },
});

/** What lenders said about a borrower. Only for someone they asked. */
export const forBorrower = query({
  args: { loanId: v.id("loans") },
  handler: async (ctx, { loanId }) => {
    const user = await requireUser(ctx);
    const loan = await ctx.db.get("loans", loanId);
    if (!loan || loan.ownerId !== user._id) {
      throw new ConvexError("Loan not found.");
    }
    const reviews = await ctx.db
      .query("reviews")
      .withIndex("by_person", (q) =>
        q
          .eq("personId", loan.borrowerId)
          .eq("about", "borrower")
          .eq("hidden", false),
      )
      .order("desc")
      .take(50);
    return await Promise.all(reviews.map((review) => present(ctx, review)));
  },
});

export const listAll = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, { paginationOpts }) => {
    await requireAdmin(ctx);
    const result = await ctx.db
      .query("reviews")
      .withIndex("by_hidden", (q) => q.eq("hidden", false))
      .order("desc")
      .paginate(paginationOpts);
    const page = await Promise.all(
      result.page.map(async (review) => {
        const [tool, person] = await Promise.all([
          ctx.db.get("tools", review.toolId),
          ctx.db.get("users", review.personId),
        ]);
        return {
          ...(await present(ctx, review)),
          subject:
            review.about === "tool"
              ? (tool?.name ?? "Removed tool")
              : `${person?.name ?? "Unknown"} as a borrower`,
        };
      }),
    );
    return { ...result, page };
  },
});

/** Hidden, not deleted, so the author can't post it again. */
export const remove = mutation({
  args: { reviewId: v.id("reviews") },
  handler: async (ctx, { reviewId }) => {
    await requireAdmin(ctx);
    const review = await ctx.db.get("reviews", reviewId);
    if (!review || review.hidden) throw new ConvexError("Review not found.");
    await ctx.db.patch("reviews", reviewId, { hidden: true });
    const person = await ctx.db.get("users", review.personId);
    if (review.about === "borrower") {
      await ctx.db.patch("users", review.personId, {
        asBorrower: addRating(person?.asBorrower, review.stars, -1),
      });
      return;
    }
    const tool = await ctx.db.get("tools", review.toolId);
    await ctx.db.patch("users", review.personId, {
      asLender: addRating(person?.asLender, review.stars, -1),
    });
    await ctx.db.patch("tools", review.toolId, {
      rating: addRating(tool?.rating, review.stars, -1),
    });
  },
});
