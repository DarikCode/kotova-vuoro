import { useEffect, useState } from "react";
import { appStore } from "@/app/appStore";
import { nextOfferExpiry } from "@/lib/offers";
import type { DemoData } from "@/lib/types";

/** Real time, refreshed every `ms` (for offer countdowns). */
export function useNow(ms = 10_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), ms);
    return () => window.clearInterval(id);
  }, [ms]);
  return now;
}

/**
 * When the next open offer runs out, mark it expired (locally, or via
 * expire_offers() on the server; a database job does it every minute too).
 * If the server still shows it open (clocks differ a little), wait 5 s
 * before asking again instead of hammering it.
 */
export function useOfferExpiry(data: DemoData, enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return;
    const now = Date.now();
    const at = nextOfferExpiry(data, now);
    if (at === null) return;
    const delay = at > now ? at - now + 500 : 5_000;
    const id = window.setTimeout(() => void appStore.dispatch({ type: "expireOffers" }), delay);
    return () => window.clearTimeout(id);
  }, [data, enabled]);
}
