import test from "node:test";
import assert from "node:assert/strict";
import * as C from "../netlify/lib/core.mts";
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

test("A1 one lead handled by two jobs at once goes to one company", async () => {
  const { env, mail } = setup(); await C.receive(env, lead());
  await C.saveCompany(env, co()); await C.saveCompany(env, co({ name: "Bob", email: "bob@example.com" }));
  env.slow = true; await Promise.all([C.sweep(env), C.sweep(env), C.sweep(env)]);
  assert.equal(toCompanies(mail).length, 1);
});
test("A2 leads arriving together don't exceed the plan", async () => {
  const { env, mail } = setup(); await C.saveCompany(env, co()); env.slow = true;
  await Promise.all(Array.from({ length: 6 }, () => C.receive(env, lead())));
  assert.equal(toCompanies(mail).length, 3);
});
test("A3 after an unclear email failure, a lead is never offered to a second company", async () => {
  const { env, mail } = setup(); await C.saveCompany(env, co()); env.fail["ace@example.com"] = "timeout";
  await C.receive(env, lead()); await C.saveCompany(env, co({ name: "Bob", email: "bob@example.com" }));
  const [a] = await C.companies(env.store).then((l) => l.filter((c) => c.name === "Ace")); await C.setStatus(env, a.id, "pause");
  await C.sweep(env); assert.deepEqual([...new Set(toCompanies(mail).map((x) => x.to))], ["ace@example.com"]);
});
test("A4 one company's rejected email address doesn't block the others", async () => {
  const { env, mail } = setup(); await C.saveCompany(env, co()); await C.saveCompany(env, co({ name: "Bob", email: "bob@example.com" }));
  env.fail["ace@example.com"] = "rejected";
  assert.equal(await C.receive(env, lead()), "sent"); assert.equal(await C.receive(env, lead()), "sent"); assert.equal(toCompanies(mail).length, 2);
});
test("A5 a homeowner told to try again later can try again", async () => {
  const { env } = setup(); const l = lead(); assert.equal(await C.receive(env, l), "held");
  env.now = new Date("2027-01-09T16:00:00Z"); assert.equal((await C.sweep(env)).expired, 1);
  assert.equal(await C.receive(env, l), "held"); assert.equal(await C.receive(env, l), "duplicate");
});
test("A6 a crash right after the repeat check doesn't lose the lead", async () => {
  const { env, m } = setup(); const l = lead(), set = env.store.set; env.store.set = async () => { throw new Error("storage down"); };
  await assert.rejects(C.receive(env, l)); env.store.set = set; assert.notEqual(await C.receive(env, l), "duplicate"); assert.ok(m.size);
});
test("A7 changing plans keeps past months as they were", async () => {
  const { env } = setup(); const c = await C.saveCompany(env, co()); await C.setStatus(env, c.id, "start");
  for (const mo of ["01", "02", "03", "04"]) { env.now = new Date(`2027-${mo}-06T16:00:00Z`); for (let i = 0; i < 3; i++) assert.equal(await C.receive(env, lead()), "sent"); }
  const up = await C.saveCompany(env, { ...co({ monthly: 6 }), id: c.id }); assert.equal((await C.usage(env.store, up, env.now)).left, 3);
  env.now = new Date("2027-05-06T16:00:00Z"); assert.equal((await C.usage(env.store, up, env.now)).left, 9);
  const down = await C.saveCompany(env, { ...co({ monthly: 3 }), id: c.id }); assert.equal((await C.usage(env.store, down, env.now)).left, 6);
});
test("A8 Start plan can't wipe a paused plan's carried-over leads", async () => {
  const { env } = setup(); const c = await C.saveCompany(env, co()); await C.setStatus(env, c.id, "start");
  env.now = new Date("2027-02-06T16:00:00Z"); await C.setStatus(env, c.id, "pause"); await assert.rejects(C.setStatus(env, c.id, "start"));
  assert.equal((await C.usage(env.store, await C.setStatus(env, c.id, "resume"), env.now)).left, 6);
});
test("A9 removed companies can't be brought back by old buttons", async () => {
  const { env } = setup(); const c = await C.saveCompany(env, co()); await C.setStatus(env, c.id, "remove");
  await assert.rejects(C.setStatus(env, c.id, "start")); await assert.rejects(C.saveCompany(env, { ...co(), id: c.id }));
});
test("A10 out-of-area ZIPs, link names and link-filled messages are not leads", async () => {
  const { env, mail } = setup(); await C.saveCompany(env, co());
  for (const bad of [{ zip: "90210" }, { name: "Win big http://bad.example" }, { name: "go to bad.example/x now" }, { details: "http://a.co http://b.co www.c.co" }]) assert.equal(await C.receive(env, lead(bad)), "ignored");
  assert.equal(mail.length, 0); assert.equal(await C.receive(env, lead({ name: "J. R. O'Neil Jr.", details: "Photo: https://photos.example/1" })), "sent");
});
test("A11 the form can't be used to flood one inbox", async () => {
  const { env, mail } = setup(); for (let i = 0; i < 8; i++) await C.receive(env, lead({ email: "victim@example.com" }));
  assert.ok(mail.filter((x) => x.to === "victim@example.com").length <= 3);
});
test("A12 one broken record doesn't stop the daily run", async () => {
  const { env, m } = setup(); await C.receive(env, lead()); await C.receive(env, lead()); const first = [...m.keys()].filter((k) => k.startsWith("held/")).sort()[0].slice(5);
  const get = env.store.get; env.store.get = async (k) => { if (k === `lead/${first}`) throw new Error("bad read"); return get(k); };
  env.now = new Date("2027-01-09T16:00:00Z"); assert.equal((await C.sweep(env)).expired, 1);
});
test("A13 retrying after a half-finished save counts the lead once", async () => {
  const { env, mail } = setup(); const c = await C.saveCompany(env, co()), set = env.store.set; let broke = false;
  env.store.set = async (k, v) => { if (!broke && k.startsWith("lead/") && v.status === "sent") { broke = true; throw new Error("storage blip"); } return set(k, v); };
  await C.receive(env, lead()).catch(() => {}); env.now = new Date("2027-01-06T16:00:00Z"); await C.sweep(env);
  assert.equal((await C.usage(env.store, c, env.now)).total, 1); assert.equal(new Set(mail.filter((x) => x.id.startsWith("lead-")).map((x) => x.id)).size, 1);
});
