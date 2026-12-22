import { v } from "convex/values";
import { Doc, Id } from "./_generated/dataModel";
import { internalMutation, MutationCtx } from "./_generated/server";
import { addDays, today } from "./lib/dates";
import { addRating } from "./lib/ratings";
import { enqueue } from "./outbox";

const NEIGHBORS = [
  { key: "maya", name: "Maya Lind", trustedLender: true },
  { key: "omar", name: "Omar Reyes", trustedLender: false },
  { key: "ines", name: "Ines Novak", trustedLender: false },
];

const TOOLS = [
  [
    "maya",
    "Cordless drill",
    "power-tools",
    "good",
    "18V, two batteries and a set of bits.",
  ],
  [
    "maya",
    "Pressure washer",
    "cleaning",
    "like-new",
    "Great for patios. Needs an outdoor tap.",
  ],
  [
    "maya",
    "Hedge trimmer",
    "garden",
    "good",
    "Electric, 50 cm blade. Gloves included.",
  ],
  [
    "omar",
    "Four-person tent",
    "camping",
    "good",
    "Goes up in ten minutes. All pegs present.",
  ],
  [
    "omar",
    "Stand mixer",
    "kitchen",
    "like-new",
    "Comes with a dough hook and a whisk.",
  ],
  ["omar", "Tile cutter", "hand-tools", "well-used", "Cuts tiles up to 60 cm."],
  [
    "ines",
    "Extension ladder",
    "other",
    "good",
    "Reaches 5 m. Two people to carry it.",
  ],
  [
    "ines",
    "Camping stove",
    "camping",
    "well-used",
    "Two burners. Gas not included.",
  ],
] as const;

async function addUser(
  ctx: MutationCtx,
  { key, name, trustedLender }: (typeof NEIGHBORS)[number],
  inbox: string,
) {
  return await ctx.db.insert("users", {
    // No sign-in can ever produce this identifier.
    tokenIdentifier: `demo|${key}`,
    name,
    // you+maya@gmail.com arrives at you@gmail.com, so no stranger gets mail.
    email: inbox.replace("@", `+${key}@`),
    role: "user",
    trustedLender,
  });
}

// Tool, borrower, days ago, then stars and words from each side.
const HISTORY = [
  [
    "Cordless drill",
    "omar",
    40,
    5,
    "Charged and ready, with the right bits.",
    5,
    "Back a day early, bits all in the case.",
  ],
  [
    "Cordless drill",
    "ines",
    25,
    4,
    "Works well. One battery runs down quickly.",
    5,
    "Clear about timing. Would lend again.",
  ],
  [
    "Pressure washer",
    "ines",
    33,
    5,
    "The patio looks new. Easy to set up.",
    4,
    "Fine, just a little late.",
  ],
  [
    "Hedge trimmer",
    "omar",
    60,
    5,
    "Sharp blade, and gloves were a nice touch.",
    5,
    "Cleaned the blade before returning it.",
  ],
  [
    "Four-person tent",
    "ines",
    50,
    5,
    "Really does go up in ten minutes.",
    5,
    "Dried it before packing. Thank you!",
  ],
  [
    "Four-person tent",
    "maya",
    70,
    4,
    "Roomy and dry. The bag is a tight fit.",
    5,
    "Everything in place.",
  ],
  [
    "Tile cutter",
    "maya",
    18,
    4,
    "Old but accurate. Bring your own pencil.",
    3,
    "Came back with a chipped wheel, but Maya told me right away.",
  ],
  [
    "Extension ladder",
    "omar",
    22,
    5,
    "Solid. Ines helped me carry it over.",
    5,
    "Careful with it. No complaints.",
  ],
] as const;

const FLAWS: Record<string, string> = {
  "Cordless drill": "Scuffs on the grip. One battery is older than the other.",
  "Tile cutter": "Paint worn off the rail. Cuts straight.",
  "Camping stove": "Left burner needs a match to light.",
  "Extension ladder": "Paint splashes on the lower rungs.",
};

