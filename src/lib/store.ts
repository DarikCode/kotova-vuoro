/**
 * Demo state store with undo.
 *
 * Framework-agnostic (React binds to it with useSyncExternalStore). Every
 * change goes through `run`, which applies a pure action from logic.ts;
 * because actions return new objects, undo is just a stack of snapshots.
 */
import type { ActionResult } from "@/lib/logic";
import { createDemoData } from "@/lib/seed";
import type { StorageAdapter } from "@/lib/storage/types";
import type { DemoData } from "@/lib/types";

export const MAX_UNDO = 50;

export interface StoreState {
  data: DemoData;
  /** Snapshots before each successful action, newest last. */
  past: DemoData[];
  /** False when the last save failed: changes live only in this tab. */
  persisted: boolean;
}

export interface Store {
  getState(): StoreState;
  subscribe(listener: () => void): () => void;
  /** Applies an action. Only successful actions change state and history. */
  run(action: (data: DemoData) => ActionResult): ActionResult;
  /** Reverts the last successful action. Returns false when there is nothing to undo. */
  undo(): boolean;
  /** Back to the original demo data; clears history and saved data. */
  reset(): void;
}

export function createStore(storage: StorageAdapter, seed: () => DemoData = createDemoData): Store {
  let state: StoreState = { data: storage.load() ?? seed(), past: [], persisted: true };
  const listeners = new Set<() => void>();

  const commit = (next: StoreState) => {
    state = { ...next, persisted: storage.save(next.data) };
    for (const l of listeners) l();
  };

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    run(action) {
      const result = action(state.data);
      if (result.ok) {
        commit({ ...state, data: result.data, past: [...state.past, state.data].slice(-MAX_UNDO) });
      }
      return result;
    },
    undo() {
      const previous = state.past.at(-1);
      if (!previous) return false;
      commit({ ...state, data: previous, past: state.past.slice(0, -1) });
      return true;
    },
    reset() {
      storage.clear();
      commit({ data: seed(), past: [], persisted: true });
    },
  };
}
