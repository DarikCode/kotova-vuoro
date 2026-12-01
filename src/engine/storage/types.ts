import type { DemoData } from "@/engine/types";

/**
 * Where the demo state is kept between page loads.
 * Step 4: browser localStorage. Step 8 adds a Supabase adapter with the
 * same interface, and local storage stays as the offline fallback.
 */
export interface StorageAdapter {
  /** Saved data, or null when nothing (valid) is saved. Never throws. */
  load(): DemoData | null;
  /** Returns false when saving failed (private mode, full, blocked). Never throws. */
  save(data: DemoData): boolean;
  clear(): void;
}

/** Keeps data only in memory: used in tests and when browser storage is blocked. */
export function memoryStorage(initial: DemoData | null = null): StorageAdapter {
  let saved = initial ? structuredClone(initial) : null;
  return {
    load: () => (saved ? structuredClone(saved) : null),
    save: (data) => {
      saved = structuredClone(data);
      return true;
    },
    clear: () => {
      saved = null;
    },
  };
}
