import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
import { sign, verify } from "../convex/lib/signing";
import { setup, World } from "./helpers";

const TO_N8N = "test-secret-convex-to-n8n";
const TO_CONVEX = "test-secret-n8n-to-convex";

let n8n: ReturnType<typeof vi.fn<typeof fetch>>;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2027-03-10T12:00:00Z"));
  n8n = vi.fn<typeof fetch>(async () => new Response("{}"));
  vi.stubGlobal("fetch", n8n);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const request = ({ borrower, toolId }: World) =>
  borrower.mutation(api.loans.request, {
    toolId,
    startDate: "2027-03-10",
    endDate: "2027-03-11",
  });

async function post(
  t: World["t"],
  path: string,
  data: unknown,
  { secret = TO_CONVEX, age = 0 } = {},
) {
  const body = JSON.stringify(data);
  const timestamp = String(Math.floor(Date.now() / 1000) - age);
  return await t.fetch(path, {
    method: "POST",
    headers: {
      "x-lendloop-timestamp": timestamp,
      "x-lendloop-signature": await sign(secret, timestamp, body),
    },
    body,
  });
}

describe("events sent to n8n", () => {
  test("are signed and carry only what the message needs", async () => {
    const world = await setup();
    await request(world);
    await world.t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(n8n).toHaveBeenCalledTimes(1);
    const init = n8n.mock.calls[0][1]!;
    const body = init.body as string;
    const headers = new Headers(init.headers);
    expect(await verify(TO_N8N, headers, body)).toBe(true);
    expect(await verify(TO_N8N, headers, body + " ")).toBe(false);
    expect(await verify(TO_CONVEX, headers, body)).toBe(false);
    expect(JSON.parse(body)).toEqual({
      eventId: expect.any(String),
      type: "loan.requested",
      recipient: { name: "Olive", email: "olive@example.com" },
      otherName: "Ben",
      toolName: "Cordless drill",
      startDate: "2027-03-10",
      endDate: "2027-03-11",
    });
  });

  test("retry with the same ID, then succeed", async () => {
    n8n.mockResolvedValueOnce(new Response("", { status: 500 }));
    n8n.mockRejectedValueOnce(new Error("connection refused"));
    const world = await setup();
    await request(world);
    await world.t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(n8n).toHaveBeenCalledTimes(3);
    const ids = n8n.mock.calls.map(
      ([, init]) => JSON.parse(init!.body as string).eventId,
    );
    expect(new Set(ids).size).toBe(1);
    const [event] = await world.t.run((ctx) => ctx.db.query("outbox").take(5));
    expect(event.state).toBe("delivered");
  });

  test("become visible to admins after five tries, and can be retried", async () => {
    n8n.mockResolvedValue(new Response("", { status: 500 }));
    const world = await setup();
    await request(world);
    await world.t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(n8n).toHaveBeenCalledTimes(5);
    const { events } = await world.admin.query(api.outbox.problems, {});
    expect(events).toMatchObject([
      {
        toolName: "Cordless drill",
        attempts: 5,
        error: "n8n answered with status 500",
      },
    ]);
    n8n.mockResolvedValue(new Response("{}"));
    await world.admin.mutation(api.outbox.retryEvent, {
      eventId: events[0]._id,
    });
    await world.t.finishAllScheduledFunctions(vi.runAllTimers);
    expect((await world.admin.query(api.outbox.problems, {})).events).toEqual(
      [],
    );
  });

  test("are picked up again if sending was interrupted", async () => {
    const world = await setup();
    await request(world);
    await world.t.run(async (ctx) => {
      const [event] = await ctx.db.query("outbox").take(1);
      await ctx.db.patch("outbox", event._id, {
        state: "sending",
        attempts: 1,
        dueAt: Date.now() - 120_000,
      });
    });
    await world.t.mutation(internal.outbox.sweep, {});
    await world.t.finishAllScheduledFunctions(vi.runAllTimers);
    const [event] = await world.t.run((ctx) => ctx.db.query("outbox").take(1));
    expect(event).toMatchObject({ state: "delivered", attempts: 2 });
  });
});

