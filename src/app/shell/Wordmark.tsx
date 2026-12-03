import { Check } from "lucide-react";

/** The Vuorokone mark: a navy tile with a tick, the product name and the company under it. */
export function Wordmark({ company }: { company?: string }) {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <span className="grid size-8 shrink-0 place-items-center rounded-[9px] bg-navy shadow-[inset_0_1px_0_rgb(255_255_255/0.15),0_0_0_1px_rgb(255_255_255/0.12)]">
        <Check className="size-[18px] text-white" strokeWidth={2.6} aria-hidden="true" />
      </span>
      <span className="min-w-0 leading-tight">
        <span className="block text-[15px] font-bold tracking-[-0.01em]">Vuorokone</span>
        {company ? <span className="block truncate text-xs text-muted">{company}</span> : null}
      </span>
    </div>
  );
}
