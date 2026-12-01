import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { applyCommand, type Command } from "@/lib/commands";
import { reportSick, summary } from "@/lib/logic";
import { commandToRpc, rowsToDemoData, serverErrorCode, type Rows } from "@/lib/remote/mapping";
import { createRemoteStore } from "@/lib/remote/remoteStore";
import { createDemoData } from "@/lib/seed";
import type { DemoData } from "@/lib/types";

/** DemoData -> database rows (inverse of rowsToDemoData), for tests. */
function toRows(d: DemoData): Rows {
  return {
    meta: { demo_date: d.date, now_min: d.nowMin },
    districts: d.districts,
    travel: d.districts.flatMap((a) => d.districts.map((b) => ({ from_district: a.id, to_district: b.id, minutes: d.travel[a.id][b.id] }))),
    cleaners: d.cleaners.map((c) => ({
      id: c.id, name: c.name, skills: c.skills, home_district: c.homeDistrict, weekly_max_min: c.weeklyMaxMin,
      worked_this_week_min: c.workedThisWeekMin, prev_shift_end_min: c.prevShiftEndMin, known_customer_ids: c.knownCustomerIds,
    })),
    cleanerContacts: d.cleaners.map((c) => ({ cleaner_id: c.id, phone: c.phone })),
    customers: d.customers.map((k) => ({
      id: k.id, name: k.name, district: k.district, address_hint: k.addressHint, preferred_cleaner_id: k.preferredCleanerId ?? null,
    })),
    customerContacts: d.customers.map((k) => ({ customer_id: k.id, phone: k.phone })),
    visits: d.visits.map((v) => ({
      id: v.id, customer_id: v.customerId, district: v.district, start_min: v.startMin, duration_min: v.durationMin,
      required_skills: v.requiredSkills, cleaner_id: v.cleanerId, status: v.status, original_cleaner_id: v.originalCleanerId ?? null,
      override_reason: v.overrideReason ?? null, override_approved_by: v.overrideApproved ? "00000000-0000-4000-a000-000000000002" : null, note: v.note ?? null,
    })),
    absences: d.absences.map((a) => ({ cleaner_id: a.cleanerId, reason: a.reason ?? null, at_min: a.atMin })),
    log: d.log.map((l, i) => ({ id: d.log.length - i, at_min: l.atMin, type: l.type, visit_id: l.visitId ?? null, cleaner_id: l.cleanerId ?? null, text: l.text ?? null, created_at: l.createdAt ?? null })),
    outbox: d.outbox.map((o, i) => ({ id: d.outbox.length - i, kind: o.kind, visit_id: o.visitId, recipient_name: o.recipientName, phone: o.phone, body: o.body, at_min: o.atMin })),
    checkIns: d.checkIns.map((c) => ({ visit_id: c.visitId, cleaner_id: c.cleanerId, out_at: c.checkedOut ? "2026-12-01T09:40:00Z" : null })),
    offers: d.offers.map((o) => ({ id: Number(o.id.slice(2)), visit_id: o.visitId, cleaner_id: o.cleanerId, status: o.status, expires_at: o.expiresAt })),
  };
}

const TABLE: Record<string, keyof Rows> = {
  demo_meta: "meta", districts: "districts", travel_times: "travel", cleaners: "cleaners", cleaner_contacts: "cleanerContacts",
  customers: "customers", customer_contacts: "customerContacts", visits: "visits", absences: "absences", activity_log: "log", outbox: "outbox",
  check_ins: "checkIns", offers: "offers",
};

/** Minimal stand-in for the Supabase client: serves rows, scripted RPC answers. */
function fakeClient(opts: { rows: () => Rows; rpc?: (fn: string, args: unknown) => { data?: unknown; error?: { message: string } | null }; failLoad?: () => boolean }) {
  return {
    from(table: string) {
      const answer = () => (opts.failLoad?.() ? { data: null, error: { message: "boom" } } : { data: opts.rows()[TABLE[table]!], error: null });
      return { select: () => ({ single: async () => answer(), then: (res: (v: unknown) => unknown) => Promise.resolve(answer()).then(res) }) };
    },
    async rpc(fn: string, args?: unknown) {
      if (fn === "can_undo") return { data: false, error: null };
      return { data: null, error: null, ...(opts.rpc?.(fn, args) ?? {}) };
    },
  } as unknown as SupabaseClient;
}

