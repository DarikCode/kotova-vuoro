/**
 * View helpers for offers ("Tarjoa 3 parhaalle"). Pure; real time is passed in.
 */
import { visitView, type VisitView } from "@/engine/board";
import { isOfferOpen } from "@/engine/logic";
import type { DemoData, Offer } from "@/engine/types";

export interface VisitOffers {
  /** The latest round of offers for the visit (empty if never offered). */
  round: Offer[];
  /** Still waiting for an answer. */
  open: Offer[];
  /** Real time (ms) when the open offers expire, or null. */
  expiresAtMs: number | null;
  /** How the latest round ended without a taker, if it did. */
  outcome: "expired" | "allDeclined" | null;
}

/** Offers sent together share one expiry time: that is a "round". */
export function visitOffers(data: DemoData, visitId: string, nowMs: number): VisitOffers {
  const all = data.offers.filter((o) => o.visitId === visitId);
  const last = all.at(-1);
  const round = last ? all.filter((o) => o.expiresAt === last.expiresAt) : [];
  const open = round.filter((o) => isOfferOpen(o, nowMs));

  // Only a round that ended with nobody taking it has an outcome to show.
  let outcome: VisitOffers["outcome"] = null;
  const settled = round.some((o) => o.status === "accepted" || o.status === "filled" || o.status === "withdrawn");
  if (round.length > 0 && open.length === 0 && !settled) {
    outcome = round.every((o) => o.status === "declined") ? "allDeclined" : "expired";
  }
  return { round, open, expiresAtMs: open.length > 0 ? Date.parse(open[0]!.expiresAt) : null, outcome };
}

/** Whole minutes left (0 = under a minute). */
export function minutesLeft(expiresAtMs: number, nowMs: number): number {
  return Math.max(0, Math.floor((expiresAtMs - nowMs) / 60_000));
}

export interface MyOffer {
  offer: Offer;
  view: VisitView;
}

/** A cleaner's offers that she can still answer, earliest visit first. */
export function openOffersFor(data: DemoData, cleanerId: string, nowMs: number): MyOffer[] {
  return data.offers
    .filter((o) => o.cleanerId === cleanerId && isOfferOpen(o, nowMs))
    .flatMap((offer) => {
      const visit = data.visits.find((v) => v.id === offer.visitId);
      return visit ? [{ offer, view: visitView(data, visit) }] : [];
    })
    .sort((a, b) => a.view.visit.startMin - b.view.visit.startMin);
}

/**
 * When the next offer runs out (ms), so a screen can expire it right then.
 * Offers already past their time count as "now".
 */
export function nextOfferExpiry(data: DemoData, nowMs: number): number | null {
  const times = data.offers.filter((o) => o.status === "open").map((o) => Date.parse(o.expiresAt));
  if (times.length === 0) return null;
  return Math.max(nowMs, Math.min(...times));
}
