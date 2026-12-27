// Lead matching rules. Storage and email are passed in, so this file can be tested on its own.
export const TRADES = ["Tree removal", "Concrete", "Landscaping", "Gutters"];
export const FREE_LEADS = 3;
export const HOLD_DAYS = 3;
export const KEEP_DAYS = 365; // homeowner details are deleted after this. The privacy page says 12 months.
const LOCAL_ZIP = /^(527|528|612)\d{2}$/; // keep in step with the quote form
const LINK = /https?:\/\/|www\.|\b[a-z0-9-]+\.[a-z]{2,}\//gi;
const ACKS_PER_DAY = 3; // "we got your request" emails to one address
const LOCK_MS = 120_000;

export type Store = {
  get(key: string): Promise<any>;
  set(key: string, value: any): Promise<void>;
  create(key: string, value: any): Promise<boolean>; // false if the key already exists
  del(key: string): Promise<void>;
  keys(prefix: string): Promise<string[]>;
};
export type Mail = { to: string; subject: string; text: string; replyTo?: string; id: string };
export type Send = (m: Mail) => Promise<void>;
export type Company = {
  id: string; name: string; email: string; phone: string; trades: string[]; zips: string[];
  monthly: number; status: "trial" | "waiting" | "active" | "paused" | "removed";
  planStart?: string; created: string; resumeTo?: "trial" | "active"; pausedMonth?: number; skipped?: number;
};
export type Lead = {
  id: string; at: string; job: string; timing: string; details: string; name: string; phone: string;
  email: string; zip: string; consent: string; status: "held" | "sent" | "expired" | "duplicate" | "bad";
  companyId?: string; companyName?: string; sentAt?: string;
};
export type Env = { store: Store; send: Send; owner?: string; now: Date };

const digits = (s: string) => (s || "").replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
const line = (s: unknown, n: number) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);

export function cleanLead(d: Record<string, any>, now: Date): Lead | null {
  if (!TRADES.includes(d.job) || !d.consent) return null;
  const phone = digits(d.phone), zip = line(d.zip, 5), email = line(d.email, 200);
  if (!/^[2-9]\d{9}$/.test(phone) || /^(\d)\1+$/.test(phone) || !LOCAL_ZIP.test(zip)) return null;
  // Names go into emails we send, so they can't carry links. Three or more links in a message is spam.
  if (!line(d.name, 100) || String(d.name).match(LINK) || (String(d.details ?? "").match(LINK) ?? []).length > 2) return null;
  return {
    id: now.toISOString().replace(/[:.]/g, "-") + "_" + crypto.randomUUID().slice(0, 8), at: now.toISOString(),
    job: d.job, timing: line(d.timing, 60), details: String(d.details ?? "").trim().slice(0, 4000), name: line(d.name, 100),
    phone, zip, email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : "", consent: line(d.consent, 300), status: "held",
  };
}

// Plan months run from the start date to the same day next month (or that month's last day).
export function planMonths(start: Date, now: Date): number {
  let m = (now.getUTCFullYear() - start.getUTCFullYear()) * 12 + now.getUTCMonth() - start.getUTCMonth();
  const lastDay = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate();
  if (now.getUTCDate() < Math.min(start.getUTCDate(), lastDay)) m--;
  return Math.max(0, m) + 1;
}

export async function usage(store: Store, c: Company, now: Date) {
  const sent = (await store.keys(`sent/${c.id}/`)).map((k) => k.split("/")[2]).sort();
  if (c.status === "active" && c.planStart) {
    const from = c.planStart.replace(/[:.]/g, "-");
    const used = sent.filter((k) => k >= from).length;
    // Counting from day one means unsent leads carry over on their own.
    return { total: sent.length, left: Math.max(0, Math.round(c.monthly * (planMonths(new Date(c.planStart), now) - (c.skipped ?? 0)) - used)), last: sent.at(-1) ?? "" };
  }
  return { total: sent.length, left: c.status === "trial" ? Math.max(0, FREE_LEADS - sent.length) : 0, last: sent.at(-1) ?? "" };
}

export async function companies(store: Store): Promise<Company[]> {
  const all = await Promise.all((await store.keys("company/")).map((k) => store.get(k)));
  return all.filter((c) => c && c.status !== "removed");
}

