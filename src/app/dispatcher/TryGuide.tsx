import { Lightbulb, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/useI18n";

const KEY = "vuorokone:guide-hidden";

function readHidden(): boolean {
  try {
    return window.localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

function writeHidden(hidden: boolean) {
  try {
    if (hidden) window.localStorage.setItem(KEY, "1");
    else window.localStorage.removeItem(KEY);
  } catch {
    // only affects this tab
  }
}

/** Three steps that show a tester the whole flow. Dismissible, and can be brought back. */
export function TryGuide() {
  const { t } = useI18n();
  const [hidden, setHidden] = useState(readHidden);

  const toggle = (next: boolean) => {
    setHidden(next);
    writeHidden(next);
  };

  if (hidden) {
    return (
      <Button variant="ghost" size="sm" onClick={() => toggle(false)} className="min-h-11 text-brand-2">
        <Lightbulb aria-hidden="true" />
        {t("guide.show")}
      </Button>
    );
  }

  return (
    <aside aria-labelledby="guide-title" className="relative rounded-lg border border-brand-2/30 bg-planned-soft p-4 pr-14">
      <h2 id="guide-title" className="m-0 mb-2 flex items-center gap-2 text-base font-bold text-brand">
        <Lightbulb aria-hidden="true" className="size-5" />
        {t("guide.title")}
      </h2>
      <ol className="m-0 grid gap-2 pl-0 text-sm sm:grid-cols-3">
        {(["guide.step1", "guide.step2", "guide.step3"] as const).map((key, i) => (
          <li key={key} className="flex gap-2">
            <span
              aria-hidden="true"
              className="grid size-6 shrink-0 place-items-center rounded-full bg-brand text-xs font-bold text-brand-fg"
            >
              {i + 1}
            </span>
            <span>{t(key)}</span>
          </li>
        ))}
      </ol>
      <button
        type="button"
        onClick={() => toggle(true)}
        aria-label={t("guide.dismiss")}
        className="absolute top-2 right-2 grid size-11 cursor-pointer place-items-center rounded-md border-0 bg-transparent text-muted hover:bg-bg/60 hover:text-text"
      >
        <X aria-hidden="true" className="size-4" />
      </button>
    </aside>
  );
}
