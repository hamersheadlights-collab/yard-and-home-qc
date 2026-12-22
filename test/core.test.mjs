import test from "node:test";
import assert from "node:assert/strict";
import * as C from "../netlify/lib/core.mts";
function setup(at = "2027-01-05T16:00:00Z") {
  const m = new Map(), mail = [];
  const env = { now: new Date(at), owner: "owner@example.com", fail: "", send: async (x) => { if (env.fail && x.to === env.fail) throw new Error("down"); mail.push(x); },
    store: { get: async (k) => structuredClone(m.get(k) ?? null), set: async (k, v) => void m.set(k, structuredClone(v)), create: async (k, v) => !m.has(k) && !!m.set(k, v), del: async (k) => void m.delete(k), keys: async (p) => [...m.keys()].filter((k) => k.startsWith(p)) } };
  return { env, mail, m };
}
let n = 0;
const lead = (o = {}) => ({ job: "Tree removal", timing: "Within a month", details: "Dead ash", name: "Sam", phone: `563-555-${String(1000 + n++)}`, email: "sam@example.com", zip: "52722", consent: "Agreed", ...o });
const co = (o = {}) => ({ name: "Ace", email: "ace@example.com", phone: "3095550100", trades: ["Tree removal"], zips: "", monthly: 3, ...o });

test("matches by trade and ZIP, and only one company gets it", async () => {
  const { env, mail } = setup();
  await C.saveCompany(env, co({ name: "Far", email: "far@example.com", zips: "61201" }));
  await C.saveCompany(env, co({ name: "Wet", email: "wet@example.com", trades: ["Gutters"] }));
  await C.saveCompany(env, co()); await C.saveCompany(env, co({ name: "Bob", email: "bob@example.com" }));
  assert.equal(await C.receive(env, lead()), "sent");
  assert.equal(mail.filter((x) => x.id.startsWith("lead-")).length, 1);
  assert.equal(mail.filter((x) => x.to === "sam@example.com").length, 1);
  env.now = new Date("2027-01-05T17:00:00Z"); await C.receive(env, lead());
  assert.deepEqual(new Set(mail.filter((x) => x.id.startsWith("lead-")).map((x) => x.to)), new Set(["ace@example.com", "bob@example.com"]));
});
test("stops after 3 free leads, then resumes on a plan and carries unsent leads over", async () => {
  const { env, mail } = setup(); const c = await C.saveCompany(env, co());
  for (let i = 0; i < 3; i++) assert.equal(await C.receive(env, lead()), "sent");
  assert.equal(mail.filter((x) => x.to === "owner@example.com").length, 1);
  assert.equal(await C.receive(env, lead()), "held");
  env.now = new Date("2027-01-06T16:00:00Z"); await C.setStatus(env, c.id, "start");
  assert.deepEqual(await C.sweep(env), { sent: 1, expired: 0, held: 0 });
  env.now = new Date("2027-02-06T17:00:00Z");
  assert.equal((await C.usage(env.store, (await C.companies(env.store))[0], env.now)).left, 5); // 2 carried + 3 new
  for (let i = 0; i < 5; i++) assert.equal(await C.receive(env, lead()), "sent");
  assert.equal(await C.receive(env, lead()), "held");
});
test("duplicates, bad numbers, other forms and missing consent never reach a company", async () => {
  const { env, mail } = setup(); await C.saveCompany(env, co()); const l = lead();
  assert.equal(await C.receive(env, l), "sent"); assert.equal(await C.receive(env, { ...l, details: "again" }), "duplicate");
  for (const bad of [{ phone: "555" }, { phone: "2222222222" }, { consent: "" }, { job: "Roofing" }]) assert.equal(await C.receive(env, lead(bad)), "ignored");
  assert.equal(await C.receive(env, { name: "x", message: "hi" }), "ignored");
  assert.equal(mail.filter((x) => x.id.startsWith("lead-")).length, 1);
});
test("held leads expire with a note to the customer", async () => {
  const { env, mail } = setup(); assert.equal(await C.receive(env, lead()), "held");
  env.now = new Date("2027-01-07T15:00:00Z"); assert.equal((await C.sweep(env)).held, 1);
  env.now = new Date("2027-01-09T15:00:00Z"); assert.equal((await C.sweep(env)).expired, 1);
  assert.deepEqual(mail.map((x) => x.id.slice(0, 9)), ["cust-held", "cust-none"]); assert.equal((await C.sweep(env)).expired, 0);
});
test("an email failure keeps the lead and doesn't use up the plan", async () => {
  const { env } = setup(); const c = await C.saveCompany(env, co()); env.fail = "ace@example.com";
  assert.equal(await C.receive(env, lead()), "held"); assert.equal((await C.usage(env.store, c, env.now)).left, 3);
  env.fail = ""; assert.equal((await C.sweep(env)).sent, 1);
});
test("pausing stops leads and plan months handle short months", async () => {
  const { env } = setup(); const c = await C.saveCompany(env, co()); await C.setStatus(env, c.id, "pause");
  assert.equal(await C.receive(env, lead()), "held"); await C.setStatus(env, c.id, "resume"); assert.equal((await C.sweep(env)).sent, 1);
  const s = new Date("2027-01-31T12:00:00Z");
  assert.deepEqual(["2027-02-27", "2027-02-28", "2027-03-30", "2027-03-31"].map((d) => C.planMonths(s, new Date(d + "T12:00:00Z"))), [1, 2, 2, 3]);
});
test("paused months don't add leads", async () => {
  const { env } = setup(); const c = await C.saveCompany(env, co()); await C.setStatus(env, c.id, "start"); await C.setStatus(env, c.id, "pause");
  env.now = new Date("2027-04-10T16:00:00Z"); const r = await C.setStatus(env, c.id, "resume");
  assert.equal((await C.usage(env.store, r, env.now)).left, 3);
});
