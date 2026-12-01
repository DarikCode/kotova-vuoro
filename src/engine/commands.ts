/**
 * Every change the UI can make, as plain data. A command can be applied
 * locally (applyCommand, pure) or sent to the server (remote store), so
 * both modes share one code path in the UI.
 */
import {
  acceptOffer,
  approveOverride,
  assignVisit,
  checkIn,
  checkOut,
  createOffers,
  declineOffer,
  expireOffers,
  rejectOverride,
  resolveEscalation,
  withdrawOffers,
  type EscalationOutcome,
  escalateVisit,
  moveToAnotherDay,
  reportSick,
  shiftVisit,
  type ActionResult,
} from "@/engine/logic";
import type { DemoData, Lang } from "@/engine/types";

export type Command =
  | { type: "reportSick"; cleanerId: string; reason?: string }
  | { type: "assign"; visitId: string; cleanerId: string; overrideReason?: string; lang: Lang }
  | { type: "shift"; visitId: string; startMin: number; lang: Lang }
  | { type: "moveDay"; visitId: string; lang: Lang }
  | { type: "escalate"; visitId: string; note?: string }
  | { type: "checkIn"; visitId: string; cleanerId: string }
  | { type: "checkOut"; visitId: string; cleanerId: string }
  | { type: "offer"; visitId: string; cleanerIds: string[]; lang: Lang }
  | { type: "acceptOffer"; offerId: string; cleanerId: string }
  | { type: "declineOffer"; offerId: string; cleanerId: string }
  | { type: "withdrawOffers"; visitId: string }
  /** Housekeeping, not an undoable action: marks offers whose time is up. */
  | { type: "expireOffers" }
  | { type: "approveOverride"; visitId: string }
  | { type: "rejectOverride"; visitId: string; lang: Lang }
  | { type: "resolveEscalation"; visitId: string; outcome: EscalationOutcome; lang: Lang };

/** `nowMs` is real time, used only for offer expiry (the demo clock stands still). */
export function applyCommand(data: DemoData, cmd: Command, nowMs: number = Date.now()): ActionResult {
  switch (cmd.type) {
    case "reportSick":
      return reportSick(data, cmd.cleanerId, cmd.reason);
    case "assign":
      return assignVisit(data, cmd.visitId, cmd.cleanerId, {
        lang: cmd.lang,
        ...(cmd.overrideReason ? { overrideReason: cmd.overrideReason } : {}),
      });
    case "shift":
      return shiftVisit(data, cmd.visitId, cmd.startMin, { lang: cmd.lang });
    case "moveDay":
      return moveToAnotherDay(data, cmd.visitId, { lang: cmd.lang });
    case "escalate":
      return escalateVisit(data, cmd.visitId, cmd.note);
    case "checkIn":
      return checkIn(data, cmd.visitId, cmd.cleanerId);
    case "checkOut":
      return checkOut(data, cmd.visitId, cmd.cleanerId);
    case "offer":
      return createOffers(data, cmd.visitId, cmd.cleanerIds, { lang: cmd.lang, nowMs });
    case "acceptOffer":
      return acceptOffer(data, cmd.offerId, cmd.cleanerId, nowMs);
    case "declineOffer":
      return declineOffer(data, cmd.offerId, cmd.cleanerId, nowMs);
    case "withdrawOffers":
      return withdrawOffers(data, cmd.visitId);
    case "expireOffers":
      return expireOffers(data, nowMs);
    case "approveOverride":
      return approveOverride(data, cmd.visitId);
    case "rejectOverride":
      return rejectOverride(data, cmd.visitId, { lang: cmd.lang });
    case "resolveEscalation":
      return resolveEscalation(data, cmd.visitId, cmd.outcome, { lang: cmd.lang });
  }
}
