import { v } from "convex/values";
import { Id } from "./_generated/dataModel";
import { internalMutation, MutationCtx } from "./_generated/server";
import { addDays, today } from "./lib/dates";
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
    return "Demo data added.";
  },
});
