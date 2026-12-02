/**
 * Demo state store.
 *
 * One interface, two implementations:
 *  - createStore (this file): local mode. Applies commands with the pure
 *    logic and keeps undo snapshots in memory; saves to browser storage.
 *  - createRemoteStore (src/lib/remote/remoteStore.ts): Supabase mode.
 *
 * React binds to either with useSyncExternalStore.
 */
import { applyCommand, type Command } from "@/engine/commands";
import type { ActionResult } from "@/engine/logic";
import { createDemoData } from "@/engine/seed";
import type { StorageAdapter } from "@/engine/storage/types";
import type { DemoData } from "@/engine/types";

export const MAX_UNDO = 50;

export interface StoreState {
  data: DemoData;
  canUndo: boolean;
  /** False when changes can't be saved (blocked browser storage). */
  persisted: boolean;
  mode: "local" | "remote";
  status: "loading" | "ready" | "error";
}

export interface Store {
  getState(): StoreState;
  subscribe(listener: () => void): () => void;
  /** Applies a command. Only successful commands change state and history. */
  dispatch(cmd: Command): Promise<ActionResult>;
  /** Reverts the last successful command. Resolves false when there is nothing to undo. */
  undo(): Promise<boolean>;
  /** Back to the original demo day. */
  reset(): Promise<void>;
}

/** Local mode, with in-memory undo history. `past` is exposed for tests. */
export interface LocalStore extends Store {
  past(): DemoData[];
}

export function createStore(storage: StorageAdapter, seed: () => DemoData = createDemoData): LocalStore {
  let past: DemoData[] = [];
  let state: StoreState = {
    data: storage.load() ?? seed(),
    canUndo: false,
    persisted: true,
    mode: "local",
    status: "ready",
  };
  const listeners = new Set<() => void>();

  const commit = (data: DemoData, nextPast: DemoData[]) => {
    past = nextPast;
    state = { ...state, data, canUndo: past.length > 0, persisted: storage.save(data) };
    for (const l of listeners) l();
  };

  return {
    getState: () => state,
    past: () => past,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async dispatch(cmd) {
      const result = applyCommand(state.data, cmd);
      // Offer expiry is housekeeping, not something to undo (same as the server).
      if (result.ok) commit(result.data, cmd.type === "expireOffers" ? past : [...past, state.data].slice(-MAX_UNDO));
      return result;
    },
    async undo() {
      const previous = past.at(-1);
      if (!previous) return false;
      commit(previous, past.slice(0, -1));
      return true;
    },
    async reset() {
      storage.clear();
      commit(seed(), []);
    },
  };
}
