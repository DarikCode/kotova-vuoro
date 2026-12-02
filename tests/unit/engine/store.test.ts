import { describe, expect, it } from "vitest";
import { summary } from "@/engine/logic";
import { createDemoData } from "@/engine/seed";
import { createStore, MAX_UNDO } from "@/engine/store";
import { localStorageAdapter, STORAGE_KEY, STORAGE_VERSION, type KeyValueStore } from "@/engine/storage/local";
import { memoryStorage } from "@/engine/storage/types";

/** In-memory stand-in for window.localStorage. */
function fakeLocalStorage(): KeyValueStore & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
  };
}

/** A storage that throws on every call, like Safari private mode or blocked site data. */
const throwingStorage: KeyValueStore = {
  getItem: () => {
    throw new Error("SecurityError");
  },
  setItem: () => {
    throw new Error("QuotaExceededError");
  },
  removeItem: () => {
    throw new Error("SecurityError");
  },
};

describe("store", () => {
  it("starts from the seed when nothing is saved", async () => {
    const store = createStore(memoryStorage());
    expect(store.getState().data).toEqual(createDemoData());
    expect(store.past()).toEqual([]);
  });

  it("applies successful actions, records history and notifies listeners", async () => {
    const store = createStore(memoryStorage());
    let calls = 0;
    store.subscribe(() => calls++);
    const result = await store.dispatch({ type: "reportSick", cleanerId: "c-aino" });
    expect(result.ok).toBe(true);
    expect(summary(store.getState().data).uncovered).toBe(4);
    expect(store.past()).toHaveLength(1);
    expect(calls).toBe(1);
  });

  it("ignores failed actions: no state change, no history, no notification", async () => {
    const store = createStore(memoryStorage());
    let calls = 0;
    store.subscribe(() => calls++);
    const before = store.getState();
    const result = await store.dispatch({ type: "assign", visitId: "v-01", cleanerId: "c-mikko", lang: "fi" }); // v-01 is not uncovered
    expect(result.ok).toBe(false);
    expect(store.getState()).toBe(before);
    expect(calls).toBe(0);
  });

  it("undo restores the exact previous state, step by step", async () => {
    const store = createStore(memoryStorage());
    const s0 = store.getState().data;
    await store.dispatch({ type: "reportSick", cleanerId: "c-aino" });
    const s1 = store.getState().data;
    await store.dispatch({ type: "assign", visitId: "v-01", cleanerId: "c-mikko", lang: "fi" });

    expect(await store.undo()).toBe(true);
    expect(store.getState().data).toEqual(s1);
    expect(await store.undo()).toBe(true);
    expect(store.getState().data).toEqual(s0);
    expect(await store.undo()).toBe(false);
  });

  it(`keeps at most ${MAX_UNDO} undo steps`, async () => {
    const store = createStore(memoryStorage());
    await store.dispatch({ type: "reportSick", cleanerId: "c-aino" });
    for (let i = 0; i < MAX_UNDO + 10; i++) await store.dispatch({ type: "reportSick", cleanerId: "c-aino" }); // duplicate = log only
    expect(store.past()).toHaveLength(MAX_UNDO);
  });

  it("unsubscribe stops notifications", async () => {
    const store = createStore(memoryStorage());
    let calls = 0;
    const off = store.subscribe(() => calls++);
    off();
    await store.dispatch({ type: "reportSick", cleanerId: "c-aino" });
    expect(calls).toBe(0);
  });

  it("reset returns to the seed and clears history and saved data", async () => {
    const storage = memoryStorage();
    const store = createStore(storage);
    await store.dispatch({ type: "reportSick", cleanerId: "c-aino" });
    await store.reset();
    expect(store.getState().data).toEqual(createDemoData());
    expect(store.past()).toEqual([]);
    expect(createStore(storage).getState().data).toEqual(createDemoData());
  });

  it("survives a reload: a new store loads the saved data", async () => {
    const storage = memoryStorage();
    await createStore(storage).dispatch({ type: "reportSick", cleanerId: "c-aino" });
    const reloaded = createStore(storage);
    expect(summary(reloaded.getState().data).uncovered).toBe(4);
    expect(reloaded.past()).toEqual([]); // undo history is per tab
    expect(reloaded.getState().canUndo).toBe(false);
  });

  it("keeps working in memory when saving fails, and says so", async () => {
    const store = createStore(localStorageAdapter(throwingStorage));
    expect(store.getState().data).toEqual(createDemoData());
    const result = await store.dispatch({ type: "reportSick", cleanerId: "c-aino" });
    expect(result.ok).toBe(true);
    expect(store.getState().persisted).toBe(false);
    expect(summary(store.getState().data).uncovered).toBe(4);
    expect(await store.undo()).toBe(true);
  });
});

describe("memory storage", () => {
  it("can start with data and returns independent copies", async () => {
    const storage = memoryStorage(createDemoData());
    const a = storage.load()!;
    a.visits = [];
    expect(storage.load()!.visits).toHaveLength(16);
  });
});

describe("localStorage adapter", () => {
  it("round-trips the data under a versioned key", async () => {
    const ls = fakeLocalStorage();
    const adapter = localStorageAdapter(ls);
    const data = createDemoData();
    expect(adapter.save(data)).toBe(true);
    expect(JSON.parse(ls.map.get(STORAGE_KEY)!).version).toBe(STORAGE_VERSION);
    expect(adapter.load()).toEqual(data);
    adapter.clear();
    expect(adapter.load()).toBeNull();
  });

  it("ignores saves from another version", async () => {
    const ls = fakeLocalStorage();
    ls.setItem(STORAGE_KEY, JSON.stringify({ version: STORAGE_VERSION + 1, data: createDemoData() }));
    expect(localStorageAdapter(ls).load()).toBeNull();
  });

  it.each([
    ["broken JSON", "{not json"],
    ["wrong shape", JSON.stringify({ version: STORAGE_VERSION, data: { visits: "nope" } })],
    ["null data", JSON.stringify({ version: STORAGE_VERSION, data: null })],
  ])("ignores %s instead of crashing", (_name, raw) => {
    const ls = fakeLocalStorage();
    ls.setItem(STORAGE_KEY, raw);
    expect(localStorageAdapter(ls).load()).toBeNull();
  });

  it("never throws when the browser blocks storage", async () => {
    const adapter = localStorageAdapter(throwingStorage);
    expect(adapter.load()).toBeNull();
    expect(adapter.save(createDemoData())).toBe(false);
    expect(() => adapter.clear()).not.toThrow();
  });

  it("works with no storage at all", async () => {
    const adapter = localStorageAdapter(null);
    expect(adapter.load()).toBeNull();
    expect(adapter.save(createDemoData())).toBe(false);
  });
});
