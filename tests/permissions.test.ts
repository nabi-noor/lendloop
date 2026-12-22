import { beforeEach, afterEach, describe, expect, test, vi } from "vitest";
import { api } from "../convex/_generated/api";
import { setup } from "./helpers";

const today = "2027-03-10";
const dates = { startDate: "2027-03-12", endDate: "2027-03-14" };

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2027-03-10T12:00:00Z"));
});
afterEach(() => vi.useRealTimers());

describe("visitors", () => {
  test("see only a tool's name, category and stars", async () => {
    const { t } = await setup();
    expect(await t.query(api.tools.listPublic, {})).toEqual([
      { name: "Cordless drill", category: "power-tools", rating: null },
    ]);
  });

  test("can't use anything else", async () => {
    const { t, toolId } = await setup();
    await expect(t.query(api.tools.browse, { today })).rejects.toThrow(
      "sign in",
    );
    await expect(t.query(api.loans.incoming, {})).rejects.toThrow("sign in");
    await expect(
      t.mutation(api.loans.request, { toolId, ...dates }),
    ).rejects.toThrow("sign in");
  });
});

describe("listings", () => {
  test("only the owner can edit", async () => {
    const { other, admin, toolId } = await setup();
    const edit = {
      toolId,
      name: "Mine now",
      category: "garden" as const,
      condition: "good" as const,
      description: "",
    };
    await expect(other.mutation(api.tools.update, edit)).rejects.toThrow(
      "own tools",
    );
    await expect(admin.mutation(api.tools.update, edit)).rejects.toThrow(
      "own tools",
    );
  });

  test("a stranger can't remove, an admin can", async () => {
    const { t, other, admin, toolId } = await setup();
    await expect(other.mutation(api.tools.remove, { toolId })).rejects.toThrow(
      "own tools",
    );
    await admin.mutation(api.tools.remove, { toolId });
    expect(await t.query(api.tools.listPublic, {})).toEqual([]);
  });

  test("on loan: the owner is blocked, an admin isn't, and the loan stays open", async () => {
    const { t, owner, borrower, admin, toolId } = await setup();
    const loanId = await borrower.mutation(api.loans.request, {
      toolId,
      ...dates,
    });
    await owner.mutation(api.loans.approve, { loanId });
    await expect(owner.mutation(api.tools.remove, { toolId })).rejects.toThrow(
      "out on loan",
    );
    await admin.mutation(api.tools.remove, { toolId });
    const loan = await t.run((ctx) => ctx.db.get("loans", loanId));
    expect(loan?.status).toBe("approved");
    await owner.mutation(api.loans.markReturned, { loanId });
  });

  test("removing a tool declines waiting requests", async () => {
    const { t, owner, borrower, toolId } = await setup();
    const loanId = await borrower.mutation(api.loans.request, {
      toolId,
      ...dates,
    });
    await owner.mutation(api.tools.remove, { toolId });
    const loan = await t.run((ctx) => ctx.db.get("loans", loanId));
    expect(loan?.status).toBe("declined");
  });
});

describe("loans", () => {
  test("only the owner can answer or mark returned", async () => {
    const { owner, borrower, other, admin, toolId } = await setup();
    const loanId = await borrower.mutation(api.loans.request, {
      toolId,
      ...dates,
    });
    for (const person of [borrower, other, admin]) {
      await expect(
        person.mutation(api.loans.approve, { loanId }),
      ).rejects.toThrow("not found");
      await expect(
        person.mutation(api.loans.decline, { loanId }),
      ).rejects.toThrow("not found");
    }
    await owner.mutation(api.loans.approve, { loanId });
    await expect(
      borrower.mutation(api.loans.markReturned, { loanId }),
    ).rejects.toThrow("not found");
  });

  test("only the borrower can cancel, and only while waiting", async () => {
    const { owner, borrower, other, toolId } = await setup();
    const loanId = await borrower.mutation(api.loans.request, {
      toolId,
      ...dates,
    });
    await expect(other.mutation(api.loans.cancel, { loanId })).rejects.toThrow(
      "not found",
    );
    await owner.mutation(api.loans.approve, { loanId });
    await expect(
      borrower.mutation(api.loans.cancel, { loanId }),
    ).rejects.toThrow("waiting");
  });

  test("emails are shared only after approval, and only with the two sides", async () => {
    const { owner, borrower, other, toolId } = await setup();
    const loanId = await borrower.mutation(api.loans.request, {
      toolId,
      ...dates,
    });
    expect(
      (await owner.query(api.loans.incoming, {}))[0].otherEmail,
    ).toBeNull();
    await owner.mutation(api.loans.approve, { loanId });
    expect((await owner.query(api.loans.incoming, {}))[0].otherEmail).toBe(
      "ben@example.com",
    );
    expect(await other.query(api.loans.incoming, {})).toEqual([]);
    expect(await other.query(api.loans.myRequests, {})).toEqual([]);
    expect(
      JSON.stringify(await other.query(api.tools.browse, { today })),
    ).not.toContain("@");
  });
});

describe("admin", () => {
  test("regular users can't reach admin functions", async () => {
    const { owner } = await setup();
    const paginationOpts = { numItems: 10, cursor: null };
    await expect(
      owner.query(api.loans.listAll, { paginationOpts }),
    ).rejects.toThrow("Only admins");
    await expect(owner.query(api.users.list, {})).rejects.toThrow(
      "Only admins",
    );
    await expect(owner.query(api.outbox.problems, {})).rejects.toThrow(
      "Only admins",
    );
    await expect(
      owner.mutation(api.users.setTrustedLender, {
        userId: owner.id,
        trusted: true,
      }),
    ).rejects.toThrow("Only admins");
  });

  test("marks a trusted lender", async () => {
    const { owner, admin, borrower } = await setup();
    await admin.mutation(api.users.setTrustedLender, {
      userId: owner.id,
      trusted: true,
    });
    const [tool] = await borrower.query(api.tools.browse, { today });
    expect(tool.trustedLender).toBe(true);
  });

  test("signing in again never changes a role", async () => {
    const { owner, admin } = await setup();
    await admin.mutation(api.users.ensure, {});
    await owner.mutation(api.users.ensure, {});
    expect((await admin.query(api.users.me, {}))?.role).toBe("admin");
    expect((await owner.query(api.users.me, {}))?.role).toBe("user");
  });
});
