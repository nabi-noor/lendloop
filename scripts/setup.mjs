// Connects the pieces: npm run setup
// Safe to run again after changing .env.local or a workflow file.
import { execFileSync, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { appendFileSync, existsSync } from "node:fs";

const FILE = ".env.local";
const run = (command, args, input) =>
  execFileSync(command, args, {
    input,
    stdio: [input === undefined ? "ignore" : "pipe", "pipe", "inherit"],
  }).toString();
const compose = (...args) => ["compose", "--env-file", FILE, ...args];

if (!existsSync(FILE)) {
  console.error("Copy .env.example to .env.local and fill it in first.");
  process.exit(1);
}
process.loadEnvFile(FILE);

if (!process.env.CONVEX_DEPLOYMENT) {
  console.log("Creating a Convex deployment");
  // This first push stops with "variable not set". The deployment exists by
  // then, and the variables are added below.
  spawnSync("npx", ["convex", "dev", "--once"], { stdio: "inherit" });
  process.loadEnvFile(FILE);
}

function secret(name) {
  if (!process.env[name]) {
    process.env[name] = randomBytes(32).toString("hex");
    appendFileSync(FILE, `\n${name}=${process.env[name]}\n`);
  }
  return process.env[name];
}

const toN8n = secret("CONVEX_TO_N8N_SECRET");
const toConvex = secret("N8N_TO_CONVEX_SECRET");

console.log("1/3 Saving settings in Convex");
const issuer = process.env.CLERK_JWT_ISSUER_DOMAIN;
if (!issuer) {
  console.warn(
    "    CLERK_JWT_ISSUER_DOMAIN is empty, so sign-in won't work yet.",
  );
}
const settings = {
  CLERK_JWT_ISSUER_DOMAIN: issuer || "https://example.clerk.accounts.dev",
  N8N_WEBHOOK_URL:
    process.env.N8N_WEBHOOK_URL ||
    "http://127.0.0.1:5678/webhook/lendloop-events",
  CONVEX_TO_N8N_SECRET: toN8n,
  N8N_TO_CONVEX_SECRET: toConvex,
};
for (const [name, value] of Object.entries(settings)) {
  // The value goes through stdin, so it never shows in the process list.
  run("npx", ["convex", "env", "set", name], value);
}

console.log("2/3 Saving credentials in n8n");
const resendKey = process.env.RESEND_API_KEY;
if (!resendKey)
  console.warn("    RESEND_API_KEY is empty, so email will fail.");
const credentials = [
  {
    id: "lendloopVerify01",
    name: "LendLoop: verify Convex",
    type: "crypto",
    data: { hmacSecret: toN8n },
  },
  {
    id: "lendloopSign0001",
    name: "LendLoop: sign for Convex",
    type: "crypto",
    data: { hmacSecret: toConvex },
  },
  {
    id: "lendloopResend01",
    name: "LendLoop: Resend API key",
    type: "httpBearerAuth",
    data: { token: resendKey || "not-set" },
  },
];
run("docker", compose("up", "-d", "--wait", "n8n"));
// n8n encrypts these on import. The plain file only exists for a moment, in memory.
run(
  "docker",
  compose(
    "exec",
    "-T",
    "n8n",
    "sh",
    "-c",
    "umask 077; f=/dev/shm/c.json; trap 'rm -f $f' EXIT; cat > $f; n8n import:credentials --input=$f",
  ),
  JSON.stringify(credentials),
);

console.log("3/3 Importing and starting the workflows");
run(
  "docker",
  compose(
    "exec",
    "-T",
    "n8n",
    "n8n",
    "import:workflow",
    "--separate",
    "--input=/workflows",
  ),
);
for (const id of ["lendloopErrors01", "lendloopNotify01", "lendloopOverdue1"]) {
  run(
    "docker",
    compose("exec", "-T", "n8n", "n8n", "publish:workflow", `--id=${id}`),
  );
}
run("docker", compose("restart", "n8n"));
console.log("Done. n8n is at http://localhost:5678");
