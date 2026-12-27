import { purge, sweep } from "../lib/core.mts";
import { live } from "../lib/env.mts";
// Retries held leads, tells customers when no company was found, and deletes homeowner details after a year.
export default async () => { const env = live(); console.log("Daily leads:", JSON.stringify({ ...(await sweep(env)), deleted: await purge(env) })); };
export const config = { schedule: "0 15 * * *" }; // 9 AM Central in winter, 10 AM in summer
