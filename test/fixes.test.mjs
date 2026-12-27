import test from "node:test";
import assert from "node:assert/strict";
import * as C from "../netlify/lib/core.mts";
import { createHmac } from "node:crypto";
import { signed } from "../netlify/lib/webhook.mts";
function setup(at = "2027-01-05T16:00:00Z") {
  const m = new Map(), mail = [];
  const env = { now: new Date(at), owner: "owner@example.com", fail: {}, slow: false,
    send: async (x) => { if (env.slow) await new Promise((r) => setTimeout(r, 15)); const f = env.fail[x.to]; if (f === "rejected") throw Object.assign(new Error("422"), { rejected: true }); if (f === "timeout") { mail.push(x); throw new Error("timed out"); } mail.push(x); },
    store: { get: async (k) => structuredClone(m.get(k) ?? null), set: async (k, v) => void m.set(k, structuredClone(v)), create: async (k, v) => !m.has(k) && !!m.set(k, structuredClone(v)), del: async (k) => void m.delete(k), keys: async (p) => [...m.keys()].filter((k) => k.startsWith(p)) } };
  return { env, mail, m };
}
let n = 0;
const lead = (o = {}) => ({ job: "Tree removal", timing: "Within a month", details: "Dead ash", name: "Sam", phone: `563-556-${String(1000 + n++)}`, email: `sam${n}@example.com`, zip: "52722", consent: "Agreed", ...o });
const co = (o = {}) => ({ name: "Ace", email: "ace@example.com", phone: "3095550100", trades: ["Tree removal"], zips: "", monthly: 3, ...o });
const toCompanies = (mail) => mail.filter((x) => x.id.startsWith("lead-"));

const one = async (env, id) => (await C.overview(env)).companies.find((c) => c.id === id);
const sentLeads = async (env) => (await C.overview(env)).leads.filter((l) => l.status === "sent");

