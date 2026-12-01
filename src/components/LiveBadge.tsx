import { useLiveStatus } from "@/app/live";
import { useSession } from "@/app/session";
import { useI18n } from "@/i18n/useI18n";
import { cn } from "@/lib/utils";

const TONE = {
  live: "bg-success-soft text-accent-strong",
  connecting: "bg-surface-2 text-muted",
  reconnecting: "bg-warning-soft text-warning",
  off: "bg-surface-2 text-muted",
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
      className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium", TONE[status], className)}
    >
      <span aria-hidden="true" className="relative flex size-2">
        {status === "live" && (
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-accent opacity-60" />
        )}
        <span className={cn("relative inline-flex size-2 rounded-full", status === "live" ? "bg-accent" : "bg-current")} />
      </span>
      {t(`live.${status}`)}
      <span className="sr-only">. {t("live.hint")}</span>
    </span>
  );
}
