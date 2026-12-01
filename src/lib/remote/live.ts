/**
 * Live updates (Supabase Realtime).
 *
 * The database bumps one counter row (public.sync_state) whenever the day
 * changes; see migration 0006 for why it is a counter and not the tables.
 * Every open screen listens to that row and reloads what it may read.
 *
 * Mobile networks drop connections, so we also reload when the channel
 * (re)connects, when the tab comes back to the foreground and when the
 * device comes back online. Actions are re-checked on the server, so a
 * screen that is briefly stale can never save something wrong.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

export type LiveStatus = "off" | "connecting" | "live" | "reconnecting";

/** Bursts of events (a reset touches every table) become one reload. */
export const RELOAD_DEBOUNCE_MS = 150;

export function debounce(fn: () => void, ms: number): { call: () => void; cancel: () => void } {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return {
    call() {
      clearTimeout(timer);
      timer = setTimeout(fn, ms);
    },
    cancel() {
      clearTimeout(timer);
    },
  };
}

/** The parts of window / document we listen to (injectable for tests). */
export interface PageEvents {
  addEventListener(type: string, fn: () => void): void;
  removeEventListener(type: string, fn: () => void): void;
}

export interface LiveOptions {
  /** Reload the data. Called debounced. */
  onChange: () => void;
  onStatus: (status: LiveStatus) => void;
  /** window: "focus" and "online" events. */
  win?: PageEvents | undefined;
  /** document: "visibilitychange"; isVisible tells whether the page is shown. */
  doc?: (PageEvents & { isVisible: () => boolean }) | undefined;
}

export interface LiveConnection {
  stop(): Promise<void>;
}

export const SYNC_CHANNEL = "vuorokone-sync";
// Each connection gets its own channel: supabase-js hands back an existing
// channel with the same name, and a quick sign-out -> sign-in could otherwise
// reuse one that is still closing.
let connections = 0;

export function connectLive(client: SupabaseClient, opts: LiveOptions): LiveConnection {
  let stopped = false;
  const reload = debounce(() => {
    if (!stopped) opts.onChange();
  }, RELOAD_DEBOUNCE_MS);

  opts.onStatus("connecting");
  const channel = client
    .channel(`${SYNC_CHANNEL}-${++connections}`)
    .on("postgres_changes", { event: "UPDATE", schema: "public", table: "sync_state" }, () => reload.call())
    .subscribe((status) => {
      if (stopped) return;
      if (status === "SUBSCRIBED") {
        opts.onStatus("live");
        // Anything that changed while we were (re)connecting.
        reload.call();
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
        // supabase-js keeps retrying on its own; tell the user meanwhile.
        opts.onStatus("reconnecting");
      }
    });

  const onFocus = () => reload.call();
  const onVisible = () => {
    if (opts.doc?.isVisible()) reload.call();
  };
  opts.win?.addEventListener("focus", onFocus);
  opts.win?.addEventListener("online", onFocus);
  opts.doc?.addEventListener("visibilitychange", onVisible);

  return {
    async stop() {
      if (stopped) return;
      stopped = true;
      reload.cancel();
      opts.win?.removeEventListener("focus", onFocus);
      opts.win?.removeEventListener("online", onFocus);
      opts.doc?.removeEventListener("visibilitychange", onVisible);
      await client.removeChannel(channel);
      opts.onStatus("off");
    },
  };
}
