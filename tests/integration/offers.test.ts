/**
 * Offers and supervisor decisions against the local stack, with real
 * concurrency and Realtime. Skipped when the local API isn't reachable.
 */
import { execFileSync } from "node:child_process";
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { checkRules, reportSick } from "@/lib/logic";
import { openOffersFor } from "@/lib/offers";
import type { LiveConnection } from "@/lib/remote/live";
import { createRemoteStore } from "@/lib/remote/remoteStore";
import { createDemoData } from "@/lib/seed";
import { clientFor, openScreen, reachable, until } from "./helpers";

const CONTAINER = "supabase_db_kotova-vuorodemo";

/** Test-only change straight in the local database (as postgres). */
function psql(sql: string): void {
  execFileSync("docker", ["exec", "-i", CONTAINER, "psql", "-U", "postgres", "-At", "-v", "ON_ERROR_STOP=1"], {
    input: sql,
    encoding: "utf8",
  });
}

/**
 * Aino's and Mikko's demo days are fully booked, so for a fair race their
 * visits are taken off today first. Then: someone to report sick so that one of their visits
 * suits both Aino and Mikko.
 */
function raceSetup(): { sick: string; visitId: string } {
  const free = createDemoData();
  for (const v of free.visits) {
    if (v.cleanerId === "c-aino" || v.cleanerId === "c-mikko") Object.assign(v, { cleanerId: null, status: "moved" });
  }
  for (const c of free.cleaners) {
    if (c.id === "c-aino" || c.id === "c-mikko") continue;
    const r = reportSick(free, c.id);
    if (!r.ok) continue;
    const v = r.data.visits.find(
      (x) => x.status === "uncovered" && checkRules(r.data, x, "c-aino").eligible && checkRules(r.data, x, "c-mikko").eligible,
    );
    if (v) return { sick: c.id, visitId: v.id };
  }
  throw new Error("no visit suits both Aino and Mikko");
}

describe.skipIf(!reachable)("offers and supervisor (local Supabase)", () => {
  let dispatcher: SupabaseClient;
  const open: LiveConnection[] = [];

  beforeAll(async () => {
    dispatcher = await clientFor("tyonjohto@vuorokone.example");
    await dispatcher.rpc("reset_demo");
  });
  afterAll(async () => {
    await Promise.all(open.map((l) => l.stop()));
    await dispatcher.rpc("reset_demo");
  });

  it("two cleaners accept the same offer at the same moment: exactly one gets it", async () => {
    const { sick, visitId } = raceSetup();
    psql("update public.visits set cleaner_id = null, status = 'moved' where cleaner_id in ('c-aino', 'c-mikko');");
    const board = createRemoteStore(dispatcher);
    await board.load();
    expect((await board.dispatch({ type: "reportSick", cleanerId: sick })).ok).toBe(true);
    expect((await board.dispatch({ type: "offer", visitId, cleanerIds: ["c-aino", "c-mikko"], lang: "fi" })).ok).toBe(true);

    const aino = createRemoteStore(await clientFor("aino@vuorokone.example"));
    const mikko = createRemoteStore(await clientFor("mikko@vuorokone.example"));
    await Promise.all([aino.load(), mikko.load()]);
    const offerOf = (s: typeof aino, who: string) => openOffersFor(s.getState().data, who, Date.now())[0]!.offer.id;

    const [ra, rm] = await Promise.all([
      aino.dispatch({ type: "acceptOffer", offerId: offerOf(aino, "c-aino"), cleanerId: "c-aino" }),
      mikko.dispatch({ type: "acceptOffer", offerId: offerOf(mikko, "c-mikko"), cleanerId: "c-mikko" }),
    ]);
    expect([ra.ok, rm.ok].filter(Boolean)).toHaveLength(1);
    expect(ra.ok ? rm : ra).toMatchObject({ ok: false, error: { code: "ALREADY_FILLED" } });

    await board.load();
    const winner = ra.ok ? "c-aino" : "c-mikko";
    expect(board.getState().data.visits.find((v) => v.id === visitId)).toMatchObject({ cleanerId: winner, status: "covered" });
    expect(board.getState().data.offers.map((o) => o.status).sort()).toEqual(["accepted", "filled"]);
  });

  it("an offer reaches Mikko's phone live, and his answer reaches the board live", async () => {
    await dispatcher.rpc("reset_demo");
    const board = await openScreen(dispatcher);
    const phone = await openScreen(await clientFor("mikko@vuorokone.example"));
    open.push(board.live, phone.live);

    expect((await board.store.dispatch({ type: "reportSick", cleanerId: "c-aino" })).ok).toBe(true);
    expect((await board.store.dispatch({ type: "offer", visitId: "v-01", cleanerIds: ["c-mikko", "c-elina"], lang: "fi" })).ok).toBe(true);

    const mine = () => openOffersFor(phone.store.getState().data, "c-mikko", Date.now());
    await until(() => mine().length === 1, "offer on Mikko's phone");
    expect(mine()[0]!.view.customer.name).toBe("Perhe Aaltonen");

    expect((await phone.store.dispatch({ type: "declineOffer", offerId: mine()[0]!.offer.id, cleanerId: "c-mikko" })).ok).toBe(true);
    await until(() => board.store.getState().data.log[0]?.type === "offer_declined", "decline on the board");
    expect(mine()).toEqual([]);
  });

  it("only the supervisor approves overrides", async () => {
    await dispatcher.rpc("reset_demo");
    const board = createRemoteStore(dispatcher);
    await board.load();
    await board.dispatch({ type: "reportSick", cleanerId: "c-aino" });
    await board.dispatch({ type: "assign", visitId: "v-03", cleanerId: "c-leena", lang: "fi", overrideReason: "Tuttu asiakas" });

    expect(await board.dispatch({ type: "approveOverride", visitId: "v-03" })).toMatchObject({ ok: false, error: { code: "FORBIDDEN" } });

    const sup = createRemoteStore(await clientFor("esihenkilo@vuorokone.example"));
    await sup.load();
    expect((await sup.dispatch({ type: "approveOverride", visitId: "v-03" })).ok).toBe(true);
    expect(sup.getState().data.visits.find((v) => v.id === "v-03")).toMatchObject({ status: "covered", overrideApproved: true });
  });
});
