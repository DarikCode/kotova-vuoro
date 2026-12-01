import { cn } from "@/lib/utils";

/**
 * Initials in a tinted circle. The tint is fixed per person, so
 * the same person looks the same on every screen. Keyed by name (unique in the demo).
 */
// Tints of Kotova's navy, blue, green and grey only.
const TINTS = [
  "bg-[#e3e8f5] text-[#000c54]",
  "bg-[#e1e8f4] text-[#213f80]",
  "bg-[#dff4e2] text-[#1f6a2c]",
  "bg-[#ebecee] text-[#3d4146]",
  "bg-[#dcece7] text-[#2c5f52]",
  "bg-[#e9edf7] text-[#213f80]",
];

function hash(s: string): number {
  let h = 0;
  for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? (parts.at(-1)?.[0] ?? "") : "")).toUpperCase();
}

export function Avatar({ name, size = "md", muted = false }: { id?: string; name: string; size?: "sm" | "md"; muted?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-grid shrink-0 place-items-center rounded-full font-display font-bold tracking-tight select-none",
        size === "sm" ? "size-6 text-[10px]" : "size-8 text-xs",
        muted ? "bg-surface-2 text-muted" : TINTS[hash(name) % TINTS.length],
      )}
    >
      {initials(name)}
    </span>
  );
}
