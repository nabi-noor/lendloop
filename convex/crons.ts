import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();
crons.interval(
  "pick up stuck events",
  { minutes: 2 },
  internal.outbox.sweep,
  {},
);
crons.daily(
  "delete unused photos",
  { hourUTC: 3, minuteUTC: 0 },
  internal.photos.cleanUp,
  {},
);
export default crons;
