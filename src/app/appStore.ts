import { useSyncExternalStore } from "react";
import { createRemoteStore } from "@/lib/remote/remoteStore";
import { supabase } from "@/lib/remote/client";
import { createStore, type Store, type StoreState } from "@/lib/store";
import { localStorageAdapter } from "@/lib/storage/local";

/** Supabase store when configured, otherwise the local (browser storage) store. */
export const remoteStore = supabase ? createRemoteStore(supabase) : null;
export const appStore: Store = remoteStore ?? createStore(localStorageAdapter());

export function useAppState(): StoreState {
  return useSyncExternalStore(appStore.subscribe, appStore.getState, appStore.getState);
}
