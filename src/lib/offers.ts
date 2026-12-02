/**
 * Offers: a visit nobody has is offered to up to three cleaners who fit; the
 * first to accept gets it (the database decides who was first).
 */

export const OFFER_MINUTES = 15;
export const MAX_OFFERS = 3;

export type StoredOfferStatus = "open" | "accepted" | "declined" | "filled" | "withdrawn";
/** What an offer means now: an open offer past its time has expired. */
export type OfferStatus = StoredOfferStatus | "expired";

export interface OfferLike {
  status: StoredOfferStatus;
  expiresAt: Date;
}

export function offerStatus(o: OfferLike, now: Date): OfferStatus {
  return o.status === "open" && o.expiresAt.getTime() <= now.getTime() ? "expired" : o.status;
}

/** Whole minutes left to answer, never below zero. */
export function minutesLeft(expiresAt: Date, now: Date): number {
  return Math.max(0, Math.ceil((expiresAt.getTime() - now.getTime()) / 60_000));
}

export interface OfferRound {
  /** Still waiting for an answer. */
  open: number;
  /** Everyone answered no or let it expire. */
  allSaidNo: boolean;
  /** Minutes left on the offer that closes last. */
  minutesLeft: number;
}

/** A summary of the offers sent for one visit, or null if none were sent. */
export function offerRound(offers: OfferLike[], now: Date): OfferRound | null {
  if (offers.length === 0) return null;
  const statuses = offers.map((o) => offerStatus(o, now));
  const open = offers.filter((_, i) => statuses[i] === "open");
  return {
    open: open.length,
    allSaidNo: statuses.every((s) => s === "declined" || s === "expired"),
    minutesLeft: open.length ? Math.max(...open.map((o) => minutesLeft(o.expiresAt, now))) : 0,
  };
}

/** The cleaners preselected for an offer: the best few who fit. */
export const defaultPicks = (eligibleIds: string[], max = MAX_OFFERS): string[] => eligibleIds.slice(0, max);

export type AcceptResult = "accepted" | "taken" | "expired" | "unfit";
