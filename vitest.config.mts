import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "edge-runtime",
    include: ["tests/**/*.test.ts"],
    env: {
      CLERK_JWT_ISSUER_DOMAIN: "https://test.clerk.accounts.dev",
      N8N_WEBHOOK_URL: "http://n8n.test/webhook",
      CONVEX_TO_N8N_SECRET: "test-secret-convex-to-n8n",
      N8N_TO_CONVEX_SECRET: "test-secret-n8n-to-convex",
    },
  },
});
