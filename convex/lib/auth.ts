import { ConvexError } from "convex/values";
import { Doc } from "../_generated/dataModel";
import { MutationCtx, QueryCtx } from "../_generated/server";

type Ctx = QueryCtx | MutationCtx;

export async function findUser(ctx: Ctx): Promise<Doc<"users"> | null> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return null;
  return await ctx.db
    .query("users")
    .withIndex("by_token", (q) =>
      q.eq("tokenIdentifier", identity.tokenIdentifier),
    )
    .unique();
}

/** Every signed-in function starts here. The caller never tells us who they are. */
export async function requireUser(ctx: Ctx): Promise<Doc<"users">> {
  const user = await findUser(ctx);
  if (!user) throw new ConvexError("Please sign in first.");
  return user;
}

export async function requireAdmin(ctx: Ctx): Promise<Doc<"users">> {
  const user = await requireUser(ctx);
  if (user.role !== "admin") throw new ConvexError("Only admins can do this.");
  return user;
}

export function firstName(user: Doc<"users"> | null): string {
  return user?.name.split(" ")[0] ?? "A neighbor";
}
