import { defineApp } from "convex/server";
import { v } from "convex/values";

// Declaring these makes a deploy fail early if one is missing.
export default defineApp({
  env: {
    CLERK_JWT_ISSUER_DOMAIN: v.string(),
    N8N_WEBHOOK_URL: v.string(),
    // One secret per direction, so a leak on one side can't forge the other.
    CONVEX_TO_N8N_SECRET: v.string(),
    N8N_TO_CONVEX_SECRET: v.string(),
  },
});
