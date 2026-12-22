import { ConvexError, v } from "convex/values";
import { Id } from "./_generated/dataModel";
import { mutation, MutationCtx, query, QueryCtx } from "./_generated/server";
import { firstName, requireUser } from "./lib/auth";
import { assertDate } from "./lib/dates";
import { category, condition } from "./lib/validators";
import { enqueue } from "./outbox";

const details = {
  name: v.string(),
  category,
  condition,
  description: v.string(),
};

function clean<T extends { name: string; description: string }>(input: T): T {
  const name = input.name.trim();
  const description = input.description.trim();
  if (name.length < 2 || name.length > 80) {
    throw new ConvexError("Give the tool a name of 2 to 80 characters.");
  }
  if (description.length > 500) {
    throw new ConvexError("Keep the description under 500 characters.");
  }
  return { ...input, name, description };
}

function approvedLoans(ctx: QueryCtx | MutationCtx, toolId: Id<"tools">) {
  return ctx.db
    .query("loans")
    .withIndex("by_tool", (q) =>
      q.eq("toolId", toolId).eq("status", "approved"),
    )
    .take(100);
}

/** The only tool query that works signed out. Name and category, nothing else. */
export const listPublic = query({
  args: {},
  handler: async (ctx) => {
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_hidden", (q) => q.eq("hidden", false))
      .order("desc")
      .take(60);
    return tools.map(({ name, category }) => ({ name, category }));
  },
});

export const browse = query({
  // The client passes its own date: reading the clock here would stop caching.
  args: { today: v.string(), category: v.optional(category) },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    assertDate(args.today);
    const { category } = args;
    const tools = await (
      category
        ? ctx.db
            .query("tools")
            .withIndex("by_category", (q) =>
              q.eq("hidden", false).eq("category", category),
            )
        : ctx.db
            .query("tools")
            .withIndex("by_hidden", (q) => q.eq("hidden", false))
    )
      .order("desc")
      .take(100);

    return await Promise.all(
      tools.map(async (tool) => {
        const [owner, loans] = await Promise.all([
          ctx.db.get("users", tool.ownerId),
          approvedLoans(ctx, tool._id),
        ]);
        const out = loans.find((loan) => loan.startDate <= args.today);
        return {
          _id: tool._id,
          name: tool.name,
          category: tool.category,
          condition: tool.condition,
          description: tool.description,
          ownerName: firstName(owner),
          trustedLender: owner?.trustedLender ?? false,
          isMine: tool.ownerId === user._id,
          availability: !out
            ? ("available" as const)
            : out.endDate < args.today
              ? ("overdue" as const)
              : ("on-loan" as const),
          // Dates only. Who has the tool is between them and the owner.
          booked: loans
            .map(({ startDate, endDate }) => ({ startDate, endDate }))
            .sort((a, b) => a.startDate.localeCompare(b.startDate)),
        };
      }),
    );
  },
});

export const mine = query({
  args: { today: v.string() },
  handler: async (ctx, { today }) => {
    const user = await requireUser(ctx);
    assertDate(today);
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_owner", (q) =>
        q.eq("ownerId", user._id).eq("hidden", false),
      )
      .order("desc")
      .take(100);
    return await Promise.all(
      tools.map(async (tool) => {
        const loans = await approvedLoans(ctx, tool._id);
        return {
          _id: tool._id,
          name: tool.name,
          category: tool.category,
          condition: tool.condition,
          description: tool.description,
          onLoan: loans.some((loan) => loan.startDate <= today),
          hasApprovedLoan: loans.length > 0,
        };
      }),
    );
  },
});

export const create = mutation({
  args: details,
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    return await ctx.db.insert("tools", {
      ...clean(args),
      ownerId: user._id,
      hidden: false,
    });
  },
});

export const update = mutation({
  args: { toolId: v.id("tools"), ...details },
  handler: async (ctx, { toolId, ...input }) => {
    const user = await requireUser(ctx);
    const tool = await ctx.db.get("tools", toolId);
    if (!tool || tool.hidden) throw new ConvexError("Tool not found.");
    if (tool.ownerId !== user._id) {
      throw new ConvexError("You can only edit your own tools.");
    }
    await ctx.db.patch("tools", toolId, clean(input));
  },
});

export const remove = mutation({
  args: { toolId: v.id("tools") },
  handler: async (ctx, { toolId }) => {
    const user = await requireUser(ctx);
    const tool = await ctx.db.get("tools", toolId);
    if (!tool || tool.hidden) throw new ConvexError("Tool not found.");
    if (tool.ownerId !== user._id && user.role !== "admin") {
      throw new ConvexError("You can only remove your own tools.");
    }
    // Admins may remove any listing at any time. An approved loan stays open
    // until the owner marks it returned, so reminders keep working.
    if (
      user.role !== "admin" &&
      (await approvedLoans(ctx, toolId)).length > 0
    ) {
      throw new ConvexError(
        "This tool is promised or out on loan. Mark it returned first.",
      );
    }
    await ctx.db.patch("tools", toolId, { hidden: true });
    const waiting = await ctx.db
      .query("loans")
      .withIndex("by_tool", (q) =>
        q.eq("toolId", toolId).eq("status", "requested"),
      )
      .take(500);
    for (const loan of waiting) {
      await ctx.db.patch("loans", loan._id, { status: "declined" });
      await enqueue(ctx, "loan.declined", loan._id, loan.borrowerId);
    }
  },
});
