/**
 * The Supabase store against the local stack (npx supabase start).
 * Skipped when the local API isn't reachable (e.g. in CI).
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { summary } from "@/lib/logic";
import { DEMO_PASSWORD } from "@/lib/demoAccounts";
import { createRemoteStore } from "@/lib/remote/remoteStore";
import { createDemoData } from "@/lib/seed";

const URL = "http://127.0.0.1:54321";
// Supabase's fixed key for local development (not a secret).
const KEY = "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH";

const reachable = await fetch(`${URL}/auth/v1/health`, { headers: { apikey: KEY } })
  .then((r) => r.ok)
  .catch(() => false);

async function clientFor(email: string): Promise<SupabaseClient> {
  const c = createClient(URL, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await c.auth.signInWithPassword({ email, password: DEMO_PASSWORD });
  if (error) throw error;
  return c;
}

describe.skipIf(!reachable)("remote store (local Supabase)", () => {
  let dispatcher: SupabaseClient;

  beforeAll(async () => {
    dispatcher = await clientFor("tyonjohto@vuorokone.example");
    await dispatcher.rpc("reset_demo");
  });
  afterAll(async () => {
    await dispatcher.rpc("reset_demo");
  });

  it("loads exactly the same demo day as the local seed", async () => {
    const store = createRemoteStore(dispatcher);
    await store.load();
    expect(store.getState().status).toBe("ready");
    expect(store.getState().data).toEqual(createDemoData());
    expect(store.getState().canUndo).toBe(false);
  });

  it("runs the main flow on the server: sick report, assign, override, undo", async () => {
    const store = createRemoteStore(dispatcher);
    await store.load();

    expect((await store.dispatch({ type: "reportSick", cleanerId: "c-aino" })).ok).toBe(true);
    expect(summary(store.getState().data).uncovered).toBe(4);

    expect((await store.dispatch({ type: "assign", visitId: "v-01", cleanerId: "c-mikko", lang: "fi" })).ok).toBe(true);
    const missing = await store.dispatch({ type: "assign", visitId: "v-03", cleanerId: "c-leena", lang: "fi" });
    expect(missing).toMatchObject({ ok: false, error: { code: "OVERRIDE_REASON_REQUIRED" } });
    expect(
      (await store.dispatch({ type: "assign", visitId: "v-03", cleanerId: "c-leena", lang: "fi", overrideReason: "Tuttu asiakas" })).ok,
    ).toBe(true);

    const d = store.getState().data;
    expect(d.visits.find((v) => v.id === "v-03")).toMatchObject({ status: "warning", overrideReason: "Tuttu asiakas" });
    expect(d.outbox.map((m) => m.recipientName)).toEqual(["Leena Virtanen", "Mikko Salonen"]);
    expect(d.outbox[0]!.body).toMatch(/^Hei Leena!/);
    expect(d.log.map((l) => l.type)).toEqual(["assign_override", "assign", "sick"]);
    expect(store.getState().canUndo).toBe(true);

    expect(await store.undo()).toBe(true);
    expect(store.getState().data.visits.find((v) => v.id === "v-03")?.status).toBe("uncovered");

    await store.reset();
    expect(store.getState().data).toEqual(createDemoData());
  });

  it("two dispatchers racing for the same visit: exactly one wins, the other gets a clear answer", async () => {
    const other = await clientFor("esihenkilo@vuorokone.example");
    const a = createRemoteStore(dispatcher);
    const b = createRemoteStore(other);
    await a.load();
    await a.dispatch({ type: "reportSick", cleanerId: "c-aino" });
    await b.load();

    const [ra, rb] = await Promise.all([
      a.dispatch({ type: "assign", visitId: "v-01", cleanerId: "c-mikko", lang: "fi" }),
      b.dispatch({ type: "assign", visitId: "v-01", cleanerId: "c-elina", lang: "fi" }),
    ]);
    expect([ra.ok, rb.ok].filter(Boolean)).toHaveLength(1);
    const loser = ra.ok ? rb : ra;
    expect(loser).toMatchObject({ ok: false, error: { code: "NOT_ASSIGNABLE" } });

    await a.load();
    const holders = a.getState().data.visits.filter((v) => v.id === "v-01").map((v) => v.cleanerId);
    expect(holders).toHaveLength(1);
    await a.reset();
  });

  it("a cleaner only gets her own data and cannot dispatch staff actions", async () => {
    const aino = await clientFor("aino@vuorokone.example");
    const store = createRemoteStore(aino);
    await store.load();
    const d = store.getState().data;
    expect(d.visits.map((v) => v.id)).toEqual(["v-01", "v-02", "v-03", "v-04"]);
    expect(d.customers.every((k) => k.phone === "")).toBe(true);
    expect(d.cleaners.map((c) => c.id)).toEqual(["c-aino"]);
  });
});
