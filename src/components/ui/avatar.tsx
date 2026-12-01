import { cn } from "@/lib/utils";
import { initials } from "@/lib/people";

/** Profile photo when there is one, otherwise initials on a soft blue circle. */
export function Avatar({ name, src, size = 36, className }: { name: string; src?: string | null; size?: number; className?: string }) {
  const style = { width: size, height: size, fontSize: Math.round(size * 0.38) };
  if (src) {
    return <img src={src} alt="" style={style} className={cn("shrink-0 rounded-full object-cover", className)} />;
  }
  return (
    <span
      aria-hidden="true"
      style={style}
      className={cn("inline-flex shrink-0 items-center justify-center rounded-full bg-accent-soft font-semibold text-accent", className)}
    >
      {initials(name)}
    </span>
  );
}
