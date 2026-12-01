/** App's own wordmark (text only). Deliberately not Kotova's logo. */
export function Wordmark() {
  return (
    <span className="inline-flex items-baseline gap-2 font-display text-[19px] font-extrabold tracking-[-0.01em]">
      Vuorokone{" "}
      <span className="rounded-sm border border-white/25 px-1.5 py-px font-sans text-[10px] font-medium tracking-[0.06em] text-white/75 uppercase">
        Demo
      </span>
    </span>
  );
}
