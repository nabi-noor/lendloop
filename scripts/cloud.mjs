// Prepares hosting on Convex Cloud and n8n Cloud: npm run cloud
// Reads .env.production.local, which Git ignores. Safe to run again.
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";

const FILE = ".env.production.local";
if (!existsSync(FILE)) {
  console.error(`Create ${FILE} first. The README lists what goes in it.`);
  process.exit(1);
}
process.loadEnvFile(FILE);

const needed = ["APP_URL", "CONVEX_SITE_URL", "GMAIL_USER"];
const missing = needed.filter((name) => !process.env[name]);
if (missing.length > 0) {
  console.error(`Missing in ${FILE}: ${missing.join(", ")}`);
  process.exit(1);
}

// Hosted secrets are separate from the local ones.
for (const name of ["CONVEX_TO_N8N_SECRET", "N8N_TO_CONVEX_SECRET"]) {
  if (process.env[name]) continue;
  process.env[name] = randomBytes(32).toString("hex");
  appendFileSync(FILE, `\n${name}=${process.env[name]}\n`);
}

// n8n Cloud has no environment variables of ours, so write the values in.
// None of these three is a secret.
const settings = {
  APP_URL: process.env.APP_URL.replace(/\/$/, ""),
  CONVEX_SITE_URL: process.env.CONVEX_SITE_URL.replace(/\/$/, ""),
  EMAIL_FROM: `LendLoop <${process.env.GMAIL_USER}>`,
};
const fill = (value) => {
  if (Array.isArray(value)) return value.map(fill);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, fill(item)]),
    );
  }
  if (typeof value !== "string") return value;
  return value.replace(/\$env\.([A-Z_]+)/g, (_, name) => {
    if (!settings[name]) throw new Error(`No value for ${name}`);
    return JSON.stringify(settings[name]);
  });
};
mkdirSync("n8n/cloud", { recursive: true });
for (const file of readdirSync("n8n/workflows")) {
  const workflow = fill(JSON.parse(readFileSync(`n8n/workflows/${file}`)));
  // Otherwise 9:00 would follow the cloud account's time zone.
  workflow.settings.timezone = process.env.TIMEZONE || "UTC";
  writeFileSync(`n8n/cloud/${file}`, JSON.stringify(workflow, null, 2) + "\n");
}
console.log("Wrote the n8n Cloud workflows to n8n/cloud");

if (!process.env.CONVEX_DEPLOY_KEY) {
  console.log("No CONVEX_DEPLOY_KEY yet, so Convex settings were skipped.");
  process.exit();
}
for (const name of [
  "CLERK_JWT_ISSUER_DOMAIN",
  "N8N_WEBHOOK_URL",
  "CONVEX_TO_N8N_SECRET",
  "N8N_TO_CONVEX_SECRET",
]) {
  if (!process.env[name]) {
    console.error(`Missing in ${FILE}: ${name}`);
    process.exit(1);
  }
  // The value goes through stdin, so it never shows in the process list.
  execFileSync("npx", ["convex", "env", "set", name], {
    input: process.env[name],
    stdio: ["pipe", "ignore", "inherit"],
  });
}
console.log("Saved the settings in Convex Cloud");
