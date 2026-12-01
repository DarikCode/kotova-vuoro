import { useLiveStatus } from "@/app/live";
import { useSession } from "@/app/session";
import { useI18n } from "@/i18n/useI18n";
import { cn } from "@/lib/utils";

const TONE = {
  live: "text-accent-strong",
  connecting: "text-muted",
  reconnecting: "text-warning",
  off: "text-muted",
} as const;

/** "Live" when changes from other screens arrive by themselves. Hidden in local mode. */
export function LiveBadge({ className }: { className?: string }) {
  const { t } = useI18n();
  const session = useSession();
  const status = useLiveStatus();
  if (session.status !== "signedIn") return null;

  return (
    <span
      role="status"
      title={t("live.hint")}
      // Fixed width: "Yhdistetään…" turning into "Live" must not re-wrap the line.
      className={cn("inline-flex min-w-[6.5rem] items-center gap-1.5 text-xs font-semibold", TONE[status], className)}
    >
      <span aria-hidden="true" className="relative flex size-2">
        <span className={cn("relative inline-flex size-2 rounded-full", status === "live" ? "bg-ok" : "bg-current")} />
      </span>
      {t(`live.${status}`)}
      <span className="sr-only">. {t("live.hint")}</span>
    </span>
  );
}
