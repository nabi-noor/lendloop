import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
import { setup, World } from "./helpers";

const today = "2027-03-10";

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2027-03-10T12:00:00Z"));
});
afterEach(() => vi.useRealTimers());

async function upload(
  { t }: World,
  who: World["borrower"],
  type = "image/jpeg",
) {
  const storageId = await t.run((ctx) =>
    ctx.storage.store(new Blob(["photo"], { type })),
  );
  // The test store doesn't record a type by itself.
  await t.run((ctx) =>
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (ctx.db as any).patch(storageId, { contentType: type }),
  );
  return await who.mutation(api.photos.save, { storageId });
}

async function lend(world: World, { returned = true } = {}) {
  const { owner, borrower, toolId } = world;
  const loanId = await borrower.mutation(api.loans.request, {
    toolId,
    startDate: today,
    endDate: "2027-03-11",
  });
  await owner.mutation(api.loans.approve, { loanId });
  if (returned) await owner.mutation(api.loans.markReturned, { loanId });
  return loanId;
}

const page = { paginationOpts: { numItems: 10, cursor: null } };

describe("photos", () => {
  test("only the uploader can use one, and only once", async () => {
    const world = await setup();
    const { owner, other, toolId } = world;
    const details = {
      name: "Saw",
      category: "hand-tools" as const,
      condition: "good" as const,
      description: "",
    };
    const photo = (await upload(world, owner))!;
    await expect(
      other.mutation(api.tools.create, { ...details, photos: [photo] }),
    ).rejects.toThrow("Photo not found");
    await owner.mutation(api.tools.create, { ...details, photos: [photo] });
    await expect(
      owner.mutation(api.tools.update, { toolId, ...details, photos: [photo] }),
    ).rejects.toThrow("Photo not found");
  });

  test("anything but a JPEG is deleted", async () => {
    const world = await setup();
    expect(await upload(world, world.owner, "text/html")).toBeNull();
    const files = await world.t.run((ctx) =>
      ctx.db.system.query("_storage").take(5),
    );
    expect(files).toEqual([]);
  });

  test("visitors can't upload", async () => {
    const { t } = await setup();
    await expect(t.mutation(api.photos.uploadUrl, {})).rejects.toThrow(
      "sign in",
    );
  });

  test("unused ones are deleted after a day, used ones stay", async () => {
    const world = await setup();
    const { t, owner, toolId } = world;
    const used = (await upload(world, owner))!;
    await upload(world, owner);
    await owner.mutation(api.tools.update, {
      toolId,
      name: "Drill",
      category: "power-tools",
      condition: "good",
      description: "",
      photos: [used],
    });
    vi.setSystemTime(new Date("2027-03-12T12:00:00Z"));
    await t.mutation(internal.photos.cleanUp, {});
    const left = await t.run((ctx) => ctx.db.query("photos").take(5));
    expect(left.map((photo) => photo._id)).toEqual([used]);
  });
});

