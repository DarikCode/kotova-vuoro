/**
 * Live updates and the cleaner app against the local stack, with real
 * Supabase Realtime: one client acts on its "phone", the others' open
 * screens must update by themselves.
 * Skipped when the local API isn't reachable (e.g. in CI).
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildCleanerDay } from "@/lib/cleanerDay";
import { DEMO_PASSWORD } from "@/lib/demoAccounts";
import { summary } from "@/lib/logic";
import { connectLive, type LiveConnection, type LiveStatus } from "@/lib/remote/live";
import { createRemoteStore, type RemoteStore } from "@/lib/remote/remoteStore";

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

async function until(check: () => boolean, what: string, ms = 8000): Promise<void> {
  const end = Date.now() + ms;
  while (!check()) {
    if (Date.now() > end) throw new Error(`timed out waiting for: ${what}`);
    await new Promise((r) => setTimeout(r, 50));
  }
}

/** A signed-in screen: a store kept up to date by Realtime, like the app. */
async function openScreen(client: SupabaseClient): Promise<{ store: RemoteStore; live: LiveConnection; status: () => LiveStatus }> {
  const store = createRemoteStore(client);
  await store.load();
  let status: LiveStatus = "off";
  const live = connectLive(client, { onChange: () => void store.load(), onStatus: (s) => (status = s) });
  await until(() => status === "live", "realtime subscription");
  return { store, live, status: () => status };
}

describe.skipIf(!reachable)("live updates (local Supabase + Realtime)", () => {
  let dispatcherClient: SupabaseClient;
  const open: LiveConnection[] = [];

  beforeAll(async () => {
    dispatcherClient = await clientFor("tyonjohto@vuorokone.example");
    await dispatcherClient.rpc("reset_demo");
  });
  afterAll(async () => {
    await Promise.all(open.map((l) => l.stop()));
    await dispatcherClient.rpc("reset_demo");
  });

  it("Aino reports sick on her phone: the dispatcher's board updates by itself", async () => {
    const board = await openScreen(dispatcherClient);
    open.push(board.live);
    expect(summary(board.store.getState().data).uncovered).toBe(0);

    const phone = createRemoteStore(await clientFor("aino@vuorokone.example"));
    await phone.load();
    expect((await phone.dispatch({ type: "reportSick", cleanerId: "c-aino", reason: "kuume" })).ok).toBe(true);

    await until(() => summary(board.store.getState().data).uncovered === 4, "board shows 4 uncovered");
    expect(board.store.getState().data.absences).toMatchObject([{ cleanerId: "c-aino", reason: "kuume" }]);
    // Her phone: the confirmation, and her visits went to the dispatcher.
    const day = buildCleanerDay(phone.getState().data, "c-aino")!;
    expect(day.absence).not.toBeNull();
    expect(day.visits).toEqual([]);
  });

  it("a visit given to Mikko appears on his phone, and disappears again on undo", async () => {
    const mikko = await openScreen(await clientFor("mikko@vuorokone.example"));
    open.push(mikko.live);
    const visitIds = () => mikko.store.getState().data.visits.map((v) => v.id);
    expect(visitIds()).toEqual(["v-05", "v-06"]);

    const dispatcher = createRemoteStore(dispatcherClient);
    await dispatcher.load();
    expect((await dispatcher.dispatch({ type: "assign", visitId: "v-01", cleanerId: "c-mikko", lang: "fi" })).ok).toBe(true);
    await until(() => visitIds().includes("v-01"), "v-01 on Mikko's phone");
    expect(buildCleanerDay(mikko.store.getState().data, "c-mikko")!.visits[0]).toMatchObject({ isNew: true, canCheckIn: true });

    // The case row-level events would miss: the row is no longer his, so RLS
    // would hide the change from him. The counter still tells his phone.
    expect(await dispatcher.undo()).toBe(true);
    await until(() => !visitIds().includes("v-01"), "v-01 gone from Mikko's phone");
  });

  it("check-in and check-out on the phone show on the board; the server enforces one visit at a time", async () => {
    await dispatcherClient.rpc("reset_demo");
    const board = await openScreen(dispatcherClient);
    open.push(board.live);
    const phone = createRemoteStore(await clientFor("aino@vuorokone.example"));
    await phone.load();

    expect((await phone.dispatch({ type: "checkIn", visitId: "v-01", cleanerId: "c-aino" })).ok).toBe(true);
    await until(() => board.store.getState().data.checkIns.length === 1, "check-in on the board");
    expect(board.store.getState().data.log[0]).toMatchObject({ type: "check_in", visitId: "v-01", cleanerId: "c-aino" });

    // Even if her screen were stale, the server says no to a second open visit.
    const second = await aino2CheckIn();
    expect(second.error?.message).toBe("OTHER_VISIT_OPEN");

    expect((await phone.dispatch({ type: "checkOut", visitId: "v-01", cleanerId: "c-aino" })).ok).toBe(true);
    await until(() => board.store.getState().data.checkIns[0]?.checkedOut === true, "check-out on the board");
  });

  it("a cleaner's token cannot check in for a staff-only path or someone else's visit", async () => {
    const aino = await clientFor("aino@vuorokone.example");
    expect((await aino.rpc("check_in", { p_visit_id: "v-05" })).error?.message).toBe("NOT_FOUND");
    expect((await dispatcherClient.rpc("check_in", { p_visit_id: "v-01" })).error?.message).toBe("FORBIDDEN");
  });

  async function aino2CheckIn() {
    const again = await clientFor("aino@vuorokone.example");
    return again.rpc("check_in", { p_visit_id: "v-02" });
  }
});