describe("requests from n8n", () => {
  test("need a valid, recent signature from the right secret", async () => {
    const { t } = await setup();
    expect((await post(t, "/n8n/overdue", {})).status).toBe(200);
    expect((await post(t, "/n8n/overdue", {}, { secret: TO_N8N })).status).toBe(
      401,
    );
    expect((await post(t, "/n8n/overdue", {}, { age: 301 })).status).toBe(401);
    expect((await post(t, "/n8n/overdue", {}, { age: -301 })).status).toBe(401);
    const unsigned = await t.fetch("/n8n/overdue", {
      method: "POST",
      body: "{}",
    });
    expect(unsigned.status).toBe(401);
  });

  test("bad fields are refused", async () => {
    const { t } = await setup();
    expect((await post(t, "/n8n/reminders", { loanId: "x" })).status).toBe(400);
    expect((await post(t, "/n8n/reminders", [])).status).toBe(400);
  });
});

describe("overdue reminders", () => {
  async function overdue() {
    const world = await setup();
    const loanId = await request(world);
    await world.owner.mutation(api.loans.approve, { loanId });
    await world.t.finishAllScheduledFunctions(vi.runAllTimers);
    vi.setSystemTime(new Date("2027-03-12T09:00:00Z"));
    const due = async () =>
      (await (await post(world.t, "/n8n/overdue", {})).json()).loans;
    return { ...world, loanId, due };
  }

  test("aren't due on the last day of the loan", async () => {
    const { due } = await overdue();
    vi.setSystemTime(new Date("2027-03-11T09:00:00Z"));
    expect(await due()).toEqual([]);
  });

  test("go out once a day, even when the write-back repeats", async () => {
    const { t, loanId, due } = await overdue();
    expect(await due()).toEqual([
      {
        loanId,
        date: "2027-03-12",
        recipient: { name: "Ben", email: "ben@example.com" },
        toolName: "Cordless drill",
        endDate: "2027-03-11",
      },
    ]);
    const sent = { loanId, date: "2027-03-12", status: "sent" };
    expect(await (await post(t, "/n8n/reminders", sent)).json()).toEqual({
      result: "recorded",
    });
    expect(await (await post(t, "/n8n/reminders", sent)).json()).toEqual({
      result: "already-recorded",
    });
    await post(t, "/n8n/reminders", { ...sent, status: "failed" });
    const rows = await t.run((ctx) => ctx.db.query("reminders").take(5));
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe("sent");
    expect(await due()).toEqual([]);
    vi.setSystemTime(new Date("2027-03-13T09:00:00Z"));
    expect(await due()).toHaveLength(1);
  });

  test("a failed reminder stays due, hides addresses and can be retried", async () => {
    const { t, admin, loanId, due } = await overdue();
    await post(t, "/n8n/reminders", {
      loanId,
      date: "2027-03-12",
      status: "failed",
      error: "Bounced: ben@example.com",
    });
    expect(await due()).toHaveLength(1);
    const { reminders } = await admin.query(api.outbox.problems, {});
    expect(reminders[0].error).toBe("Bounced: [email]");
    await admin.mutation(api.outbox.retryReminder, {
      reminderId: reminders[0]._id,
    });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect((await admin.query(api.outbox.problems, {})).reminders).toEqual([]);
    expect(await due()).toEqual([]);
  });

  test("stop when the tool is returned", async () => {
    const { owner, loanId, due } = await overdue();
    await owner.mutation(api.loans.markReturned, { loanId });
    expect(await due()).toEqual([]);
  });
});

test("a workflow error is recorded once", async () => {
  const { t, admin } = await setup();
  const failure = {
    executionId: "42",
    workflow: "Overdue",
    node: "Send",
    message: "Boom",
  };
  await post(t, "/n8n/failures", failure);
  await post(t, "/n8n/failures", failure);
  expect(
    (await admin.query(api.outbox.problems, {})).workflowErrors,
  ).toHaveLength(1);
});
