import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";
const crons = cronJobs();
crons.daily("remove charts deleted over 30 days ago", { hourUTC: 9, minuteUTC: 0 }, internal.charts.purge);
export default crons;
