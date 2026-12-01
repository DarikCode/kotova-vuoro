import type { Skill } from "@/lib/types";

/**
 * Colour of each kind of visit, from Kotova's own palette (navy, blue, grey)
 * and one mix of blue and green. Shown as the letter badge on a shift pill.
 */
export const SERVICE_BADGE: Record<Skill, string> = {
  basic: "bg-[#213f80] text-white",
  // Not the accent green: green means "covered / OK" on this board.
  windows: "bg-[#54595f] text-white",
  moveout: "bg-[#000c54] text-white",
  deep: "bg-[#418775] text-white",
  pets: "bg-[#213f80] text-white",
};

/** The main service of a visit (pets is an add-on, never the main kind). */
export function mainService(skills: Skill[]): Skill {
  return skills.find((s) => s !== "pets") ?? skills[0] ?? "basic";
}

/** Soft row bands behind each cleaner's lane, cycling through the palette. */
export const ROW_BANDS = [
  "bg-[color-mix(in_srgb,#213f80_9%,transparent)]",
  "bg-[color-mix(in_srgb,#54595f_8%,transparent)]",
  "bg-[color-mix(in_srgb,#000c54_6%,transparent)]",
  "bg-[color-mix(in_srgb,#418775_11%,transparent)]",
];
