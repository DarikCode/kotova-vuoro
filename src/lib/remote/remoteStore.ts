/**
 * Supabase-backed store (same interface as the local store).
 *
 * dispatch(): run the command locally first (instant answer and detailed
 * explanations), then call the server function, then reload the server's
 * state. The server re-checks every rule, so if another dispatcher changed
 * things in the meantime the server wins and we show why.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { applyCommand, type Command } from "@/lib/commands";
import type { ActionResult } from "@/lib/logic";
import { commandToRpc, rowsToDemoData, serverErrorCode, type Rows } from "@/lib/remote/mapping";
import { createDemoData } from "@/lib/seed";
import type { Store, StoreState } from "@/lib/store";

export interface RemoteStore extends Store {
  /** (Re)loads everything the signed-in user may read. */
  load(): Promise<void>;
  /** Forgets the loaded data (on sign-out), so the next user never sees it. */
  clear(): void;
}

export function createRemoteStore(client: SupabaseClient): RemoteStore {
  const initial = (): StoreState => ({ data: createDemoData(), canUndo: false, persisted: true, mode: "remote", status: "loading" });
  let state: StoreState = initial();
  const listeners = new Set<() => void>();
  const set = (patch: Partial<StoreState>) => {
    state = { ...state, ...patch };
    for (const l of listeners) l();
  };

  // One server operation at a time, so reloads can't arrive out of order.
  let queue: Promise<unknown> = Promise.resolve();
  const serial = <T>(fn: () => Promise<T>): Promise<T> => {
    const next = queue.then(fn, fn);
    queue = next.catch(() => undefined);
    return next;
  };

  async function fetchRows(): Promise<Rows> {
    const all = await Promise.all([
      client.from("demo_meta").select("demo_date, now_min").single(),
      client.from("districts").select("*"),
      client.from("travel_times").select("*"),
      client.from("cleaners").select("*"),
      client.from("cleaner_contacts").select("*"),
      client.from("customers").select("*"),
      client.from("customer_contacts").select("*"),
      client.from("visits").select("*"),
      client.from("absences").select("*"),
      client.from("activity_log").select("id, at_min, type, visit_id, cleaner_id, text, created_at"),
      client.from("outbox").select("id, kind, visit_id, recipient_name, phone, body, at_min"),
      client.from("check_ins").select("visit_id, cleaner_id, out_at"),
      client.from("offers").select("id, visit_id, cleaner_id, status, expires_at"),
    ]);
    const failed = all.find((r) => r.error);
    if (failed?.error) throw failed.error;
    const [meta, districts, travel, cleaners, cleanerContacts, customers, customerContacts, visits, absences, log, outbox, checkIns, offers] =
      all.map((r) => r.data);
    return {
      meta, districts, travel, cleaners, cleanerContacts, customers, customerContacts, visits, absences, log, outbox, checkIns, offers,
    } as unknown as Rows;
  }

  /**
   * Resolves false when the server couldn't be reached. A screen that has
   * already loaded keeps showing its data (a live reload on a flaky phone
   * network must not blank the page); only the first load shows the error.
   */
  async function reload(): Promise<boolean> {
    try {
      const [rows, undo] = await Promise.all([fetchRows(), client.rpc("can_undo")]);
      set({ data: rowsToDemoData(rows), canUndo: undo.data === true, status: "ready" });
      return true;
    } catch {
      if (state.status !== "ready") set({ status: "error" });
      return false;
    }
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    load: () => serial(reload).then(() => undefined),
    clear: () => set(initial()),

    dispatch: (cmd: Command) =>
      serial(async (): Promise<ActionResult> => {
        const local = applyCommand(state.data, cmd);
        if (!local.ok) return local;

        const before = state.data;
        set({ data: local.data }); // optimistic
        const { fn, args } = commandToRpc(cmd, local.data);
        const { error } = await client.rpc(fn, args);
        const fresh = await reload();

        if (!error) return { ok: true, data: state.data };
        if (!fresh) set({ data: before, status: "ready" }); // drop the optimistic change

        // Explain with fresh data when possible (e.g. someone else covered it first).
        const again = applyCommand(state.data, cmd);
        if (!again.ok) return again;
        const code = serverErrorCode(error.message);
        if (code === "RULE_BLOCKED" || code === "OVERRIDE_REASON_REQUIRED") return { ok: false, error: { code, violations: [] } };
        if (code === "NOT_FOUND") return { ok: false, error: { code, id: "" } };
        if (code === "NOT_ASSIGNABLE") return { ok: false, error: { code, status: "covered" } };
        if (code) return { ok: false, error: { code } };
        return { ok: false, error: { code: "NETWORK" } };
      }),

    undo: () =>
      serial(async () => {
        const { data, error } = await client.rpc("undo_last");
        await reload();
        return !error && data === true;
      }),

    reset: () =>
      serial(async () => {
        await client.rpc("reset_demo");
        await reload();
      }),
  };
}
