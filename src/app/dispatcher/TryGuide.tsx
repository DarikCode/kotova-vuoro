import { Lightbulb, X } from "lucide-react";
import { useState } from "react";
import { useI18n } from "@/i18n/useI18n";
import { cn } from "@/lib/utils";

const KEY = "vuorokone:guide";

/** Closed by default so the work comes first; the header button opens it. */
function readOpen(): boolean {
  try {
    return window.localStorage.getItem(KEY) === "open";
  } catch {
    return false;
  }
}

function writeOpen(open: boolean) {
  try {
    window.localStorage.setItem(KEY, open ? "open" : "closed");
  } catch {
    // only affects this tab
  }
}

export function useGuide() {
  const [open, setOpen] = useState(readOpen);
  const set = (next: boolean) => {
    setOpen(next);
    writeOpen(next);
  };
  return { open, toggle: () => set(!open), close: () => set(false) };
}

/** Small header button that shows or hides the three-step guide. */
export function GuideButton({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  const { t } = useI18n();
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      aria-controls="try-guide"
      className={cn(
        "inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors",
        open ? "border-brand/20 bg-planned-soft text-brand" : "border-line-strong bg-bg text-brand-2 hover:bg-surface-2",
      )}
    >
      <Lightbulb aria-hidden="true" className="size-3.5" />
      {t("guide.title")}
    </button>
  );
}

/** Three steps that show a tester the whole flow. */
export function TryGuide({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  return (
    <aside
      id="try-guide"
      aria-labelledby="guide-title"
      className="card relative flex flex-wrap items-start gap-x-6 gap-y-2 py-3 pr-14 pl-4"
    >
      <h2 id="guide-title" className="m-0 shrink-0 pt-0.5 font-display text-sm font-extrabold text-brand">
        {t("guide.title")}
      </h2>
      <ol className="m-0 grid flex-1 gap-x-6 gap-y-1.5 pl-0 text-[13px] leading-5 text-text md:grid-cols-3">
        {(["guide.step1", "guide.step2", "guide.step3"] as const).map((key, i) => (
          <li key={key} className="flex gap-2">
            <span
              aria-hidden="true"
              className="grid size-5 shrink-0 place-items-center rounded-full bg-planned-soft text-[11px] font-bold text-brand tabular"
            >
              {i + 1}
            </span>
            <span>{t(key)}</span>
          </li>
        ))}
      </ol>
      <button
        type="button"
        onClick={onClose}
        aria-label={t("guide.dismiss")}
        className="absolute top-0.5 right-0.5 grid size-11 cursor-pointer place-items-center rounded-md border-0 bg-transparent text-muted hover:bg-surface-2 hover:text-text"
      >
        <X aria-hidden="true" className="size-4" />
      </button>
    </aside>
  );
}