describe("return reports", () => {
  test("only the owner files one, once, after the return", async () => {
    const world = await setup();
    const { owner, borrower, admin } = world;
    const loanId = await lend(world, { returned: false });
    const report = {
      loanId,
      condition: "as-lent" as const,
      notes: "",
      photos: [],
    };
    await expect(owner.mutation(api.reports.submit, report)).rejects.toThrow(
      "returned first",
    );
    await owner.mutation(api.loans.markReturned, { loanId });
    for (const who of [borrower, admin]) {
      await expect(who.mutation(api.reports.submit, report)).rejects.toThrow(
        "Loan not found",
      );
    }
    await owner.mutation(api.reports.submit, report);
    await expect(owner.mutation(api.reports.submit, report)).rejects.toThrow(
      "already reported",
    );
  });

  test("damage needs notes, reaches the admin with the original condition, and can be settled", async () => {
    const world = await setup();
    const { owner, borrower, other, admin, toolId } = world;
    const loanId = await lend(world);
    // Editing the listing afterwards must not change the comparison.
    await owner.mutation(api.tools.update, {
      toolId,
      name: "Cordless drill",
      category: "power-tools",
      condition: "like-new",
      description: "",
    });
    const damage = { loanId, condition: "damaged" as const, photos: [] };
    await expect(
      owner.mutation(api.reports.submit, { ...damage, notes: " " }),
    ).rejects.toThrow("Describe");
    const photo = (await upload(world, owner))!;
    await owner.mutation(api.reports.submit, {
      ...damage,
      photos: [photo],
      notes: "Cracked grip",
    });
    for (const who of [owner, borrower, other]) {
      await expect(
        who.query(api.reports.listAll, { ...page, open: true }),
      ).rejects.toThrow("Only admins");
    }
    const { page: open } = await admin.query(api.reports.listAll, {
      ...page,
      open: true,
    });
    expect(open).toMatchObject([
      {
        condition: "damaged",
        notes: "Cracked grip",
        before: { condition: "good" },
        borrower: { name: "Ben Tester" },
      },
    ]);
    expect(open[0].photos).toHaveLength(1);
    // The borrower can read what was said about them.
    const [mine] = await borrower.query(api.loans.myRequests, {});
    expect(mine.report?.notes).toBe("Cracked grip");

    const reportId = open[0]._id;
    await expect(
      owner.mutation(api.reports.settle, { reportId }),
    ).rejects.toThrow("Only admins");
    await admin.mutation(api.reports.settle, { reportId });
    expect(await admin.query(api.reports.openCount, {})).toBe(0);
  });
});

describe("ratings", () => {
  test("each side rates once, and only after the return", async () => {
    const world = await setup();
    const { owner, borrower, other, toolId } = world;
    const loanId = await lend(world, { returned: false });
    const rate = (who: World["owner"], stars: number) =>
      who.mutation(api.reviews.submit, { loanId, stars, comment: "ok" });
    await expect(rate(borrower, 5)).rejects.toThrow("once the tool is back");
    await owner.mutation(api.loans.markReturned, { loanId });
    await expect(rate(other, 1)).rejects.toThrow("Loan not found");
    for (const stars of [0, 6, 4.5]) {
      await expect(rate(borrower, stars)).rejects.toThrow("1 to 5");
    }
    await rate(borrower, 4);
    await rate(owner, 2);
    await expect(rate(borrower, 5)).rejects.toThrow("already rated");
    const tool = await other.query(api.tools.get, { toolId, today });
    expect(tool).toMatchObject({
      rating: { average: 4, count: 1 },
      ownerRating: { average: 4, count: 1 },
    });
    expect((await borrower.query(api.users.me, {}))?.borrowerRating).toEqual({
      average: 2,
      count: 1,
    });
  });

  test("a borrower's reviews are shown only to someone they asked", async () => {
    const world = await setup();
    const { owner, borrower, other } = world;
    const loanId = await lend(world);
    await owner.mutation(api.reviews.submit, {
      loanId,
      stars: 5,
      comment: "Careful",
    });
    expect(await owner.query(api.reviews.forBorrower, { loanId })).toHaveLength(
      1,
    );
    for (const who of [other, borrower]) {
      await expect(
        who.query(api.reviews.forBorrower, { loanId }),
      ).rejects.toThrow("Loan not found");
    }
  });

  test("an admin can remove one, and it stops counting", async () => {
    const world = await setup();
    const { owner, borrower, admin, toolId } = world;
    const loanId = await lend(world);
    const review = { loanId, stars: 1, comment: "Rude words" };
    await borrower.mutation(api.reviews.submit, review);
    const [{ _id: reviewId }] = await admin.query(api.reviews.forTool, {
      toolId,
    });
    await expect(
      owner.mutation(api.reviews.remove, { reviewId }),
    ).rejects.toThrow("Only admins");
    await admin.mutation(api.reviews.remove, { reviewId });
    expect(await owner.query(api.reviews.forTool, { toolId })).toEqual([]);
    expect(
      (await owner.query(api.tools.get, { toolId, today }))?.rating,
    ).toBeNull();
    await expect(borrower.mutation(api.reviews.submit, review)).rejects.toThrow(
      "already rated",
    );
  });
});
