import { ConvexError, Infer, v } from "convex/values";
import { internal } from "./_generated/api";
import { Doc, Id } from "./_generated/dataModel";
import {
  env,
  internalAction,
  internalMutation,
  mutation,
  MutationCtx,
  query,
} from "./_generated/server";
import { firstName, requireAdmin } from "./lib/auth";
import { scrub, sign, SIGNATURE_HEADER, TIMESTAMP_HEADER } from "./lib/signing";
import { eventType } from "./lib/validators";
import { markReminderSent } from "./reminders";

const SECOND = 1000;
// Wait before attempts 2 to 5. After the fifth, a person has to look at it.
const RETRY_DELAYS = [10, 60, 5 * 60, 30 * 60].map((s) => s * SECOND);
const SEND_TIMEOUT = 20 * SECOND;
const SWEEP_GRACE = 60 * SECOND;

/** Record an event with the change that caused it, then send it after commit. */
export async function enqueue(
  ctx: MutationCtx,
  type: Infer<typeof eventType>,
  loanId: Id<"loans">,
  recipientId: Id<"users">,
  reminderId?: Id<"reminders">,
) {
  const eventId = await ctx.db.insert("outbox", {
    type,
    loanId,
    recipientId,
    reminderId,
    state: "pending",
    attempts: 0,
    dueAt: Date.now(),
  });
  await ctx.scheduler.runAfter(0, internal.outbox.deliver, { eventId });
}

/** Take the event if it's waiting, and build a payload with only what's needed. */
export const claim = internalMutation({
  args: { eventId: v.id("outbox") },
  handler: async (ctx, { eventId }) => {
    const event = await ctx.db.get("outbox", eventId);
    // Someone else has it, or it's done. A second delivery does nothing.
    if (!event || event.state !== "pending") return null;
    await ctx.db.patch("outbox", eventId, {
      state: "sending",
      attempts: event.attempts + 1,
      dueAt: Date.now() + SEND_TIMEOUT,
    });
    const loan = await ctx.db.get("loans", event.loanId);
    const recipient = await ctx.db.get("users", event.recipientId);
    if (!loan || !recipient) return null;
    const tool = await ctx.db.get("tools", loan.toolId);
    const other = await ctx.db.get(
      "users",
      recipient._id === loan.ownerId ? loan.borrowerId : loan.ownerId,
    );
    return {
      eventId,
      type: event.type,
      recipient: { name: firstName(recipient), email: recipient.email },
      otherName: firstName(other),
      toolName: tool?.name ?? "a tool",
      startDate: loan.startDate,
      endDate: loan.endDate,
    };
  },
});

export const deliver = internalAction({
  args: { eventId: v.id("outbox") },
  handler: async (ctx, { eventId }) => {
    const payload = await ctx.runMutation(internal.outbox.claim, { eventId });
    if (!payload) return;

    const body = JSON.stringify(payload);
    const timestamp = String(Math.floor(Date.now() / 1000));
    let error: string | undefined;
    try {
      const response = await fetch(env.N8N_WEBHOOK_URL, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          [TIMESTAMP_HEADER]: timestamp,
          [SIGNATURE_HEADER]: await sign(
            env.CONVEX_TO_N8N_SECRET,
            timestamp,
            body,
          ),
        },
        body,
        signal: AbortSignal.timeout(SEND_TIMEOUT),
      });
      if (!response.ok) error = `n8n answered with status ${response.status}`;
    } catch (cause) {
      error = `Could not reach n8n: ${cause instanceof Error ? cause.message : "unknown error"}`;
    }
    await ctx.runMutation(internal.outbox.settle, { eventId, error });
  },
});

async function recordFailure(
  ctx: MutationCtx,
  event: Doc<"outbox">,
  error: string,
) {
  const delay = RETRY_DELAYS[event.attempts - 1];
  if (delay === undefined) {
    await ctx.db.patch("outbox", event._id, {
      state: "failed",
      lastError: scrub(error),
    });
    return;
  }
  await ctx.db.patch("outbox", event._id, {
    state: "pending",
    lastError: scrub(error),
    dueAt: Date.now() + delay,
  });
  await ctx.scheduler.runAfter(delay, internal.outbox.deliver, {
    eventId: event._id,
  });
}

export const settle = internalMutation({
  args: { eventId: v.id("outbox"), error: v.optional(v.string()) },
  handler: async (ctx, { eventId, error }) => {
    const event = await ctx.db.get("outbox", eventId);
    if (!event || event.state !== "sending") return;
    if (error !== undefined) return await recordFailure(ctx, event, error);
    await ctx.db.patch("outbox", eventId, {
      state: "delivered",
      deliveredAt: Date.now(),
      lastError: undefined,
    });
    const reminder =
      event.reminderId && (await ctx.db.get("reminders", event.reminderId));
    if (reminder) await markReminderSent(ctx, reminder.loanId, reminder.date);
  },
});

