import type { StorageAdapter } from "@/engine/storage/types";
import type { DemoData } from "@/engine/types";

/** Bump when the DemoData shape changes; older saves are then ignored. */
export const STORAGE_VERSION = 1;
export const STORAGE_KEY = "vuorokone:data";

interface Envelope {
  version: number;
  data: DemoData;
}

/** The subset of the Web Storage API we use (lets tests pass a fake). */
export type KeyValueStore = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function browserStore(): KeyValueStore | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null; // access itself can throw when site data is blocked
  }
}

/**
 * localStorage adapter. Every access is wrapped in try/catch: private
 * windows, blocked site data or a full quota must never break the demo.
 */
export function localStorageAdapter(store: KeyValueStore | null = browserStore()): StorageAdapter {
  return {
    load() {
      try {
        const raw = store?.getItem(STORAGE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as Partial<Envelope>;
        if (parsed.version !== STORAGE_VERSION || !isDemoData(parsed.data)) return null;
        return parsed.data;
      } catch {
        return null;
      }
    },
    save(data) {
      if (!store) return false;
      try {
        store.setItem(STORAGE_KEY, JSON.stringify({ version: STORAGE_VERSION, data } satisfies Envelope));
        return true;
      } catch {
        return false;
      }
    },
    clear() {
      try {
        store?.removeItem(STORAGE_KEY);
      } catch {
        // nothing to do
      }
    },
  };
}

/** Cheap shape check so a corrupted or foreign value is ignored, not crashed on. */
function isDemoData(value: unknown): value is DemoData {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.date === "string" &&
    typeof v.nowMin === "number" &&
    ["cleaners", "customers", "visits", "districts", "absences", "log", "outbox"].every((k) => Array.isArray(v[k])) &&
    typeof v.travel === "object" &&
    v.travel !== null
  );
}
