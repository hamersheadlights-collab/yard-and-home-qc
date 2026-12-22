import { createHash, timingSafeEqual } from "node:crypto";
import { overview, saveCompany, setStatus, sweep } from "../lib/core.mts";
import { live, setting } from "../lib/env.mts";
const hash = (s: string) => createHash("sha256").update(s).digest();
const json = (b: unknown, status = 200) => Response.json(b, { status, headers: { "Cache-Control": "no-store" } });

export default async (req: Request) => {
  const key = setting("ADMIN_KEY") ?? "";
  if (key.length < 16) return json({ error: "Set ADMIN_KEY in Netlify to at least 16 characters, then redeploy." }, 503);
  const given = (req.headers.get("authorization") ?? "").replace(/^Bearer /, "");
  if (!timingSafeEqual(hash(given), hash(key))) return json({ error: "That password isn't right." }, 401);
  const env = live();
  if (req.method === "POST") {
    try {
      const b = await req.json();
      if (b.action === "save") await saveCompany(env, b.company ?? {});
      else await setStatus(env, String(b.id ?? ""), String(b.action ?? ""));
    } catch (e) { return json({ error: (e as Error).message }, 400); }
    await sweep(env); // anyone waiting may now have a match
  }
  return json({ ...(await overview(env)), emailReady: Boolean(setting("RESEND_API_KEY")) });
};
export const config = { path: "/api/admin", method: ["GET", "POST"], rateLimit: { windowLimit: 30, windowSize: 60, aggregateBy: ["ip", "domain"] } };