/**
 * Runs from cron. Convex never re-runs an action that crashed, so an event
 * could otherwise stay "sending" forever.
 */
export const sweep = internalMutation({
  args: {},
  handler: async (ctx) => {
    for (const state of ["sending", "pending"] as const) {
      const stuck = await ctx.db
        .query("outbox")
        .withIndex("by_state", (q) =>
          q.eq("state", state).lt("dueAt", Date.now() - SWEEP_GRACE),
        )
        .take(50);
      for (const event of stuck) {
        if (state === "sending") {
          await recordFailure(ctx, event, "Sending was interrupted");
        } else {
          await ctx.db.patch("outbox", event._id, { dueAt: Date.now() });
          await ctx.scheduler.runAfter(0, internal.outbox.deliver, {
            eventId: event._id,
          });
        }
      }
    }
  },
});

/** Everything that needs a person: messages, reminders and n8n run errors. */
export const problems = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const label = async (loanId: Id<"loans">) => {
      const loan = await ctx.db.get("loans", loanId);
      const tool = loan && (await ctx.db.get("tools", loan.toolId));
      return tool?.name ?? "Removed tool";
    };
    const [events, reminders, errors] = await Promise.all([
      ctx.db
        .query("outbox")
        .withIndex("by_state", (q) => q.eq("state", "failed"))
        .order("desc")
        .take(50),
      ctx.db
        .query("reminders")
        .withIndex("by_status", (q) => q.eq("status", "failed"))
        .order("desc")
        .take(50),
      ctx.db
        .query("workflowErrors")
        .withIndex("by_resolved", (q) => q.eq("resolved", false))
        .order("desc")
        .take(50),
    ]);
    return {
      events: await Promise.all(
        events
          // A failed reminder retry is listed once, as the reminder.
          .filter((event) => !event.reminderId)
          .map(async (event) => ({
            _id: event._id,
            type: event.type,
            toolName: await label(event.loanId),
            error: event.lastError ?? "Unknown error",
            attempts: event.attempts,
            at: event._creationTime,
          })),
      ),
      reminders: await Promise.all(
        reminders.map(async (reminder) => ({
          _id: reminder._id,
          toolName: await label(reminder.loanId),
          date: reminder.date,
          error: reminder.lastError ?? "Unknown error",
        })),
      ),
      workflowErrors: errors.map((error) => ({
        _id: error._id,
        workflow: error.workflow,
        node: error.node,
        message: error.message,
        at: error._creationTime,
      })),
    };
  },
});

export const retryEvent = mutation({
  args: { eventId: v.id("outbox") },
  handler: async (ctx, { eventId }) => {
    await requireAdmin(ctx);
    const event = await ctx.db.get("outbox", eventId);
    if (event?.state !== "failed") {
      throw new ConvexError("This message is no longer waiting for a retry.");
    }
    await ctx.db.patch("outbox", eventId, {
      state: "pending",
      attempts: 0,
      dueAt: Date.now(),
    });
    await ctx.scheduler.runAfter(0, internal.outbox.deliver, { eventId });
  },
});

export const retryReminder = mutation({
  args: { reminderId: v.id("reminders") },
  handler: async (ctx, { reminderId }) => {
    await requireAdmin(ctx);
    const reminder = await ctx.db.get("reminders", reminderId);
    if (reminder?.status !== "failed") {
      throw new ConvexError("This reminder is no longer waiting for a retry.");
    }
    const loan = await ctx.db.get("loans", reminder.loanId);
    if (loan?.status !== "approved") {
      throw new ConvexError(
        "The tool is already back, so no reminder is needed.",
      );
    }
    const events = await ctx.db
      .query("outbox")
      .withIndex("by_loan", (q) => q.eq("loanId", loan._id))
      .take(100);
    const running = events.some(
      (event) =>
        event.reminderId === reminderId &&
        (event.state === "pending" || event.state === "sending"),
    );
    if (running) throw new ConvexError("A retry is already on its way.");
    await enqueue(ctx, "loan.overdue", loan._id, loan.borrowerId, reminderId);
  },
});

export const dismissError = mutation({
  args: { errorId: v.id("workflowErrors") },
  handler: async (ctx, { errorId }) => {
    await requireAdmin(ctx);
    await ctx.db.patch("workflowErrors", errorId, { resolved: true });
  },
});