describe("rowsToDemoData", () => {
  it("round-trips the demo data, including optional fields, log and outbox order", () => {
    const r = reportSick(createDemoData(), "c-aino", "kuume");
    if (!r.ok) throw new Error("setup");
    const withExtras = applyCommand(r.data, { type: "assign", visitId: "v-03", cleanerId: "c-leena", lang: "fi", overrideReason: "Tuttu asiakas" });
    if (!withExtras.ok) throw new Error("setup");
    expect(rowsToDemoData(toRows(withExtras.data))).toEqual(withExtras.data);
  });

  it("maps check-ins: open (in progress) and checked out (done)", () => {
    const d = { ...createDemoData(), checkIns: [
      { visitId: "v-07", cleanerId: "c-leena", checkedOut: true },
      { visitId: "v-05", cleanerId: "c-mikko", checkedOut: false },
    ] };
    expect(rowsToDemoData(toRows(d)).checkIns).toEqual([
      { visitId: "v-05", cleanerId: "c-mikko", checkedOut: false },
      { visitId: "v-07", cleanerId: "c-leena", checkedOut: true },
    ]);
  });

  it("leaves phone numbers empty when the role can't read contacts", () => {
    const rows = { ...toRows(createDemoData()), cleanerContacts: [], customerContacts: [] };
    const d = rowsToDemoData(rows);
    expect(d.cleaners.every((c) => c.phone === "")).toBe(true);
    expect(d.customers.every((k) => k.phone === "")).toBe(true);
  });
});

describe("commandToRpc", () => {
  const sick = reportSick(createDemoData(), "c-aino");
  if (!sick.ok) throw new Error("setup");
  const cases: [Command, string, Record<string, unknown>][] = [
    [{ type: "reportSick", cleanerId: "c-aino", reason: "  " }, "report_sick", { p_cleaner_id: "c-aino", p_reason: null }],
    [{ type: "assign", visitId: "v-01", cleanerId: "c-mikko", lang: "fi" }, "assign_visit", { p_visit_id: "v-01", p_cleaner_id: "c-mikko", p_override_reason: null }],
    [{ type: "shift", visitId: "v-02", startMin: 750, lang: "fi" }, "shift_visit", { p_visit_id: "v-02", p_start_min: 750 }],
    [{ type: "moveDay", visitId: "v-02", lang: "en" }, "move_visit_to_another_day", { p_visit_id: "v-02" }],
    [{ type: "escalate", visitId: "v-02", note: " soita " }, "escalate_visit", { p_visit_id: "v-02", p_note: "soita" }],
  ];

  it("check-in and check-out send only the visit: the server takes the cleaner from the login", () => {
    expect(commandToRpc({ type: "checkIn", visitId: "v-05", cleanerId: "c-mikko" }, createDemoData())).toEqual({
      fn: "check_in", args: { p_visit_id: "v-05" },
    });
    expect(commandToRpc({ type: "checkOut", visitId: "v-05", cleanerId: "c-mikko" }, createDemoData())).toEqual({
      fn: "check_out", args: { p_visit_id: "v-05" },
    });
  });

  it.each(cases)("%o -> %s", (cmd, fn, args) => {
    const after = applyCommand(cmd.type === "reportSick" ? createDemoData() : sick.data, cmd);
    if (!after.ok) throw new Error(after.error.code);
    const call = commandToRpc(cmd, after.data);
    expect(call.fn).toBe(fn);
    expect(call.args).toMatchObject(args);
  });

  it("sends the locally written, translated draft text along", () => {
    const cmd: Command = { type: "assign", visitId: "v-01", cleanerId: "c-mikko", lang: "en" };
    const after = applyCommand(sick.data, cmd);
    if (!after.ok) throw new Error("setup");
    expect(commandToRpc(cmd, after.data).args.p_sms_body).toMatch(/^Hi Mikko!/);
  });
});

describe("serverErrorCode", () => {
  it.each([
    ["RULE_BLOCKED", "RULE_BLOCKED"],
    ["FORBIDDEN", "FORBIDDEN"],
    ["NOT_ASSIGNABLE", "NOT_ASSIGNABLE"],
    ["OTHER_VISIT_OPEN", "OTHER_VISIT_OPEN"],
    ["ABSENT_TODAY", "ABSENT_TODAY"],
    ["permission denied for table visits", null],
    [undefined, null],
  ])("%s -> %s", (message, code) => {
    expect(serverErrorCode(message)).toBe(code);
  });
});

