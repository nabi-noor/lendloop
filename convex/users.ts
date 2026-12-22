import { ConvexError, v } from "convex/values";
import { internalMutation, mutation, query } from "./_generated/server";
import { findUser, requireAdmin } from "./lib/auth";
import { rating } from "./lib/ratings";

/** Called after sign-in. Creates the user on first visit, always as "user". */
export const ensure = mutation({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new ConvexError("Please sign in first.");
    if (!identity.email) {
      throw new ConvexError("Your account needs an email address.");
    }
    const profile = {
      name: identity.name?.trim() || identity.email.split("@")[0],
      email: identity.email.toLowerCase(),
    };
    const existing = await findUser(ctx);
    if (!existing) {
      return await ctx.db.insert("users", {
        ...profile,
        tokenIdentifier: identity.tokenIdentifier,
        role: "user",
        trustedLender: false,
      });
    }
    if (existing.name !== profile.name || existing.email !== profile.email) {
      await ctx.db.patch("users", existing._id, profile);
    }
    return existing._id;
  },
});

export const me = query({
  args: {},
  handler: async (ctx) => {
    const user = await findUser(ctx);
    if (!user) return null;
    const { _id, name, role, trustedLender } = user;
    return {
      _id,
      name,
      role,
      trustedLender,
      lenderRating: rating(user.asLender),
      borrowerRating: rating(user.asBorrower),
    };
  },
});

export const list = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const users = await ctx.db.query("users").order("desc").take(200);
    return users.map((user) => ({
      _id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      trustedLender: user.trustedLender,
      lenderRating: rating(user.asLender),
      borrowerRating: rating(user.asBorrower),
    }));
  },
});

export const setTrustedLender = mutation({
  args: { userId: v.id("users"), trusted: v.boolean() },
  handler: async (ctx, { userId, trusted }) => {
    await requireAdmin(ctx);
    if (!(await ctx.db.get("users", userId))) {
      throw new ConvexError("That person no longer exists.");
    }
    await ctx.db.patch("users", userId, { trustedLender: trusted });
  },
});

/**
 * Command line only: npx convex run users:makeAdmin '{"email":"you@example.com"}'
 * It's internal, so no client can call it.
 */
export const makeAdmin = internalMutation({
  args: { email: v.string() },
  handler: async (ctx, { email }) => {
    const user = await ctx.db
      .query("users")
      .withIndex("by_email", (q) => q.eq("email", email.toLowerCase()))
      .unique();
    if (!user) throw new Error("No such user. Sign in to the app once first.");
    await ctx.db.patch("users", user._id, { role: "admin" });
    return `${user.name} is now an admin.`;
  },
});
