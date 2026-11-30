import { useSyncExternalStore } from "react";
import { createStore, type StoreState } from "@/lib/store";
import { localStorageAdapter } from "@/lib/storage/local";

/** The single demo store for this browser tab (local mode). */
export const appStore = createStore(localStorageAdapter());

export function useAppState(): StoreState {
  return useSyncExternalStore(appStore.subscribe, appStore.getState, appStore.getState);
}
