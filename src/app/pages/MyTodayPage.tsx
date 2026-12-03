import { ArrowUpRight, CalendarCheck, CalendarDays, CheckCircle2, ChevronRight, ClipboardList, Clock, Info, MapPin, Send, Thermometer } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { MyDay, WeekStrip } from "@/app/pages/MyDayList";
import { SickSheet } from "@/app/pages/SickSheet";
import { useReadySession } from "@/app/session";
import { useAbsences, useAnswerOffer, useCheckInOut, useMyOffers, useMyVisits, type MyOffer, type MyVisit } from "@/app/visits";
import { showToast } from "@/components/Toast";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/avatar";
import { Chip } from "@/components/ui/badge";
import { errorText, formatDuration, type MessageKey } from "@/i18n";
import { useI18n } from "@/i18n/useI18n";
import { addDays, formatClock, formatDayLong, formatDayShort, localDate } from "@/lib/datetime";
import { errorCode } from "@/lib/errors";
import { minutesLeft } from "@/lib/offers";
import { mondayOf } from "@/lib/recurrence";
import { cn } from "@/lib/utils";

/** The cleaner's home screen: a greeting, this week, today's visits (the next one in orange), then the coming days. */
export function MyTodayPage() {
  const { t, lang } = useI18n();
  const s = useReadySession();
  const { company } = s.current;
  const tz = company.timeZone;
  const today = localDate(new Date(), tz);
  const monday = mondayOf(today);
  // From Monday, so the week strip also shows the days already behind.
  const visits = useMyVisits(company.id, monday < today ? monday : today, addDays(today, 6));
  const absences = useAbsences(company.id, today, addDays(today, 60), true);
  const away = (absences.data ?? []).filter((a) => a.userId === s.profile.id && a.startsOn <= today);
  const awayUntil = away.length ? away.map((a) => a.endsOn).sort().at(-1)! : null;
  const [sick, setSick] = useState(false);
  const offers = useMyOffers(company.id);
  const all = visits.data ?? [];
  const list = all.filter((v) => localDate(v.startsAt, tz) >= today);
  const todays = list.filter((v) => localDate(v.startsAt, tz) === today);
  const later = list.filter((v) => localDate(v.startsAt, tz) !== today);
  const laterDays = [...new Set(later.map((v) => localDate(v.startsAt, tz)))];
  const planned = todays.filter((v) => v.status === "planned");
  const todayMin = planned.reduce((sum, v) => sum + (v.endsAt.getTime() - v.startsAt.getTime()) / 60_000, 0);
  const done = planned.filter((v) => v.checkedOutAt).length;
  // The visit to do next (or the one under way) gets the orange card.
  const next = planned.find((v) => !v.checkedOutAt)?.id ?? null;
  const firstName = s.profile.displayName.split(" ")[0] ?? s.profile.displayName;

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <Link to="/my/profile" className="rounded-full">
            <Avatar name={s.profile.displayName} size={44} />
            <span className="sr-only">{`${t("profile.title")}: ${s.profile.displayName}`}</span>
          </Link>
          <div className="min-w-0 flex-1 leading-tight">
            <div className="text-[13px] font-medium text-muted first-letter:uppercase">{formatDayLong(today, lang)}</div>
            <div className="truncate text-[15px] font-semibold">{company.name}</div>
          </div>
        </div>
        <h1 className="m-0 text-[34px] leading-[1.08] font-bold tracking-[-0.03em]">
          {t("my.helloLine", { name: firstName })}
          <span className="block text-accent">{planned.length ? t("my.hoursToday", { time: formatDuration(todayMin) }) : t("my.freeToday")}</span>
        </h1>
      </header>

      <section aria-labelledby="my-week-h" className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between px-1">
          <h2 id="my-week-h" className="m-0 text-[17px] font-bold tracking-[-0.01em]">
            {t("my.thisWeek")}
          </h2>
          <Link to="/my/week" className="inline-flex items-center gap-1 text-[14px] font-semibold text-text no-underline">
            <CalendarDays className="size-4" aria-hidden="true" />
            {t("my.fullWeek")}
          </Link>
        </div>
        <WeekStrip monday={monday} today={today} visits={all} timeZone={tz} />
      </section>

      {offers.data?.length ? (
        <section aria-labelledby="my-offers-h" className="flex flex-col gap-2.5">
          <h2 id="my-offers-h" className="m-0 px-1 text-[17px] font-bold tracking-[-0.01em]">
            {t("my.offers")}
          </h2>
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {offers.data.map((o) => (
              <li key={o.id}>
                <OfferCard offer={o} timeZone={tz} companyId={company.id} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {awayUntil ? (
        <div role="status" className="flex items-start gap-3 rounded-[24px] bg-warning-soft px-4 py-3.5">
          <Thermometer className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden="true" />
          <div>
            <div className="font-semibold text-warning">{t("my.awayBanner", { to: formatDayShort(awayUntil, lang) })}</div>
            <div className="text-sm">{t("my.awayBannerHint")}</div>
          </div>
        </div>
      ) : null}

      {visits.isPending ? <p className="px-1 text-muted">{t("common.loading")}</p> : null}

      {visits.data && list.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-[28px] bg-bg px-6 py-10 text-center shadow-group">
          <span className="grid size-14 place-items-center rounded-full bg-accent-soft">
            <CalendarCheck className="size-7 text-accent" aria-hidden="true" />
          </span>
          <div className="text-[17px] font-semibold">{t("my.emptyTitle")}</div>
          <p className="m-0 max-w-[280px] text-[15px] text-muted">{t("my.emptyBody")}</p>
        </div>
      ) : null}

      {visits.data && list.length > 0 ? (
        <>
          <section aria-labelledby="my-today-h" className="flex flex-col gap-2.5">
            <h2 id="my-today-h" className="m-0 px-1 text-[17px] font-bold tracking-[-0.01em]">
              {t("my.title")}
            </h2>
            {todays.length === 0 ? (
              <div className="rounded-[24px] bg-bg px-4 py-4 text-[15px] text-muted shadow-group">{t("my.noneToday")}</div>
            ) : (
              <ul className="m-0 flex list-none flex-col gap-3 p-0">
                {todays.map((v) => (
                  <li key={v.id}>
                    <TodayCard visit={v} timeZone={tz} companyId={company.id} hero={v.id === next} />
                  </li>
                ))}
              </ul>
            )}
            {planned.length ? <DaySummary visits={planned.length} minutes={todayMin} done={done} /> : null}
          </section>

          {laterDays.length ? (
            <section aria-labelledby="my-later-h" className="flex flex-col gap-3">
              <h2 id="my-later-h" className="m-0 px-1 text-[17px] font-bold tracking-[-0.01em]">
                {t("my.upcoming")}
              </h2>
              {laterDays.map((day) => (
                <MyDay
                  key={day}
                  day={day}
                  today={today}
                  timeZone={tz}
                  headingId={`my-later-${day}`}
                  visits={later.filter((v) => localDate(v.startsAt, tz) === day)}
                />
              ))}
            </section>
          ) : null}
        </>
      ) : null}

      {!awayUntil && absences.data ? (
        <button
          type="button"
          onClick={() => setSick(true)}
          className="flex min-h-14 w-full items-center gap-3 rounded-[22px] bg-bg px-4 text-left shadow-group transition-colors hover:bg-fill focus-visible:ring-[3px] focus-visible:ring-accent/40 focus-visible:outline-none"
        >
          <span aria-hidden="true" className="grid size-9 place-items-center rounded-full bg-danger-soft">
            <Thermometer className="size-[18px] text-danger" />
          </span>
          <span className="flex-1 font-semibold">{t("my.reportSick")}</span>
          <ChevronRight className="size-5 text-faint" aria-hidden="true" />
        </button>
      ) : null}
      {sick ? <SickSheet onClose={() => setSick(false)} /> : null}
    </div>
  );
}

/** Today in numbers on a black card: a ring for the share done, then visits and hours. */
function DaySummary({ visits, minutes, done }: { visits: number; minutes: number; done: number }) {
  const { t } = useI18n();
  const r = 26;
  const c = 2 * Math.PI * r;
  return (
    <section aria-label={t("my.todaySummary")} className="flex items-center gap-4 rounded-[28px] bg-sidebar p-4 text-sidebar-fg">
      <div className="relative grid size-[68px] shrink-0 place-items-center">
        <svg viewBox="0 0 64 64" className="absolute inset-0 size-full -rotate-90" aria-hidden="true">
          <circle cx="32" cy="32" r={r} fill="none" strokeWidth="6" className="stroke-white/15" />
          <circle
            cx="32"
            cy="32"
            r={r}
            fill="none"
            strokeWidth="6"
            strokeLinecap="round"
            className="stroke-orange transition-[stroke-dashoffset] duration-500"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - done / visits)}
          />
        </svg>
        <span className="text-[17px] font-bold tabular">{`${done}/${visits}`}</span>
      </div>
      <dl className="m-0 grid flex-1 grid-cols-2 gap-3">
        {[
          { label: t("my.statVisits"), value: String(visits) },
          { label: t("my.statHours"), value: formatDuration(minutes) },
        ].map((stat) => (
          <div key={stat.label} className="flex min-w-0 flex-col-reverse">
            <dt className="text-[12px] font-medium text-sidebar-muted">{stat.label}</dt>
            <dd className="m-0 text-[18px] leading-tight font-bold whitespace-nowrap tabular">{stat.value}</dd>
          </div>
        ))}
      </dl>
      <span className="sr-only">{`${t("my.statDone")}: ${done}/${visits}`}</span>
    </section>
  );
}

const ANSWER_TEXT: Record<string, MessageKey> = {
  accepted: "my.offerAccepted",
  taken: "my.offerTaken",
  expired: "my.offerExpired",
  unfit: "my.offerUnfit",
  declined: "my.offerDeclined",
};

function OfferCard({ offer: o, timeZone, companyId }: { offer: MyOffer; timeZone: string; companyId: string }) {
  const { t, lang } = useI18n();
  const answer = useAnswerOffer(companyId);
  // mutateAsync, not mutate callbacks: the card disappears as soon as the
  // answer is in, and the toast must still show.
  const reply = (accept: boolean) =>
    answer
      .mutateAsync({ offerId: o.id, accept })
      .then((result) => showToast(t(ANSWER_TEXT[result]!), result === "accepted" || result === "declined" ? "info" : "error"))
      .catch((e: unknown) => showToast(errorText(t, errorCode(e)), "error"));
  return (
    <article className="flex flex-col gap-3 rounded-[28px] bg-bg p-5 shadow-group ring-2 ring-orange ring-inset">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-semibold text-muted first-letter:uppercase">{formatDayLong(localDate(o.startsAt, timeZone), lang)}</div>
          <div className="text-[22px] leading-tight font-bold tracking-[-0.02em] tabular">
            {formatClock(o.startsAt, timeZone)}–{formatClock(o.endsAt, timeZone)}
          </div>
          <h3 className="m-0 mt-1 text-[17px] font-semibold">{o.customerName}</h3>
          <div className="text-[15px] text-muted">{[o.address, o.areaName].filter(Boolean).join(" · ")}</div>
        </div>
      </div>
      <div className="flex items-center gap-1.5 text-[13px] font-medium text-accent">
        <Send className="size-3.5" aria-hidden="true" />
        {t("my.offerAnswerIn", { min: minutesLeft(o.expiresAt, new Date()) })}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="gray" size="lg" disabled={answer.isPending} onClick={() => reply(false)}>
          {t("my.offerDecline")}
        </Button>
        <Button size="lg" disabled={answer.isPending} onClick={() => reply(true)}>
          {t("my.offerAccept")}
        </Button>
      </div>
    </article>
  );
}

function TodayCard({ visit: v, timeZone, companyId, hero }: { visit: MyVisit; timeZone: string; companyId: string; hero: boolean }) {
  const { t } = useI18n();
  const cancelled = v.status === "cancelled";
  const check = useCheckInOut(companyId);
  const run = (out: boolean) =>
    check.mutate({ visitId: v.id, out }, { onError: (e) => showToast(errorText(t, errorCode(e)), "error") });
  const state = cancelled ? "cancelled" : v.checkedOutAt ? "done" : v.checkedInAt ? "now" : "upcoming";
  const minutes = Math.round((v.endsAt.getTime() - v.startsAt.getTime()) / 60_000);
  const sub = hero ? "text-orange-fg" : "text-muted";
  return (
    <article className={cn("flex flex-col gap-4 rounded-[28px] p-5", hero ? "bg-orange text-orange-fg shadow-[0_18px_36px_-18px_rgb(255_91_31/0.7)]" : "bg-bg shadow-group")}>
      <div className="flex items-center justify-between gap-2">
        {cancelled ? (
          <Chip>{t("my.cancelled")}</Chip>
        ) : (
          <span
            className={cn(
              "inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-[12px] font-semibold",
              hero ? "bg-sidebar text-sidebar-fg" : state === "done" ? "bg-success-soft text-success" : "bg-fill text-text",
            )}
          >
            {state !== "done" ? <span aria-hidden="true" className={cn("size-1.5 rounded-full", hero ? "bg-orange" : "bg-accent", state === "now" && "animate-pulse")} /> : null}
            {state === "done"
              ? t("my.stateDone")
              : state === "now"
                ? t("my.stateNow")
                : t("my.startsAt", { time: formatClock(v.startsAt, timeZone) })}
          </span>
        )}
        <span className={cn("rounded-full px-3 py-1 text-[12px] font-semibold tabular", hero ? "bg-white/45" : "bg-fill")}>{formatDuration(minutes)}</span>
      </div>

      <div>
        <h2 className={cn("m-0 text-[26px] leading-[1.1] font-bold tracking-[-0.02em]", cancelled && "text-muted line-through")}>{v.customerName}</h2>
        <div className={cn("mt-1.5 flex items-center gap-1.5 text-[15px] font-medium", sub)}>
          <MapPin className="size-4 shrink-0" aria-hidden="true" />
          <span className="truncate">{[v.address, v.city].filter(Boolean).join(", ")}</span>
        </div>
      </div>

      <div className={cn("flex items-center gap-3 rounded-2xl px-4 py-3", hero ? "bg-white/45" : "bg-fill")}>
        <Clock className="size-[18px] shrink-0" aria-hidden="true" />
        <span className="flex-1 text-[17px] font-bold tabular">
          {formatClock(v.startsAt, timeZone)}–{formatClock(v.endsAt, timeZone)}
        </span>
        {v.areaName ? <span className={cn("text-[13px] font-medium", sub)}>{v.areaName}</span> : null}
      </div>

      {v.checklist || v.siteNotes ? (
        <div className="flex flex-col gap-3">
          {v.checklist ? (
            <div className="flex items-start gap-3 text-sm">
              <ClipboardList className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <div>
                <div className="font-semibold">{t("my.checklist")}</div>
                <p className={cn("m-0 whitespace-pre-line", sub)}>{v.checklist}</p>
              </div>
            </div>
          ) : null}
          {v.siteNotes ? (
            <div className="flex items-start gap-3 text-sm">
              <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <div>
                <div className="font-semibold">{t("my.notes")}</div>
                <p className={cn("m-0 whitespace-pre-line", sub)}>{v.siteNotes}</p>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {!cancelled ? (
        v.checkedOutAt ? (
          <div className="flex items-center gap-2 rounded-2xl bg-success-soft px-4 py-3 text-[15px] font-semibold text-success">
            <CheckCircle2 className="size-5" aria-hidden="true" />
            {t("my.doneAt", { time: formatClock(v.checkedOutAt, timeZone) })}
          </div>
        ) : v.checkedInAt ? (
          <div className="flex flex-col gap-2.5">
            <div className={cn("flex items-center gap-2 text-[14px] font-medium", sub)}>
              <span className="size-2 rounded-full bg-current" aria-hidden="true" />
              {t("my.startedAt", { time: formatClock(v.checkedInAt, timeZone) })}
            </div>
            <Button size="lg" className="w-full" disabled={check.isPending} onClick={() => run(true)}>
              <CheckCircle2 aria-hidden="true" />
              {t("my.checkOut")}
            </Button>
          </div>
        ) : (
          <Button size="lg" className="w-full" disabled={check.isPending} onClick={() => run(false)}>
            {t("my.checkIn")}
            <ArrowUpRight aria-hidden="true" />
          </Button>
        )
      ) : null}
    </article>
  );
}