const phoneText = (p: string) => (p.length === 10 ? `${p.slice(0, 3)}-${p.slice(3, 6)}-${p.slice(6)}` : p);

function companyMail(l: Lead, c: Company, left: number, env: Env): Mail {
  return {
    to: c.email, replyTo: env.owner, id: `lead-${l.id}-${c.id}`, subject: `New ${l.job.toLowerCase()} lead in ${l.zip}`,
    text: `You have a new lead from Yard and Home QC. It went only to you.

Name: ${l.name}
Phone: ${phoneText(l.phone)}
${l.email ? `Email: ${l.email}\n` : ""}ZIP code: ${l.zip}
Work: ${l.job}
Timing: ${l.timing}

What they need:
${l.details}

They agreed to a call or text about this job, so contact them soon. Please use their information only for this request.

${c.status === "trial" ? `This is one of your ${FREE_LEADS} free leads. ${left} left.` : `Leads left on your plan right now: ${left}.`}

Wrong number, or not work you do? Reply to this email within 7 days.

Yard and Home QC
https://yardandhomeqc.com`,
  };
}

const customerSent = (l: Lead, c: Company): Mail => ({
  to: l.email, id: `cust-sent-${l.id}`, subject: "We found a company for your request",
  text: `Hi ${l.name},

We shared your ${l.job.toLowerCase()} request with ${c.name}${c.phone ? ` (${phoneText(c.phone)})` : ""}. They should call or text you soon.

Before you hire anyone, get the price in writing, and ask for proof of insurance and any license your city requires. ${c.name} is an independent company, and you're not obligated to hire them.

Yard and Home QC
https://yardandhomeqc.com`,
});
const customerHeld = (l: Lead): Mail => ({
  to: l.email, id: `cust-held-${l.id}`, subject: "We got your request",
  text: `Hi ${l.name},

Thanks for your ${l.job.toLowerCase()} request. We don't have a company available for it yet, but we'll keep looking for ${HOLD_DAYS} days. We'll email you either way.

Yard and Home QC
https://yardandhomeqc.com`,
});
const customerNone = (l: Lead): Mail => ({
  to: l.email, id: `cust-none-${l.id}`, subject: "We couldn't find a company for your request",
  text: `Hi ${l.name},

We're sorry, but we couldn't match your ${l.job.toLowerCase()} request with a local company this time.${l.companyId ? "" : " We haven't shared your information with anyone."}

You're welcome to try us again later.

Yard and Home QC
https://yardandhomeqc.com`,
});

async function quietly(p: Promise<unknown>, what: string) {
  try { await p; } catch (e) { console.error(`${what} failed:`, (e as Error).message); }
}

const pause = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

// Only one lead is assigned at a time, so two jobs can't send the same lead twice or go over a plan.
async function locked<T>(store: Store, work: () => Promise<T>): Promise<T | null> {
  const key = "lock/assign", mine = crypto.randomUUID();
  for (let i = 0; i < 60; i++) {
    if (await store.create(key, { mine, at: Date.now() })) {
      try { return await work(); }
      finally { if ((await store.get(key))?.mine === mine) await store.del(key); }
    }
    const held = await store.get(key);
    if (held && Date.now() - held.at > LOCK_MS) await store.del(key); // left behind by a crash
    else await pause(100 + Math.random() * 200);
  }
  console.error("The assign lock stayed busy, so this lead waits for the daily run.");
  return null;
}

// For changes made on the admin page. They wait their turn so they can't overwrite a lead being sent.
async function inTurn<T>(env: Env, work: () => Promise<T>): Promise<T> {
  const done = await locked(env.store, work);
  if (done === null) throw new Error("A lead is being sent right now. Try again in a minute.");
  return done;
}

export async function assign(env: Env, lead: Lead): Promise<boolean> {
  return (await locked(env.store, () => assignNow(env, lead.id))) ?? false;
}