describe("remote store error handling (fake client)", () => {
  it("does not call the server when the command already fails locally", async () => {
    let calls = 0;
    const store = createRemoteStore(fakeClient({ rows: () => toRows(createDemoData()), rpc: () => (calls++, {}) }));
    await store.load();
    const r = await store.dispatch({ type: "assign", visitId: "v-01", cleanerId: "c-mikko", lang: "fi" });
    expect(r).toMatchObject({ ok: false, error: { code: "NOT_ASSIGNABLE" } });
    expect(calls).toBe(0);
  });

  it.each([
    ["FORBIDDEN", "FORBIDDEN"],
    ["RULE_BLOCKED", "RULE_BLOCKED"],
    ["NOT_FOUND", "NOT_FOUND"],
    ["NOT_ASSIGNABLE", "NOT_ASSIGNABLE"],
    ["OTHER_VISIT_OPEN", "OTHER_VISIT_OPEN"],
    ["ABSENT_TODAY", "ABSENT_TODAY"],
    ["IN_THE_PAST", "IN_THE_PAST"],
    ["fetch failed", "NETWORK"],
  ])("server says %s -> %s, and the screen shows the server's state", async (message, code) => {
    const server = createDemoData();
    const store = createRemoteStore(fakeClient({ rows: () => toRows(server), rpc: () => ({ error: { message } }) }));
    await store.load();
    const r = await store.dispatch({ type: "reportSick", cleanerId: "c-aino" });
    expect(r).toMatchObject({ ok: false, error: { code } });
    expect(summary(store.getState().data).uncovered).toBe(0); // optimistic change rolled back
  });

  it("explains with fresh data when someone else changed things first", async () => {
    const sick = reportSick(createDemoData(), "c-aino");
    if (!sick.ok) throw new Error("setup");
    const fresh = sick.data;
    let current = fresh;
    const store = createRemoteStore(
      fakeClient({
        rows: () => toRows(current),
        rpc: () => {
          // Another dispatcher covered v-01 a moment earlier.
          const other = applyCommand(fresh, { type: "assign", visitId: "v-01", cleanerId: "c-elina", lang: "fi" });
          if (other.ok) current = other.data;
          return { error: { message: "NOT_ASSIGNABLE" } };
        },
      }),
    );
    await store.load();
    const r = await store.dispatch({ type: "assign", visitId: "v-01", cleanerId: "c-mikko", lang: "fi" });
    expect(r).toMatchObject({ ok: false, error: { code: "NOT_ASSIGNABLE", status: "covered" } });
    expect(store.getState().data.visits.find((v) => v.id === "v-01")?.cleanerId).toBe("c-elina");
  });

  it("shows an error only when the first load fails", async () => {
    let fail = true;
    const store = createRemoteStore(fakeClient({ rows: () => toRows(createDemoData()), failLoad: () => fail }));
    await store.load();
    expect(store.getState().status).toBe("error");
    fail = false;
    await store.load();
    expect(store.getState().status).toBe("ready");
  });

  it("a failed reload later (flaky phone network) keeps the screen and its data", async () => {
    let fail = false;
    let server = createDemoData();
    const store = createRemoteStore(fakeClient({ rows: () => toRows(server), failLoad: () => fail }));
    await store.load();
    const sick = reportSick(server, "c-aino");
    if (!sick.ok) throw new Error("setup");
    server = sick.data;
    await store.load();
    fail = true;
    await store.load();
    expect(store.getState().status).toBe("ready");
    expect(summary(store.getState().data).uncovered).toBe(4);
  });

  it("drops the optimistic change when the action fails and the reload fails too", async () => {
    let fail = false;
    const store = createRemoteStore(
      fakeClient({ rows: () => toRows(createDemoData()), failLoad: () => fail, rpc: () => ((fail = true), { error: { message: "fetch failed" } }) }),
    );
    await store.load();
    const r = await store.dispatch({ type: "reportSick", cleanerId: "c-aino" });
    expect(r).toMatchObject({ ok: false, error: { code: "NETWORK" } });
    expect(store.getState().status).toBe("ready");
    expect(store.getState().data.absences).toEqual([]);
  });

  it("clear() forgets the loaded data (sign-out)", async () => {
    const sick = reportSick(createDemoData(), "c-aino");
    if (!sick.ok) throw new Error("setup");
    const store = createRemoteStore(fakeClient({ rows: () => toRows(sick.data) }));
    await store.load();
    expect(store.getState().data.absences).toHaveLength(1);
    store.clear();
    expect(store.getState().status).toBe("loading");
    expect(store.getState().data.absences).toEqual([]);
  });

  it("undo and reset call the server and reload", async () => {
    const fns: string[] = [];
    const store = createRemoteStore(
      fakeClient({ rows: () => toRows(createDemoData()), rpc: (fn) => (fns.push(fn), fn === "undo_last" ? { data: true } : {}) }),
    );
    expect(await store.undo()).toBe(true);
    await store.reset();
    expect(fns).toEqual(["undo_last", "reset_demo"]);
    const unsubscribe = store.subscribe(() => undefined);
    unsubscribe();
  });
});

describe("applyCommand", () => {
  it("routes every command type to its action", () => {
    const sick = applyCommand(createDemoData(), { type: "reportSick", cleanerId: "c-aino" });
    if (!sick.ok) throw new Error("setup");
    const d = sick.data;
    expect(applyCommand(d, { type: "shift", visitId: "v-02", startMin: 750, lang: "fi" }).ok).toBe(true);
    expect(applyCommand(d, { type: "moveDay", visitId: "v-02", lang: "fi" }).ok).toBe(true);
    expect(applyCommand(d, { type: "escalate", visitId: "v-02", note: "x" }).ok).toBe(true);
  });
});
