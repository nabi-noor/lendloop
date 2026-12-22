import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();
crons.interval(
  "pick up stuck events",
  { minutes: 2 },
  internal.outbox.sweep,
  {},
);
export default crons;