async function assignNow(env: Env, id: string): Promise<boolean> {
  const { store, now } = env;
  const lead: Lead | null = await store.get(`lead/${id}`);
  if (!lead || lead.status !== "held") return lead?.status === "sent"; // another job already finished it
  const fits = (await companies(store)).filter((c) => ["trial", "active"].includes(c.status) && c.trades.includes(lead.job)
    && (!c.zips.length || c.zips.includes(lead.zip)) && (!lead.companyId || lead.companyId === c.id));
  const options = (await Promise.all(fits.map(async (c) => ({ c, ...(await usage(store, c, now)) })))).filter((o) => o.left > 0);
  options.sort((a, b) => (a.last < b.last ? -1 : a.last > b.last ? 1 : 0)); // whoever has waited longest goes first
  for (const { c, left, total } of options) {
    // Note the company first. If the email's fate is unclear, this lead can only be retried with them.
    await store.set(`lead/${id}`, { ...lead, companyId: c.id });
    try { await env.send(companyMail(lead, c, left - 1, env)); }
    catch (e) {
      console.error(`Lead ${id} could not be emailed to company ${c.id}:`, (e as Error).message);
      if (!(e as { rejected?: boolean }).rejected) return false;
      const { companyId, ...free } = lead; await store.set(`lead/${id}`, free); // definitely not sent, so others may have it
      continue;
    }
    const at = now.toISOString(), tail = `_${id.slice(-8)}`;
    if (!(await store.keys(`sent/${c.id}/`)).some((k) => k.endsWith(tail))) await store.set(`sent/${c.id}/${at.replace(/[:.]/g, "-")}${tail}`, { lead: id });
    await store.set(`lead/${id}`, { ...lead, status: "sent", companyId: c.id, companyName: c.name, sentAt: at });
    await store.del(`held/${id}`);
    if (lead.email) await quietly(env.send(customerSent(lead, c)), "Customer email");
    const latest: Company | null = await store.get(`company/${c.id}`);
    if (latest?.status === "trial" && total + 1 >= FREE_LEADS) {
      await store.set(`company/${c.id}`, { ...latest, status: "waiting" });
      if (env.owner) await quietly(env.send({ to: env.owner, id: `trial-${c.id}`, subject: `${c.name} has used its free leads`,
        text: `${c.name} has received all ${FREE_LEADS} free leads, so new leads to them are on hold.\n\nOnce they've paid, open https://yardandhomeqc.com/admin/ and press Start plan.\n\nCompany email: ${c.email}\nCompany phone: ${phoneText(c.phone)}` }), "Owner email");
    }
    return true;
  }
  return false;
}

async function sha(s: string) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("").slice(0, 32);
}

const seenKey = async (l: Lead) => `seen/${await sha(`${l.phone}|${l.job}|${l.at.slice(0, 7)}`)}`;
async function ackKeys(l: Lead) {
  const who = await sha(`ack|${l.email.toLowerCase()}|${l.at.slice(0, 10)}`);
  return Array.from({ length: ACKS_PER_DAY }, (_, i) => `seen/${who}-${i}`);
}

export async function receive(env: Env, data: Record<string, any>): Promise<string> {
  const lead = cleanLead(data, env.now);
  if (!lead) return "ignored";
  // The same person asking for the same work twice in a calendar month is one lead.
  // The first request stops counting if it expired without a match or was never saved.
  const seen = await seenKey(lead);
  if (!(await env.store.create(seen, { lead: lead.id }))) {
    const first: Lead | null = await env.store.get(`lead/${(await env.store.get(seen))?.lead}`);
    if (first && first.status !== "expired") { await env.store.set(`lead/${lead.id}`, { ...lead, status: "duplicate" }); return "duplicate"; }
    await env.store.set(seen, { lead: lead.id });
  }
  await env.store.set(`lead/${lead.id}`, lead);
  await env.store.set(`held/${lead.id}`, { at: lead.at });
  if (await assign(env, lead)) return "sent";
  if (lead.email && (await mayAcknowledge(env, lead))) await quietly(env.send(customerHeld(lead)), "Customer email");
  return "held";
}

// Stops someone using the form to flood another person's inbox.
async function mayAcknowledge(env: Env, lead: Lead) {
  for (const key of await ackKeys(lead)) if (await env.store.create(key, { lead: lead.id })) return true;
  return false;
}

