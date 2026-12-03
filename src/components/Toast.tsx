import { CircleAlert, CircleCheck, X } from "lucide-react";
import { useEffect, useSyncExternalStore } from "react";
import { useI18n } from "@/i18n/useI18n";
import { cn } from "@/lib/utils";

interface ToastMessage {
  id: number;
  text: string;
  tone: "info" | "error";
}

let current: ToastMessage | null = null;
let nextId = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/** Shows a short message at the bottom of the screen. Also announced to screen readers. */
export function showToast(text: string, tone: "info" | "error" = "info"): void {
  current = { id: nextId++, text, tone };
  emit();
}

function dismiss(id: number) {
  if (current?.id === id) {
    current = null;
    emit();
  }
}

export function ToastHost() {
  const { t } = useI18n();
  const toast = useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => current,
    () => null,
  );

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => dismiss(toast.id), toast.tone === "error" ? 8000 : 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-24 z-[60] flex justify-center px-4 md:bottom-6">
      {toast ? (
        <div
          key={toast.id}
          role={toast.tone === "error" ? "alert" : "status"}
          className={cn(
            "pointer-events-auto flex max-w-md animate-in items-center gap-3 rounded-2xl bg-fill-strong py-2.5 pr-2 pl-4 text-sm font-medium text-text shadow-float fade-in slide-in-from-bottom-2",
          )}
        >
          {toast.tone === "error" ? (
            <CircleAlert className="size-[18px] shrink-0 text-[#ff8a95]" aria-hidden="true" />
          ) : (
            <CircleCheck className="size-[18px] shrink-0 text-[#9fb2ff]" aria-hidden="true" />
          )}
          <span>{toast.text}</span>
          <button
            type="button"
            onClick={() => dismiss(toast.id)}
            className="grid size-8 shrink-0 place-items-center rounded-full hover:bg-white/10"
            aria-label={t("common.close")}
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      ) : null}
    </div>
  );
}
