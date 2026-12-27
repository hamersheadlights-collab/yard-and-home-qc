import { bounced } from "../lib/core.mts";
import { live, setting } from "../lib/env.mts";
import { signed } from "../lib/webhook.mts";
// Resend calls this when an email can't be delivered. A 500 makes Resend try again later.
export default async (req: Request) => {
  const secret = (setting("RESEND_WEBHOOK_SECRET") ?? "").trim();
  if (!secret) return new Response("Not set up", { status: 503 });
  const body = await req.text();
  if (!signed(body, req.headers, secret)) return new Response("Bad signature", { status: 401 });
  const e = JSON.parse(body);
  if (!["email.bounced", "email.suppressed"].includes(e.type) || /^(temporary|transient)$/i.test(e.data?.bounce?.type ?? "")) return new Response("Ignored");
  try { console.log("Company emails refused:", await bounced(live(), [e.data.to].flat().map(String), String(e.data.email_id))); }
  catch (err) { console.error("Bounce handling failed:", (err as Error).message); return new Response("Try again", { status: 500 }); }
  return new Response("OK");
};
export const config = { path: "/api/email-events", method: "POST" };
