import { getStore } from "@netlify/blobs";
import type { Env, Mail } from "./core.mts";
declare const Netlify: { env: { get(k: string): string | undefined } };
export const setting = (k: string) => Netlify.env.get(k);

async function send(m: Mail) {
  const key = setting("RESEND_API_KEY");
  if (!key) throw new Error("RESEND_API_KEY is not set");
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "Idempotency-Key": m.id },
    body: JSON.stringify({ from: setting("FROM_EMAIL") ?? "Yard and Home QC <leads@yardandhomeqc.com>", to: [m.to], subject: m.subject, text: m.text, ...(m.replyTo ? { reply_to: m.replyTo } : {}) }),
  });
  if (!res.ok) throw new Error(`Resend answered ${res.status}`);
}

export function live(): Env {
  const s = getStore({ name: "leads", consistency: "strong" });
  return {
    now: new Date(), owner: setting("OWNER_EMAIL"), send,
    store: {
      get: (k) => s.get(k, { type: "json" }),
      set: async (k, v) => { await s.setJSON(k, v); },
      create: async (k, v) => (await s.setJSON(k, v, { onlyIfNew: true })).modified,
      del: (k) => s.delete(k),
      keys: async (prefix) => (await s.list({ prefix })).blobs.map((b) => b.key),
    },
  };
}
