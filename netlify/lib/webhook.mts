import { createHmac, timingSafeEqual } from "node:crypto";
// Checks that a webhook really came from Resend (Svix signatures), and that it's less than 5 minutes old.
export function signed(body: string, headers: Headers, secret: string, now = Date.now()): boolean {
  const id = headers.get("svix-id"), at = headers.get("svix-timestamp"), given = headers.get("svix-signature");
  if (!secret || !id || !at || !given || !(Math.abs(now / 1000 - Number(at)) <= 300)) return false;
  const want = createHmac("sha256", Buffer.from(secret.replace(/^whsec_/, ""), "base64")).update(`${id}.${at}.${body}`).digest();
  return given.split(" ").some((s) => {
    const got = Buffer.from(s.replace(/^v1,/, ""), "base64");
    return s.startsWith("v1,") && got.length === want.length && timingSafeEqual(got, want);
  });
}
