import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api } from "../convex/_generated/api";
import { setup, World } from "./helpers";

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2027-03-10T12:00:00Z"));
});
afterEach(() => vi.useRealTimers());

const ask = (
  who: World["borrower"],
  toolId: World["toolId"],
  startDate: string,
  endDate: string,
) => who.mutation(api.loans.request, { toolId, startDate, endDate });

test("approving one request declines only the overlapping ones", async () => {
  const { t, owner, borrower, other, toolId } = await setup();
  const chosen = await ask(borrower, toolId, "2027-03-12", "2027-03-14");
  const touching = await ask(other, toolId, "2027-03-14", "2027-03-16");
  const later = await ask(other, toolId, "2027-03-17", "2027-03-18");
  await owner.mutation(api.loans.approve, { loanId: chosen });
  const status = (id: typeof chosen) =>
    t.run(async (ctx) => (await ctx.db.get("loans", id))?.status);
  expect(await status(chosen)).toBe("approved");
  expect(await status(touching)).toBe("declined");
  expect(await status(later)).toBe("requested");
});

test("a booked tool can't be requested for the same dates", async () => {
  const { owner, borrower, other, toolId } = await setup();
  const loanId = await ask(borrower, toolId, "2027-03-12", "2027-03-14");
  await owner.mutation(api.loans.approve, { loanId });
  await expect(ask(other, toolId, "2027-03-13", "2027-03-20")).rejects.toThrow(
    "already booked",
  );
});

test("an overdue tool stays unavailable until it's back", async () => {
  const { owner, borrower, other, toolId } = await setup();
  const loanId = await ask(borrower, toolId, "2027-03-10", "2027-03-11");
  await owner.mutation(api.loans.approve, { loanId });
  vi.setSystemTime(new Date("2027-03-15T12:00:00Z"));
  const [tool] = await other.query(api.tools.browse, { today: "2027-03-15" });
  expect(tool.availability).toBe("overdue");
  await expect(ask(other, toolId, "2027-03-15", "2027-03-16")).rejects.toThrow(
    "already booked",
  );
  await owner.mutation(api.loans.markReturned, { loanId });
  await ask(other, toolId, "2027-03-15", "2027-03-16");
});

test("rejects bad dates, your own tool and repeat requests", async () => {
  const { owner, borrower, toolId } = await setup();
  await expect(
    ask(borrower, toolId, "2027-02-30", "2027-03-01"),
  ).rejects.toThrow("valid date");
  await expect(
    ask(borrower, toolId, "2027-03-01", "2027-03-12"),
  ).rejects.toThrow("past");
  await expect(
    ask(borrower, toolId, "2027-03-14", "2027-03-12"),
  ).rejects.toThrow("before");
  await expect(
    ask(borrower, toolId, "2027-03-12", "2027-08-12"),
  ).rejects.toThrow("60 days");
  await expect(ask(owner, toolId, "2027-03-12", "2027-03-14")).rejects.toThrow(
    "already yours",
  );
  await ask(borrower, toolId, "2027-03-12", "2027-03-14");
  await expect(
    ask(borrower, toolId, "2027-03-13", "2027-03-15"),
  ).rejects.toThrow("already asked");
});

test("a request can only be answered once", async () => {
  const { owner, borrower, toolId } = await setup();
  const loanId = await ask(borrower, toolId, "2027-03-12", "2027-03-14");
  await owner.mutation(api.loans.decline, { loanId });
  await expect(owner.mutation(api.loans.approve, { loanId })).rejects.toThrow(
    "already answered",
  );
});
