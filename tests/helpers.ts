/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { api } from "../convex/_generated/api";
import schema from "../convex/schema";

const modules = import.meta.glob("../convex/**/*.ts");

export async function setup() {
  const t = convexTest(schema, modules);
  const join = async (name: string) => {
    const as = t.withIdentity({
      subject: name,
      name: `${name} Tester`,
      email: `${name.toLowerCase()}@example.com`,
    });
    const id = await as.mutation(api.users.ensure, {});
    return Object.assign(as, { id });
  };
  const owner = await join("Olive");
  const borrower = await join("Ben");
  const other = await join("Cara");
  const admin = await join("Ada");
  await t.run((ctx) => ctx.db.patch("users", admin.id, { role: "admin" }));
  const toolId = await owner.mutation(api.tools.create, {
    name: "Cordless drill",
    category: "power-tools",
    condition: "good",
    description: "18V with two batteries",
  });
  return { t, owner, borrower, other, admin, toolId };
}

export type World = Awaited<ReturnType<typeof setup>>;

export const loanOf = (t: World["t"], id: string) =>
  t.run((ctx) => ctx.db.get("loans", ctx.db.normalizeId("loans", id)!));
