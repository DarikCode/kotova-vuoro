import { describe, expect, it } from "vitest";
import { assignVisit, reportSick, summary } from "@/lib/logic";
import { createDemoData } from "@/lib/seed";
import { createStore, MAX_UNDO } from "@/lib/store";
import { localStorageAdapter, STORAGE_KEY, STORAGE_VERSION, type KeyValueStore } from "@/lib/storage/local";
import { memoryStorage } from "@/lib/storage/types";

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
  it("starts from the seed when nothing is saved", () => {
    const store = createStore(memoryStorage());
    expect(store.getState().data).toEqual(createDemoData());
    expect(store.getState().past).toEqual([]);
  });

  it("applies successful actions, records history and notifies listeners", () => {
    const store = createStore(memoryStorage());
    let calls = 0;
    store.subscribe(() => calls++);
    const result = store.run((d) => reportSick(d, "c-aino"));
    expect(result.ok).toBe(true);
    expect(summary(store.getState().data).uncovered).toBe(4);
    expect(store.getState().past).toHaveLength(1);
    expect(calls).toBe(1);
  });

  it("ignores failed actions: no state change, no history, no notification", () => {
    const store = createStore(memoryStorage());
    let calls = 0;
    store.subscribe(() => calls++);
    const before = store.getState();
    const result = store.run((d) => assignVisit(d, "v-01", "c-mikko")); // v-01 is not uncovered
    expect(result.ok).toBe(false);
    expect(store.getState()).toBe(before);
    expect(calls).toBe(0);
  });

  it("undo restores the exact previous state, step by step", () => {
    const store = createStore(memoryStorage());
    const s0 = store.getState().data;
    store.run((d) => reportSick(d, "c-aino"));
    const s1 = store.getState().data;
    store.run((d) => assignVisit(d, "v-01", "c-mikko"));

    expect(store.undo()).toBe(true);
    expect(store.getState().data).toEqual(s1);
    expect(store.undo()).toBe(true);
    expect(store.getState().data).toEqual(s0);
    expect(store.undo()).toBe(false);
  });

  it(`keeps at most ${MAX_UNDO} undo steps`, () => {
    const store = createStore(memoryStorage());
    store.run((d) => reportSick(d, "c-aino"));
    for (let i = 0; i < MAX_UNDO + 10; i++) store.run((d) => reportSick(d, "c-aino")); // duplicate = log only
    expect(store.getState().past).toHaveLength(MAX_UNDO);
  });

  it("unsubscribe stops notifications", () => {
    const store = createStore(memoryStorage());
    let calls = 0;
    const off = store.subscribe(() => calls++);
    off();
    store.run((d) => reportSick(d, "c-aino"));
    expect(calls).toBe(0);
  });

  it("reset returns to the seed and clears history and saved data", () => {
    const storage = memoryStorage();
    const store = createStore(storage);
    store.run((d) => reportSick(d, "c-aino"));
    store.reset();
    expect(store.getState().data).toEqual(createDemoData());
    expect(store.getState().past).toEqual([]);
    expect(createStore(storage).getState().data).toEqual(createDemoData());
  });

  it("survives a reload: a new store loads the saved data", () => {
    const storage = memoryStorage();
    createStore(storage).run((d) => reportSick(d, "c-aino"));
    const reloaded = createStore(storage);
    expect(summary(reloaded.getState().data).uncovered).toBe(4);
    expect(reloaded.getState().past).toEqual([]); // undo history is per tab
  });

  it("keeps working in memory when saving fails, and says so", () => {
    const store = createStore(localStorageAdapter(throwingStorage));
    expect(store.getState().data).toEqual(createDemoData());
    const result = store.run((d) => reportSick(d, "c-aino"));
    expect(result.ok).toBe(true);
    expect(store.getState().persisted).toBe(false);
    expect(summary(store.getState().data).uncovered).toBe(4);
    expect(store.undo()).toBe(true);
  });
});

describe("memory storage", () => {
  it("can start with data and returns independent copies", () => {
    const storage = memoryStorage(createDemoData());
    const a = storage.load()!;
    a.visits = [];
    expect(storage.load()!.visits).toHaveLength(16);
  });
});

describe("localStorage adapter", () => {
  it("round-trips the data under a versioned key", () => {
    const ls = fakeLocalStorage();
    const adapter = localStorageAdapter(ls);
    const data = createDemoData();
    expect(adapter.save(data)).toBe(true);
    expect(JSON.parse(ls.map.get(STORAGE_KEY)!).version).toBe(STORAGE_VERSION);
    expect(adapter.load()).toEqual(data);
    adapter.clear();
    expect(adapter.load()).toBeNull();
  });

  it("ignores saves from another version", () => {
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

  it("never throws when the browser blocks storage", () => {
    const adapter = localStorageAdapter(throwingStorage);
    expect(adapter.load()).toBeNull();
    expect(adapter.save(createDemoData())).toBe(false);
    expect(() => adapter.clear()).not.toThrow();
  });

  it("works with no storage at all", () => {
    const adapter = localStorageAdapter(null);
    expect(adapter.load()).toBeNull();
    expect(adapter.save(createDemoData())).toBe(false);
  });
});