async function addHistory(ctx: MutationCtx) {
  if (await ctx.db.query("reviews").first()) return "Reviews already exist.";
  const people: Record<string, Doc<"users">> = {};
  const tools: Record<string, Doc<"tools">> = {};
  for (const { key } of NEIGHBORS) {
    const person = await ctx.db
      .query("users")
      .withIndex("by_token", (q) => q.eq("tokenIdentifier", `demo|${key}`))
      .unique();
    if (!person) throw new Error("Run demo:seed first.");
    people[key] = person;
    const owned = await ctx.db
      .query("tools")
      .withIndex("by_owner", (q) => q.eq("ownerId", person._id))
      .take(20);
    for (const tool of owned) tools[tool.name] = tool;
  }
  for (const [name, notes] of Object.entries(FLAWS)) {
    if (tools[name]) {
      await ctx.db.patch("tools", tools[name]._id, { conditionNotes: notes });
    }
  }
  for (const [name, key, ago, stars, comment, back, words] of [...HISTORY].sort(
    (a, b) => b[2] - a[2],
  )) {
    const tool = tools[name];
    if (!tool) continue;
    const borrowerId = people[key]._id;
    const loanId = await ctx.db.insert("loans", {
      toolId: tool._id,
      ownerId: tool.ownerId,
      borrowerId,
      startDate: addDays(today(), -ago),
      endDate: addDays(today(), 2 - ago),
      status: "returned",
      handover: { condition: tool.condition, notes: FLAWS[name] ?? "" },
    });
    const shared = { loanId, toolId: tool._id, hidden: false };
    await ctx.db.insert("reviews", {
      ...shared,
      about: "tool",
      authorId: borrowerId,
      personId: tool.ownerId,
      stars,
      comment,
    });
    await ctx.db.insert("reviews", {
      ...shared,
      about: "borrower",
      authorId: tool.ownerId,
      personId: borrowerId,
      stars: back,
      comment: words,
    });
    const [owner, borrower, current] = await Promise.all([
      ctx.db.get("users", tool.ownerId),
      ctx.db.get("users", borrowerId),
      ctx.db.get("tools", tool._id),
    ]);
    await ctx.db.patch("users", tool.ownerId, {
      asLender: addRating(owner?.asLender, stars),
    });
    await ctx.db.patch("users", borrowerId, {
      asBorrower: addRating(borrower?.asBorrower, back),
    });
    await ctx.db.patch("tools", tool._id, {
      rating: addRating(current?.rating, stars),
    });
    const damaged = name === "Tile cutter";
    await ctx.db.insert("reports", {
      loanId,
      condition: damaged ? "damaged" : "as-lent",
      notes: damaged
        ? "The cutting wheel has a chip and leaves a rough edge. It was fine when it went out. A new wheel costs about $12."
        : "",
      photos: [],
      needsReview: damaged,
    });
  }
  return "Reviews and return reports added.";
}

/** For demo data that was added before reviews existed. */
export const history = internalMutation({
  args: {},
  handler: async (ctx) => await addHistory(ctx),
});

/**
 * npx convex run demo:seed '{"email":"you@example.com"}'
 *
 * Adds three neighbors with tools and loans. With an email, that signed-in
 * person becomes the borrower of the overdue loan, and mail to the neighbors
 * arrives in their inbox too.
 */
export const seed = internalMutation({
  args: { email: v.optional(v.string()) },
  handler: async (ctx, { email }) => {
    const seeded = await ctx.db
      .query("users")
      .withIndex("by_token", (q) => q.eq("tokenIdentifier", "demo|maya"))
      .unique();
    if (seeded) return "Demo data is already there.";

    const people: Record<string, Id<"users">> = {};
    for (const neighbor of NEIGHBORS) {
      people[neighbor.key] = await addUser(
        ctx,
        neighbor,
        email?.toLowerCase() ?? "demo@example.com",
      );
    }
    let you = people.ines;
    if (email) {
      const user = await ctx.db
        .query("users")
        .withIndex("by_email", (q) => q.eq("email", email.toLowerCase()))
        .unique();
      if (!user)
        throw new Error("No such user. Sign in to the app once first.");
      you = user._id;
    }

    const tools: Record<string, Id<"tools">> = {};
    for (const [owner, name, category, condition, description] of TOOLS) {
      tools[name] = await ctx.db.insert("tools", {
        ownerId: people[owner],
        name,
        category,
        condition,
        description,
        hidden: false,
      });
    }

    const now = today();
    const loan = (
      tool: string,
      owner: string,
      borrowerId: Id<"users">,
      status: "approved" | "requested" | "returned",
      from: number,
      to: number,
    ) => {
      const endDate = addDays(now, to);
      return ctx.db.insert("loans", {
        toolId: tools[tool],
        ownerId: people[owner],
        borrowerId,
        startDate: addDays(now, from),
        endDate,
        status,
        nextReminderDate:
          status === "approved" ? addDays(endDate, 1) : undefined,
      });
    };
    await loan("Hedge trimmer", "maya", you, "approved", -9, -2);
    await loan("Four-person tent", "omar", people.maya, "approved", -1, 4);
    await loan("Stand mixer", "omar", you, "returned", -20, -15);
    const waiting = await loan(
      "Cordless drill",
      "maya",
      people.omar,
      "requested",
      2,
      4,
    );
    await enqueue(ctx, "loan.requested", waiting, people.maya);
    await addHistory(ctx);
    return "Demo data added.";
  },
});
