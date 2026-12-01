import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { connectLive, debounce, READY_FALLBACK_MS, RELOAD_DEBOUNCE_MS, SYNC_CHANNEL, type LiveStatus } from "@/lib/remote/live";

/** Stand-in for the Supabase client's channel API, driven by the test. */
function fakeRealtime() {
  const handlers = new Map<string, (payload?: unknown) => void>();
  let onSubscribe: ((status: string) => void) | undefined;
  const subscriptions: { channel: string; filter: unknown }[] = [];
  let removed = 0;
  const channel = {
    on(type: string, filter: unknown, cb: (payload?: unknown) => void) {
      subscriptions.push({ channel: "", filter });
      handlers.set(type, cb);
      return channel;
    },
    subscribe(cb: (status: string) => void) {
      onSubscribe = cb;
      return channel;
    },
  };
  const client = {
    channel(name: string) {
      subscriptions.push({ channel: name, filter: null });
      return channel;
    },
    async removeChannel() {
      removed++;
      return "ok";
    },
  } as unknown as SupabaseClient;
  return {
    client,
    subscriptions,
    event: () => handlers.get("postgres_changes")?.(),
    status: (s: string) => onSubscribe?.(s),
    /** Realtime's own message once database changes really flow. */
    ready: (payload: unknown = { extension: "postgres_changes", status: "ok", message: "Subscribed to PostgreSQL" }) =>
      handlers.get("system")?.(payload),
    removed: () => removed,
  };
}

