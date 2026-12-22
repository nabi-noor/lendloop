import { httpRouter } from "convex/server";
import { internal } from "./_generated/api";
import { ActionCtx, env, httpAction } from "./_generated/server";
import { today } from "./lib/dates";
import { verify } from "./lib/signing";

const http = httpRouter();
const MAX_BODY = 10_000;

/** Every n8n endpoint goes through here: check the signature, then parse. */
function signedRoute(
  path: string,
  handler: (ctx: ActionCtx, body: Record<string, unknown>) => Promise<unknown>,
) {
  http.route({
    path,
    method: "POST",
    handler: httpAction(async (ctx, request) => {
      const raw = await request.text();
      if (raw.length > MAX_BODY) return new Response(null, { status: 413 });
      if (!(await verify(env.N8N_TO_CONVEX_SECRET, request.headers, raw))) {
        return new Response(null, { status: 401 });
      }
      let body: unknown;
      try {
        body = JSON.parse(raw);
      } catch {
        body = null;
      }
      if (typeof body !== "object" || body === null) {
        return Response.json(
          { error: "Expected a JSON object" },
          { status: 400 },
        );
      }
      const result = await handler(ctx, body as Record<string, unknown>);
      return result === null
        ? Response.json({ error: "Missing or invalid fields" }, { status: 400 })
        : Response.json(result);
    }),
  });
}

const isText = (value: unknown): value is string =>
  typeof value === "string" && value.length > 0;

signedRoute("/n8n/overdue", async (ctx) => {
  return await ctx.runQuery(internal.reminders.due, { today: today() });
});

signedRoute("/n8n/reminders", async (ctx, body) => {
  const { loanId, date, status, error } = body;
  if (
    !isText(loanId) ||
    !isText(date) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    (status !== "sent" && status !== "failed")
  ) {
    return null;
  }
  const result = await ctx.runMutation(internal.reminders.record, {
    loanId,
    date,
    status,
    error: isText(error) ? error : undefined,
  });
  return { result };
});

signedRoute("/n8n/failures", async (ctx, body) => {
  const { executionId, workflow, node, message } = body;
  if (!isText(executionId) || !isText(workflow)) return null;
  const result = await ctx.runMutation(internal.reminders.recordWorkflowError, {
    executionId,
    workflow,
    node: isText(node) ? node : "Unknown step",
    message: isText(message) ? message : "No details",
  });
  return { result };
});

export default http;