export async function sweep(env: Env) {
  const out = { sent: 0, expired: 0, held: 0 };
  for (const key of (await env.store.keys("held/")).sort()) {
    try {
      const id = key.slice(5), lead: Lead | null = await env.store.get(`lead/${id}`);
      if (!lead || lead.status !== "held") { await env.store.del(key); continue; }
      if (await assign(env, lead)) { out.sent++; continue; }
      if (env.now.getTime() - Date.parse(lead.at) <= HOLD_DAYS * 864e5) { out.held++; continue; }
      const closed = await locked(env.store, async () => {
        const latest: Lead | null = await env.store.get(`lead/${id}`);
        if (latest?.status !== "held") return null;
        await env.store.set(`lead/${id}`, { ...latest, status: "expired" });
        await env.store.del(key);
        return latest;
      });
      if (!closed) continue;
      out.expired++;
      if (closed.email) await quietly(env.send(customerNone(closed)), "Customer email");
    } catch (e) { console.error(`${key} was skipped:`, (e as Error).message); }
  }
  return out;
}

// Deletes a homeowner's details. The sent/ records stay, because they hold no personal details and plan counts need them.
async function eraseLead(store: Store, l: Lead) {
  for (const key of [`held/${l.id}`, await seenKey(l), ...(l.email ? await ackKeys(l) : []), `lead/${l.id}`]) await store.del(key);
}

export const forget = (env: Env, who: unknown) => inTurn(env, async () => {
  const email = line(who, 200).toLowerCase(), phone = digits(email);
  if (!email.includes("@") && phone.length !== 10) throw new Error("Enter the homeowner's full email or 10-digit phone number.");
  const all: (Lead | null)[] = await Promise.all((await env.store.keys("lead/")).map((k) => env.store.get(k)));
  const theirs = all.filter((l): l is Lead => !!l && (email.includes("@") ? l.email.toLowerCase() === email : l.phone === phone));
  for (const l of theirs) await eraseLead(env.store, l);
  return { count: theirs.length, sharedWith: [...new Set(theirs.map((l) => l.companyName).filter(Boolean))] as string[] };
});

export async function purge(env: Env) {
  const before = `lead/${new Date(env.now.getTime() - KEEP_DAYS * 864e5).toISOString().replace(/[:.]/g, "-")}`;
  let count = 0;
  for (const key of (await env.store.keys("lead/")).filter((k) => k < before)) {
    try { const l: Lead | null = await env.store.get(key); if (l) { await eraseLead(env.store, l); count++; } }
    catch (e) { console.error(`${key} was not deleted:`, (e as Error).message); }
  }
  return count;
}

// Gives the company its lead back. The homeowner's request is not sent to anyone else.
export const markBad = (env: Env, id: unknown) => inTurn(env, async () => {
  const { store } = env, key = `lead/${line(id, 60)}`, lead: Lead | null = await store.get(key);
  if (!lead || lead.status !== "sent") throw new Error("Only a lead that was sent can be marked bad.");
  const c: Company | null = await store.get(`company/${lead.companyId}`);
  if (c && c.planStart && (lead.sentAt ?? "") < c.planStart) await store.set(`company/${c.id}`, { ...c, skipped: (c.skipped ?? 0) - 1 / c.monthly }); // a free lead, owed on the plan instead
  else if (c?.status === "waiting") await store.set(`company/${c.id}`, { ...c, status: "trial" });
  for (const k of await store.keys(`sent/${lead.companyId}/`)) if (k.endsWith(`_${lead.id.slice(-8)}`)) await store.del(k);
  await store.set(key, { ...lead, status: "bad" });
  return lead;
});

// Called when a company's mail server refuses an email for good.
export async function bounced(env: Env, to: string[], emailId: string) {
  const gone = to.map((t) => t.toLowerCase());
  let count = 0;
  for (const c of (await companies(env.store)).filter((c) => gone.includes(c.email.toLowerCase()))) {
    if (c.status === "trial" || c.status === "active") await setStatus(env, c.id, "pause");
    if (env.owner) await env.send({ to: env.owner, id: `bounce-${emailId}-${c.id}`, subject: `Emails to ${c.name} aren't arriving`,
      text: `An email to ${c.name} at ${c.email} was refused, so we've stopped sending them leads.\n\nCall them at ${phoneText(c.phone)} to get a working email, and give them the details of their latest lead, since they may not have it.\n\nThen open https://yardandhomeqc.com/admin/, press Edit to change the email, and press Resume if they're paused.` });
    count++;
  }
  return count;
}

