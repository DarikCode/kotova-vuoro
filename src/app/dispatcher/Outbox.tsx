import { Copy, MessageSquare, UserRound } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { showToast } from "@/components/Toast";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/useI18n";
import type { Draft } from "@/lib/types";

/** Copies text; falls back to the legacy execCommand path where the Clipboard API is blocked. */
async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // insecure context, permission denied or old browser: try the legacy way
  }
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

/** Message drafts. Nothing is sent: the dispatcher copies them into their own SMS tool. */
export function Outbox({ drafts }: { drafts: Draft[] }) {
  const { t } = useI18n();

  const copy = async (d: Draft) => {
    const ok = await copyText(d.body);
    showToast(ok ? t("outbox.copied") : t("outbox.copyFailed"), ok ? {} : { tone: "error" });
  };

  return (
    <section aria-labelledby="outbox-title" className="rounded-lg border bg-bg">
      <header className="border-b px-4 py-3">
        <h2 id="outbox-title" className="m-0 text-base font-bold">
          {t("outbox.title")} <span className="font-normal text-muted">({drafts.length})</span>
        </h2>
        <p className="m-0 text-xs text-muted">{t("outbox.subtitle")}</p>
      </header>
      {drafts.length === 0 ? (
        <p className="m-0 px-4 py-6 text-sm text-muted">{t("outbox.empty")}</p>
      ) : (
        <ul className="m-0 list-none space-y-3 p-3 lg:max-h-[28rem] lg:overflow-y-auto">
          <AnimatePresence initial={false}>
            {drafts.map((d) => (
              <motion.li
                key={d.id}
                layout
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
                className="rounded-md border bg-surface p-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-brand-2">
                      {d.kind === "sms" ? (
                        <MessageSquare aria-hidden="true" className="size-3.5" />
                      ) : (
                        <UserRound aria-hidden="true" className="size-3.5" />
                      )}
                      {d.kind === "sms" ? t("outbox.sms") : t("outbox.customer")}
                    </div>
                    <div className="truncate font-semibold">{d.recipientName}</div>
                    <div className="text-xs tabular-nums text-muted">{d.phone}</div>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void copy(d)}
                    aria-label={t("outbox.copyAria", { name: d.recipientName })}
                    className="min-h-11 shrink-0 bg-bg"
                  >
                    <Copy aria-hidden="true" />
                    {t("outbox.copy")}
                  </Button>
                </div>
                <blockquote className="m-0 mt-2 rounded border-l-4 border-brand-2/40 bg-bg px-3 py-2 text-sm">
                  {d.body}
                </blockquote>
                <div className="mt-1.5 text-[11px] font-medium uppercase tracking-wide text-muted">
                  {t("outbox.draft")}
                </div>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
    </section>
  );
}
