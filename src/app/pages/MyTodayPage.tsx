import { CalendarCheck } from "lucide-react";
import { Link } from "react-router";
import { useReadySession } from "@/app/session";
import { Avatar } from "@/components/ui/avatar";
import { useI18n } from "@/i18n/useI18n";
import { formatDayLong, localDate } from "@/lib/datetime";

/** The cleaner's home screen. Visits arrive here in Phase 2. */
export function MyTodayPage() {
  const { t, lang } = useI18n();
  const s = useReadySession();
  const today = localDate(new Date(), s.current.company.timeZone);

  return (
    <div className="flex flex-col gap-5">
      <header className="flex items-end gap-3 px-1">
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-semibold text-muted first-letter:uppercase">{formatDayLong(today, lang)}</div>
          <h1 className="m-0 mt-0.5 text-[34px] leading-[1.1] font-bold tracking-[-0.025em]">{t("my.title")}</h1>
        </div>
        <Link to="/my/profile" className="rounded-full">
          <Avatar name={s.profile.displayName} size={40} />
          <span className="sr-only">{`${t("profile.title")}: ${s.profile.displayName}`}</span>
        </Link>
      </header>

      <div className="flex flex-col items-center gap-3 rounded-[20px] bg-bg px-6 py-10 text-center shadow-group">
        <span className="grid size-14 place-items-center rounded-full bg-accent-soft">
          <CalendarCheck className="size-7 text-accent" aria-hidden="true" />
        </span>
        <div className="text-[17px] font-semibold">{t("my.emptyTitle")}</div>
        <p className="m-0 max-w-[280px] text-[15px] text-muted">{t("my.emptyBody")}</p>
      </div>
    </div>
  );
}
