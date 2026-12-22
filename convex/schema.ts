import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { ratingTotals } from "./lib/ratings";
import {
  category,
  condition,
  eventType,
  loanStatus,
  returnCondition,
} from "./lib/validators";

export default defineSchema({
  users: defineTable({
    // Clerk's issuer + subject. The only thing used to match a sign-in to a user.
    tokenIdentifier: v.string(),
    name: v.string(),
    email: v.string(),
    role: v.union(v.literal("user"), v.literal("admin")),
    trustedLender: v.boolean(),
    asLender: v.optional(ratingTotals),
    asBorrower: v.optional(ratingTotals),
  })
    .index("by_token", ["tokenIdentifier"])
    .index("by_email", ["email"]),

  tools: defineTable({
    ownerId: v.id("users"),
    name: v.string(),
    category,
    condition,
    description: v.string(),
    // Scratches, quirks, missing parts: what a borrower should know.
    conditionNotes: v.optional(v.string()),
    photos: v.optional(v.array(v.id("photos"))),
    rating: v.optional(ratingTotals),
    // Removed tools are hidden, not deleted, so past loans still make sense.
    hidden: v.boolean(),
  })
    .index("by_owner", ["ownerId", "hidden"])
    .index("by_hidden", ["hidden"])
    .index("by_category", ["hidden", "category"]),

  // Dates are calendar days, "YYYY-MM-DD", and both ends are inclusive.
  loans: defineTable({
    toolId: v.id("tools"),
    ownerId: v.id("users"),
    borrowerId: v.id("users"),
    startDate: v.string(),
    endDate: v.string(),
    status: loanStatus,
    // The listed condition when it was approved, so editing the listing later
    // can't change what a return report is compared with.
    handover: v.optional(v.object({ condition, notes: v.string() })),
    // First day a reminder is due. Set while approved, moved on after each send.
    nextReminderDate: v.optional(v.string()),
  })
    .index("by_tool", ["toolId", "status"])
    .index("by_owner", ["ownerId"])
    .index("by_borrower", ["borrowerId"])
    .index("by_reminder_due", ["status", "nextReminderDate"]),

  // An uploaded file and who uploaded it. Clients never see storage IDs.
  photos: defineTable({
    storageId: v.id("_storage"),
    userId: v.id("users"),
    attached: v.boolean(),
  })
    .index("by_storage", ["storageId"])
    .index("by_user", ["userId", "attached"])
    .index("by_attached", ["attached"]),

  reports: defineTable({
    loanId: v.id("loans"),
    condition: returnCondition,
    notes: v.string(),
    photos: v.array(v.id("photos")),
    // True for damage or missing parts until an admin settles it.
    needsReview: v.boolean(),
  })
    .index("by_loan", ["loanId"])
    .index("by_needs_review", ["needsReview"]),

  // Borrowers rate the tool, owners rate the borrower.
  reviews: defineTable({
    loanId: v.id("loans"),
    toolId: v.id("tools"),
    about: v.union(v.literal("tool"), v.literal("borrower")),
    authorId: v.id("users"),
    // Whose rating it counts towards.
    personId: v.id("users"),
    stars: v.number(),
    comment: v.string(),
    hidden: v.boolean(),
  })
    .index("by_loan", ["loanId", "about"])
    .index("by_tool", ["toolId", "about", "hidden"])
    .index("by_person", ["personId", "about", "hidden"])
    .index("by_hidden", ["hidden"]),

  // Written in the same transaction as the loan change, so no event is lost.
  // Holds references only: names and emails are looked up when sending.
  outbox: defineTable({
    type: eventType,
    loanId: v.id("loans"),
    recipientId: v.id("users"),
    reminderId: v.optional(v.id("reminders")),
    state: v.union(
      v.literal("pending"),
      v.literal("sending"),
      v.literal("delivered"),
      v.literal("failed"),
    ),
    attempts: v.number(),
    // When the current wait or send should be over. The sweeper uses it.
    dueAt: v.number(),
    deliveredAt: v.optional(v.number()),
    lastError: v.optional(v.string()),
  })
    .index("by_loan", ["loanId"])
    .index("by_state", ["state", "dueAt"]),

  // At most one row per loan per day.
  reminders: defineTable({
    loanId: v.id("loans"),
    date: v.string(),
    status: v.union(v.literal("sent"), v.literal("failed")),
    recordedAt: v.number(),
    lastError: v.optional(v.string()),
  })
    .index("by_loan_and_date", ["loanId", "date"])
    .index("by_status", ["status", "recordedAt"]),

  // Reported by the n8n error workflow.
  workflowErrors: defineTable({
    executionId: v.string(),
    workflow: v.string(),
    node: v.string(),
    message: v.string(),
    resolved: v.boolean(),
  })
    .index("by_execution", ["executionId"])
    .index("by_resolved", ["resolved"]),
});
