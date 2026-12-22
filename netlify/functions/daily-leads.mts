import { sweep } from "../lib/core.mts";
import { live } from "../lib/env.mts";
// Retries held leads and tells customers when no company was found.
export default async () => { console.log("Daily leads:", JSON.stringify(await sweep(live()))); };
export const config = { schedule: "0 15 * * *" }; // 9 AM Central in winter, 10 AM in summer
