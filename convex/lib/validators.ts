import { v } from "convex/values";

export const category = v.union(
  v.literal("power-tools"),
  v.literal("hand-tools"),
  v.literal("garden"),
  v.literal("kitchen"),
  v.literal("camping"),
  v.literal("cleaning"),
  v.literal("other"),
);

export const condition = v.union(
  v.literal("like-new"),
  v.literal("good"),
  v.literal("well-used"),
);

/** How a tool came back, compared with how it went out. */
export const returnCondition = v.union(
  v.literal("as-lent"),
  v.literal("worn"),
  v.literal("damaged"),
  v.literal("incomplete"),
);

export const loanStatus = v.union(
  v.literal("requested"),
  v.literal("approved"),
  v.literal("declined"),
  v.literal("cancelled"),
  v.literal("returned"),
);

export const eventType = v.union(
  v.literal("loan.requested"),
  v.literal("loan.approved"),
  v.literal("loan.declined"),
  v.literal("loan.cancelled"),
  v.literal("loan.returned"),
  v.literal("loan.overdue"),
);