/** window / document stand-in. */
function fakeEvents() {
  const handlers = new Map<string, Set<() => void>>();
  let visible = true;
  return {
    addEventListener: (t: string, f: () => void) => void (handlers.get(t) ?? handlers.set(t, new Set()).get(t)!).add(f),
    removeEventListener: (t: string, f: () => void) => void handlers.get(t)?.delete(f),
    fire: (t: string) => handlers.get(t)?.forEach((f) => f()),
    count: () => [...handlers.values()].reduce((n, s) => n + s.size, 0),
    isVisible: () => visible,
    setVisible: (v: boolean) => void (visible = v),
  };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("debounce", () => {
  it("runs once after a burst", () => {
    const fn = vi.fn();
    const d = debounce(fn, 100);
    d.call();
    d.call();
    vi.advanceTimersByTime(99);
    d.call();
    vi.advanceTimersByTime(100);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("cancel stops a pending call", () => {
    const fn = vi.fn();
    const d = debounce(fn, 100);
    d.call();
    d.cancel();
    vi.advanceTimersByTime(500);
    expect(fn).not.toHaveBeenCalled();
  });
});

describe("connectLive", () => {
  function setup() {
    const rt = fakeRealtime();
    const win = fakeEvents();
    const doc = fakeEvents();
    const statuses: LiveStatus[] = [];
    const onChange = vi.fn();
    const conn = connectLive(rt.client, { onChange, onStatus: (s) => statuses.push(s), win, doc });
    return { rt, win, doc, statuses, onChange, conn };
  }

  it("listens to the sync counter row only", () => {
    const { rt } = setup();
    expect(rt.subscriptions).toEqual([
      { channel: expect.stringMatching(new RegExp(`^${SYNC_CHANNEL}-\\d+$`)), filter: null },
      { channel: "", filter: {} }, // Realtime's system messages
      { channel: "", filter: { event: "UPDATE", schema: "public", table: "sync_state" } },
    ]);
  });

  it("each connection gets its own channel (a closing one is never reused)", () => {
    const a = setup().rt.subscriptions[0]!.channel;
    const b = setup().rt.subscriptions[0]!.channel;
    expect(a).not.toBe(b);
  });

  it("goes live only when Realtime confirms database changes flow, and reloads for anything missed", () => {
    const { rt, statuses, onChange } = setup();
    expect(statuses).toEqual(["connecting"]);
    rt.status("SUBSCRIBED");
    expect(statuses).toEqual(["connecting"]); // joined, but changes may not flow yet
    rt.ready({ extension: "presence", status: "ok" });
    rt.ready({ extension: "postgres_changes", status: "error" });
    expect(statuses).toEqual(["connecting"]);
    rt.ready();
    expect(statuses).toEqual(["connecting", "live"]);
    vi.advanceTimersByTime(RELOAD_DEBOUNCE_MS);
    expect(onChange).toHaveBeenCalledTimes(1); // the two reload reasons came together
    rt.ready(); // a repeat changes nothing
    vi.advanceTimersByTime(READY_FALLBACK_MS);
    expect(statuses).toEqual(["connecting", "live"]);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("a slow server: reloads on join, then again once changes flow", () => {
    const { rt, statuses, onChange } = setup();
    rt.status("SUBSCRIBED");
    vi.advanceTimersByTime(RELOAD_DEBOUNCE_MS);
    expect(onChange).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(2000);
    rt.ready();
    vi.advanceTimersByTime(RELOAD_DEBOUNCE_MS);
    expect(statuses.at(-1)).toBe("live");
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it("a server that never confirms is trusted after a while", () => {
    const { rt, statuses } = setup();
    rt.status("SUBSCRIBED");
    vi.advanceTimersByTime(READY_FALLBACK_MS - 1);
    expect(statuses).toEqual(["connecting"]);
    vi.advanceTimersByTime(1);
    expect(statuses).toEqual(["connecting", "live"]);
  });

  it("a burst of change events becomes one reload", () => {
    const { rt, onChange } = setup();
    rt.event();
    rt.event();
    rt.event();
    vi.advanceTimersByTime(RELOAD_DEBOUNCE_MS);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("shows reconnecting when the connection drops, and catches up when it is back", () => {
    const { rt, statuses, onChange } = setup();
    rt.status("SUBSCRIBED");
    rt.ready();
    vi.advanceTimersByTime(RELOAD_DEBOUNCE_MS);
    for (const s of ["CHANNEL_ERROR", "TIMED_OUT", "CLOSED"]) {
      rt.status(s);
      expect(statuses.at(-1)).toBe("reconnecting");
    }
    rt.status("SUBSCRIBED");
    rt.ready();
    vi.advanceTimersByTime(RELOAD_DEBOUNCE_MS);
    expect(statuses.at(-1)).toBe("live");
    expect(onChange).toHaveBeenCalledTimes(2);
    // A drop while waiting for the confirmation cancels the fallback.
    rt.status("CLOSED");
    rt.status("SUBSCRIBED");
    rt.status("TIMED_OUT");
    vi.advanceTimersByTime(READY_FALLBACK_MS);
    expect(statuses.at(-1)).toBe("reconnecting");
  });

  it("reloads on focus, back online, and when the tab becomes visible again", () => {
    const { win, doc, onChange } = setup();
    win.fire("focus");
    vi.advanceTimersByTime(RELOAD_DEBOUNCE_MS);
    win.fire("online");
    vi.advanceTimersByTime(RELOAD_DEBOUNCE_MS);
    doc.setVisible(false);
    doc.fire("visibilitychange");
    vi.advanceTimersByTime(RELOAD_DEBOUNCE_MS);
    doc.setVisible(true);
    doc.fire("visibilitychange");
    vi.advanceTimersByTime(RELOAD_DEBOUNCE_MS);
    expect(onChange).toHaveBeenCalledTimes(3);
  });

  it("stop() unsubscribes, removes listeners and ignores late events", async () => {
    const { rt, win, doc, statuses, onChange, conn } = setup();
    rt.event(); // pending reload at stop time
    rt.status("SUBSCRIBED"); // and a pending fallback
    await conn.stop();
    await conn.stop(); // twice is harmless
    rt.status("SUBSCRIBED");
    rt.ready();
    rt.event();
    vi.advanceTimersByTime(READY_FALLBACK_MS * 2);
    expect(onChange).not.toHaveBeenCalled();
    expect(rt.removed()).toBe(1);
    expect(win.count() + doc.count()).toBe(0);
    expect(statuses.at(-1)).toBe("off");
  });

  it("works without window/document (tests, server)", () => {
    const rt = fakeRealtime();
    const onChange = vi.fn();
    connectLive(rt.client, { onChange, onStatus: () => {} });
    rt.event();
    vi.advanceTimersByTime(RELOAD_DEBOUNCE_MS);
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});
