/**
 * Live-update connection for the signed-in user, plus its status for the
 * "Live / Reconnecting" badge. Started by session.ts after sign-in.
 */
import { useSyncExternalStore } from "react";
import { remoteStore } from "@/app/appStore";
import { connectLive, type LiveConnection, type LiveStatus } from "@/lib/remote/live";
import { supabase } from "@/lib/remote/client";

let status: LiveStatus = "off";
let connection: LiveConnection | null = null;
const listeners = new Set<() => void>();
const setStatus = (s: LiveStatus) => {
  status = s;
  for (const l of listeners) l();
};

export function startLive(): void {
  if (!supabase || !remoteStore || connection) return;
  connection = connectLive(supabase, {
    onChange: () => void remoteStore?.load(),
    onStatus: setStatus,
    win: window,
    doc: {
      addEventListener: (t, f) => document.addEventListener(t, f),
      removeEventListener: (t, f) => document.removeEventListener(t, f),
      isVisible: () => document.visibilityState === "visible",
    },
  });
}

export async function stopLive(): Promise<void> {
  const c = connection;
  connection = null;
  await c?.stop();
}

export function useLiveStatus(): LiveStatus {
  return useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => status,
    () => status,
  );
}