test("B1 a slow edit can't overwrite a status change made by a lead", async () => {
  const { env } = setup(); const c = await C.saveCompany(env, co()); await C.receive(env, lead()); await C.receive(env, lead());
  const set = env.store.set; env.store.set = async (k, v) => { if (k.startsWith("company/") && v.phone === "3095559999") await new Promise((r) => setTimeout(r, 300)); await set(k, v); };
  const edit = C.saveCompany(env, { ...co({ phone: "3095559999" }), id: c.id }); await new Promise((r) => setTimeout(r, 5));
  await Promise.all([edit, C.receive(env, lead())]); const now = await one(env, c.id);
  assert.equal(now.status, "waiting"); assert.equal(now.phone, "3095559999");
});
test("B2 a bad free lead is replaced once, even if pressed twice, and goes to nobody else", async () => {
  const { env, mail } = setup(); const c = await C.saveCompany(env, co()); for (let i = 0; i < 3; i++) await C.receive(env, lead());
  assert.equal((await one(env, c.id)).status, "waiting"); const [l] = await sentLeads(env);
  const r = await Promise.allSettled([C.markBad(env, l.id), C.markBad(env, l.id)]); assert.equal(r.filter((x) => x.status === "fulfilled").length, 1);
  const now = await one(env, c.id); assert.equal(now.status, "trial"); assert.equal(now.left, 1);
  await C.saveCompany(env, co({ name: "Bob", email: "bob@example.com" })); await C.sweep(env); assert.equal(toCompanies(mail).length, 3);
  assert.equal(await C.receive(env, lead()), "sent");
});
test("B3 bad leads are replaced on a plan, including free leads found bad later", async () => {
  for (const monthly of [3, 6, 10]) {
    const { env } = setup(); const c = await C.saveCompany(env, co({ monthly })); await C.receive(env, lead()); const [free] = await sentLeads(env);
    env.now = new Date("2027-01-06T16:00:00Z"); await C.setStatus(env, c.id, "start"); await C.receive(env, lead());
    assert.equal((await one(env, c.id)).left, monthly - 1);
    await C.markBad(env, free.id); assert.equal((await one(env, c.id)).left, monthly);
    await C.markBad(env, (await sentLeads(env))[0].id); assert.equal((await one(env, c.id)).left, monthly + 1);
  }
});
test("B4 only sent leads can be marked bad", async () => {
  const { env } = setup(); await C.receive(env, lead()); await assert.rejects(C.markBad(env, (await C.overview(env)).leads[0].id)); await assert.rejects(C.markBad(env, "nope")); await assert.rejects(C.markBad(env));
});
test("B5 deleting a homeowner removes all of theirs, nothing else, and keeps plan counts", async () => {
  const { env, m } = setup(); const c = await C.saveCompany(env, co()); const a = lead({ phone: "563-556-7777", email: "Pat@Example.com" });
  await C.receive(env, a); await C.receive(env, { ...a, job: "Gutters" }); await C.receive(env, lead());
  assert.deepEqual(await C.forget(env, "(563) 556-7777"), { count: 2, sharedWith: ["Ace"] });
  assert.ok(!/5635567777|pat@example/i.test(JSON.stringify([...m]))); assert.equal((await C.overview(env)).leads.length, 1);
  assert.equal((await one(env, c.id)).left, 1); assert.equal((await C.forget(env, "pat@example.com")).count, 0);
  assert.equal([...m.keys()].filter((k) => k.startsWith("held/")).length, 0); assert.equal(await C.receive(env, a), "sent");
});
test("B6 blank or partial details never delete anyone", async () => {
  const { env } = setup(); await C.receive(env, lead({ email: "" })); for (const w of ["", " ", undefined, "563", "sam", null, {}]) await assert.rejects(C.forget(env, w));
  assert.equal((await C.forget(env, "@")).count, 0); assert.equal((await C.overview(env)).leads.length, 1);
});
test("B7 cleanup deletes only homeowner details older than a year", async () => {
  const { env, m } = setup(); const c = await C.saveCompany(env, co()); await C.receive(env, lead({ name: "Old" }));
  env.now = new Date("2027-01-10T16:00:00Z"); await C.receive(env, lead({ name: "New" }));
  env.now = new Date("2028-01-05T15:00:00Z"); assert.equal(await C.purge(env), 0);
  env.now = new Date("2028-01-06T15:00:00Z"); assert.equal(await C.purge(env), 1);
  assert.deepEqual((await C.overview(env)).leads.map((l) => l.name), ["New"]); assert.equal((await one(env, c.id)).total, 2);
  assert.equal(m.has(`company/${c.id}`), true);
});
test("B8 a refused company email pauses only that company and tells the owner", async () => {
  const { env, mail } = setup(); const a = await C.saveCompany(env, co()), b = await C.saveCompany(env, co({ name: "Bob", email: "bob@example.com" }));
  assert.equal(await C.bounced(env, ["ACE@example.com"], "e1"), 1); assert.equal((await one(env, a.id)).status, "paused"); assert.equal((await one(env, b.id)).status, "trial");
  assert.equal(await C.bounced(env, ["ACE@example.com"], "e1"), 1); assert.equal(await C.bounced(env, ["homeowner@example.com"], "e2"), 0);
  assert.equal(new Set(mail.map((x) => x.id)).size, 1); await C.setStatus(env, a.id, "resume"); assert.equal((await one(env, a.id)).status, "trial");
});
test("B9 only fresh, correctly signed webhooks are accepted", () => {
  const secret = "whsec_" + Buffer.from("test-only-secret").toString("base64"), t = 1800000000, sig = "v1," + createHmac("sha256", "test-only-secret").update(`m1.${t}.{}`).digest("base64");
  const h = (o = {}) => new Headers({ "svix-id": "m1", "svix-timestamp": String(t), "svix-signature": `v1,AAAA ${sig}`, ...o });
  assert.equal(signed("{}", h(), secret, t * 1000), true); assert.equal(signed("{ }", h(), secret, t * 1000), false); assert.equal(signed("{}", h(), secret, (t + 400) * 1000), false);
  assert.equal(signed("{}", h({ "svix-timestamp": "x" }), secret, t * 1000), false); assert.equal(signed("{}", h({ "svix-signature": "v1," }), secret, t * 1000), false); assert.equal(signed("{}", h(), "", t * 1000), false); assert.equal(signed("{}", new Headers(), secret), false);
});
test("B10 the backup holds every record", async () => {
  const { env, m } = setup(); await C.saveCompany(env, co()); await C.receive(env, lead()); assert.deepEqual(Object.keys((await C.backup(env)).records).sort(), [...m.keys()].sort());
});
