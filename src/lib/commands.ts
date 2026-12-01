/**
 * Every change the UI can make, as plain data. A command can be applied
 * locally (applyCommand, pure) or sent to the server (remote store), so
 * both modes share one code path in the UI.
 */
import {
  assignVisit,
  checkIn,
  checkOut,
  escalateVisit,
  moveToAnotherDay,
  reportSick,
  shiftVisit,
  type ActionResult,
} from "@/lib/logic";
import type { DemoData, Lang } from "@/lib/types";

export type Command =
  | { type: "reportSick"; cleanerId: string; reason?: string }
  | { type: "assign"; visitId: string; cleanerId: string; overrideReason?: string; lang: Lang }
  | { type: "shift"; visitId: string; startMin: number; lang: Lang }
  | { type: "moveDay"; visitId: string; lang: Lang }
  | { type: "escalate"; visitId: string; note?: string }
  | { type: "checkIn"; visitId: string; cleanerId: string }
  | { type: "checkOut"; visitId: string; cleanerId: string };

export function applyCommand(data: DemoData, cmd: Command): ActionResult {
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
  }
}
