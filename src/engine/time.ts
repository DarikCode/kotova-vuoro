import type { DistrictId, TravelMatrix, Visit } from "@/engine/types";

/** 465 -> "07:45". Negative values wrap to the previous day. */
export function formatTime(min: number): string {
  const m = ((min % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** "07:45" -> 465 */
export function parseTime(hhmm: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(hhmm);
  if (!match) throw new Error(`invalid time: ${hhmm}`);
  return Number(match[1]) * 60 + Number(match[2]);
}

export function visitEnd(v: Pick<Visit, "startMin" | "durationMin">): number {
  return v.startMin + v.durationMin;
}

export function travelMinutes(travel: TravelMatrix, from: DistrictId, to: DistrictId): number {
  return travel[from][to];
}

/**
 * True when one cleaner cannot do both visits: they overlap in time, or the
 * gap between them is shorter than the travel time between the districts.
 */
export function conflictsWithTravel(
  travel: TravelMatrix,
  a: Pick<Visit, "startMin" | "durationMin" | "district">,
  b: Pick<Visit, "startMin" | "durationMin" | "district">,
): boolean {
  const [first, second] = a.startMin <= b.startMin ? [a, b] : [b, a];
  return visitEnd(first) + travelMinutes(travel, first.district, second.district) > second.startMin;
}
