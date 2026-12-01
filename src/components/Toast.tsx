import { X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useSyncExternalStore } from "react";
import { appStore } from "@/app/appStore";
import { useI18n } from "@/i18n/useI18n";
import { cn } from "@/lib/utils";

interface ToastMessage {
  id: number;
  text: string;
  tone: "info" | "error";
  /** Offer an undo button (for actions the dispatcher just did). */
  undo?: boolean;
}

let current: ToastMessage | null = null;
let nextId = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/** Shows a short message. Also announced to screen readers. */
export function showToast(text: string, opts: { tone?: "info" | "error"; undo?: boolean } = {}): void {
  current = { id: nextId++, text, tone: opts.tone ?? "info", ...(opts.undo ? { undo: true } : {}) };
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
    const timer = window.setTimeout(() => dismiss(toast.id), toast.undo ? 7000 : 4500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  return (
    // The live region is always mounted so screen readers announce new messages.
    <div
      role={toast?.tone === "error" ? "alert" : "status"}
      aria-live={toast?.tone === "error" ? "assertive" : "polite"}
      className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-4 lg:pr-[calc(1rem+var(--panel-offset,0px))]"
    >
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.18 }}
            className={cn(
              "pointer-events-auto flex max-w-lg items-center gap-3 rounded-lg px-4 py-3 text-sm shadow-lg",
              toast.tone === "error" ? "bg-danger text-white" : "bg-chrome text-chrome-fg",
            )}
          >
            <span className="flex-1">{toast.text}</span>
            {toast.undo && (
              <button
                type="button"
                onClick={async () => {
                  dismiss(toast.id);
                  if (await appStore.undo()) showToast(t("action.undone"));
                }}
                className="min-h-9 cursor-pointer rounded-md bg-white/15 px-3 font-semibold text-inherit hover:bg-white/25"
              >
                {t("action.undo")}
              </button>
            )}
            <button
              type="button"
              onClick={() => dismiss(toast.id)}
              aria-label={t("toast.close")}
              className="grid size-9 cursor-pointer place-items-center rounded-md bg-transparent text-inherit hover:bg-white/15"
            >
              <X aria-hidden="true" className="size-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