export async function backup(env: Env) {
  const keys = (await Promise.all(["company/", "lead/", "held/", "sent/", "seen/"].map((p) => env.store.keys(p)))).flat().sort();
  return { saved: env.now.toISOString(), records: Object.fromEntries(await Promise.all(keys.map(async (k) => [k, await env.store.get(k)]))) };
}

export const saveCompany = (env: Env, d: any) => inTurn(env, () => saveNow(env, d));
export const setStatus = (env: Env, id: string, action: string) => inTurn(env, () => setNow(env, id, action));

async function saveNow(env: Env, d: any): Promise<Company> {
  const old: Company | null = d.id ? await env.store.get(`company/${line(d.id, 40)}`) : null;
  if (d.id && (!old || old.status === "removed")) throw new Error("That company no longer exists.");
  const name = line(d.name, 100), email = line(d.email, 200), phone = digits(d.phone);
  const trades = TRADES.filter((t) => (d.trades ?? []).includes(t));
  const raw = String(d.zips ?? "").split(/[\s,]+/).filter(Boolean);
  if (!name) throw new Error("Add the company name.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Check the email address.");
  if (phone.length !== 10) throw new Error("Enter a 10-digit phone number.");
  if (!trades.length) throw new Error("Pick at least one type of work.");
  if (raw.some((z) => !/^\d{5}$/.test(z))) throw new Error("ZIP codes need 5 digits each.");
  if (![3, 6, 10].includes(Number(d.monthly))) throw new Error("Pick a plan.");
  const c: Company = { ...(old ?? { id: crypto.randomUUID().slice(0, 8), status: "trial", created: env.now.toISOString() }), name, email, phone, trades, zips: [...new Set(raw)], monthly: Number(d.monthly) } as Company;
  if (old?.planStart && c.monthly !== old.monthly) {
    // Move to the new size from this month on. Leads already sent or carried over stay as they are.
    const month = old.status === "paused" ? old.pausedMonth ?? 1 : planMonths(new Date(old.planStart), env.now);
    const from = old.planStart.replace(/[:.]/g, "-");
    const used = (await env.store.keys(`sent/${c.id}/`)).filter((k) => k.split("/")[2] >= from).length;
    const left = Math.max(0, old.monthly * (month - (old.skipped ?? 0)) - used + c.monthly - old.monthly);
    c.skipped = month - (left + used) / c.monthly;
  }
  await env.store.set(`company/${c.id}`, c);
  return c;
}

async function setNow(env: Env, id: string, action: string): Promise<Company> {
  const c: Company | null = await env.store.get(`company/${line(id, 40)}`);
  if (!c || c.status === "removed") throw new Error("That company no longer exists.");
  if (action === "start" && c.status !== "active" && !(c.status === "paused" && c.planStart)) Object.assign(c, { status: "active", planStart: env.now.toISOString(), skipped: 0 });
  else if (action === "pause" && (c.status === "trial" || c.status === "active")) Object.assign(c, { resumeTo: c.status, status: "paused", pausedMonth: c.planStart ? planMonths(new Date(c.planStart), env.now) : 0 });
  else if (action === "resume" && c.status === "paused") {
    // Months spent paused don't add leads.
    if (c.planStart) c.skipped = (c.skipped ?? 0) + Math.max(0, planMonths(new Date(c.planStart), env.now) - (c.pausedMonth ?? 0));
    c.status = c.resumeTo ?? "trial";
  }
  else if (action === "remove") c.status = "removed";
  else throw new Error("That can't be done right now.");
  await env.store.set(`company/${c.id}`, c);
  return c;
}

export async function overview(env: Env) {
  const list = await Promise.all((await companies(env.store)).map(async (c) => ({ ...c, ...(await usage(env.store, c, env.now)) })));
  const keys = (await env.store.keys("lead/")).sort().reverse().slice(0, 50);
  return { companies: list.sort((a, b) => a.name.localeCompare(b.name)), leads: (await Promise.all(keys.map((k) => env.store.get(k)))).filter(Boolean) };
}
