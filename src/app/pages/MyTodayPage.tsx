import { CalendarCheck, CheckCircle2, ClipboardList, Info, MapPin, Send, Thermometer } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { SickSheet } from "@/app/pages/SickSheet";
import { useReadySession } from "@/app/session";
import { useAbsences, useAnswerOffer, useCheckInOut, useMyOffers, useMyVisits, type MyOffer, type MyVisit } from "@/app/visits";
import { showToast } from "@/components/Toast";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/avatar";
import { Chip } from "@/components/ui/badge";
import { Group, SectionHeader } from "@/components/ui/card";
import { errorText, formatDuration, type MessageKey } from "@/i18n";
import { useI18n } from "@/i18n/useI18n";
import { addDays, formatClock, formatDayLong, formatDayShort, localDate } from "@/lib/datetime";
import { errorCode } from "@/lib/errors";
import { minutesLeft } from "@/lib/offers";
import { cn } from "@/lib/utils";

/** The cleaner's home screen: today's published visits, then the coming days. */
export function MyTodayPage() {
  const { t, lang } = useI18n();
  const s = useReadySession();
  const { company } = s.current;
  const tz = company.timeZone;
  const today = localDate(new Date(), tz);
  const visits = useMyVisits(company.id, today, addDays(today, 6));
  const absences = useAbsences(company.id, today, addDays(today, 60), true);
  const away = (absences.data ?? []).filter((a) => a.userId === s.profile.id && a.startsOn <= today);
  const awayUntil = away.length ? away.map((a) => a.endsOn).sort().at(-1)! : null;
  const [sick, setSick] = useState(false);
  const offers = useMyOffers(company.id);
  const list = visits.data ?? [];
  const todays = list.filter((v) => localDate(v.startsAt, tz) === today);
  const later = list.filter((v) => localDate(v.startsAt, tz) !== today);
  const laterDays = [...new Set(later.map((v) => localDate(v.startsAt, tz)))];
  const todayMin = todays.filter((v) => v.status === "planned").reduce((sum, v) => sum + (v.endsAt.getTime() - v.startsAt.getTime()) / 60_000, 0);

  return (
    <div className="flex flex-col gap-5">
      <header className="flex items-end gap-3 px-1">
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-semibold text-muted first-letter:uppercase">{formatDayLong(today, lang)}</div>
          <h1 className="m-0 mt-0.5 text-[34px] leading-[1.1] font-bold tracking-[-0.025em]">{t("my.title")}</h1>
          {todays.length ? (
            <div className="mt-1 text-[15px] text-muted tabular">
              {t("my.dayTotal", { count: todays.filter((v) => v.status === "planned").length, time: formatDuration(todayMin) })}
            </div>
          ) : null}
        </div>
        <Link to="/my/profile" className="rounded-full">
          <Avatar name={s.profile.displayName} size={40} />
          <span className="sr-only">{`${t("profile.title")}: ${s.profile.displayName}`}</span>
        </Link>
      </header>

      {offers.data?.length ? (
        <section aria-labelledby="my-offers-h" className="flex flex-col gap-2">
          <SectionHeader id="my-offers-h">{t("my.offers")}</SectionHeader>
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
        <div role="status" className="flex items-start gap-3 rounded-[20px] bg-warning-soft px-4 py-3.5">
          <Thermometer className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden="true" />
          <div>
            <div className="font-semibold text-warning">{t("my.awayBanner", { to: formatDayShort(awayUntil, lang) })}</div>
            <div className="text-sm">{t("my.awayBannerHint")}</div>
          </div>
        </div>
      ) : null}

      {visits.isPending ? <p className="px-1 text-muted">{t("common.loading")}</p> : null}

      {visits.data && list.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-[20px] bg-bg px-6 py-10 text-center shadow-group">
          <span className="grid size-14 place-items-center rounded-full bg-accent-soft">
            <CalendarCheck className="size-7 text-accent" aria-hidden="true" />
          </span>
          <div className="text-[17px] font-semibold">{t("my.emptyTitle")}</div>
          <p className="m-0 max-w-[280px] text-[15px] text-muted">{t("my.emptyBody")}</p>
        </div>
      ) : null}

      {visits.data && list.length > 0 ? (
        <>
          {todays.length === 0 ? (
            <div className="rounded-[20px] bg-bg px-4 py-4 text-[15px] text-muted shadow-group">{t("my.noneToday")}</div>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-3 p-0">
              {todays.map((v) => (
                <li key={v.id}>
                  <TodayCard visit={v} timeZone={tz} companyId={company.id} />
                </li>
              ))}
            </ul>
          )}

          {laterDays.length ? (
            <section aria-labelledby="my-later-h" className="flex flex-col gap-3">
              <SectionHeader id="my-later-h">{t("my.upcoming")}</SectionHeader>
              {laterDays.map((day) => (
                <div key={day} className="flex flex-col gap-1.5">
                  <h3 className="m-0 px-1 text-[15px] font-semibold first-letter:uppercase">{formatDayLong(day, lang)}</h3>
                  <Group>
                    <ul className="m-0 list-none p-0">
                      {later
                        .filter((v) => localDate(v.startsAt, tz) === day)
                        .map((v) => (
                          <li
                            key={v.id}
                            className="relative flex min-h-14 items-center gap-3 px-4 py-2.5 [&+&]:before:absolute [&+&]:before:top-0 [&+&]:before:right-0 [&+&]:before:left-4 [&+&]:before:h-px [&+&]:before:bg-line-soft"
                          >
                            <span className={cn("w-12 shrink-0 font-semibold tabular", v.status === "cancelled" && "text-muted line-through")}>
                              {formatClock(v.startsAt, tz)}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate font-medium">{v.customerName}</span>
                              <span className="block truncate text-[13px] text-muted">{v.address}</span>
                            </span>
                            {v.status === "cancelled" ? <Chip>{t("my.cancelled")}</Chip> : null}
                          </li>
                        ))}
                    </ul>
                  </Group>
                </div>
              ))}
            </section>
          ) : null}
        </>
      ) : null}

      {!awayUntil && absences.data ? (
        <Button variant="destructive-tinted" size="lg" className="w-full" onClick={() => setSick(true)}>
          <Thermometer aria-hidden="true" />
          {t("my.reportSick")}
        </Button>
      ) : null}
      {sick ? <SickSheet onClose={() => setSick(false)} /> : null}
    </div>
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
    <article className="flex flex-col gap-3 rounded-[20px] bg-bg p-4 shadow-group ring-[1.5px] ring-accent/30 ring-inset">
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

function TodayCard({ visit: v, timeZone, companyId }: { visit: MyVisit; timeZone: string; companyId: string }) {
  const { t } = useI18n();
  const cancelled = v.status === "cancelled";
  const check = useCheckInOut(companyId);
  const run = (out: boolean) =>
    check.mutate({ visitId: v.id, out }, { onError: (e) => showToast(errorText(t, errorCode(e)), "error") });
  return (
    <article className="flex flex-col gap-3 rounded-[20px] bg-bg p-4 shadow-group">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className={cn("text-[22px] leading-tight font-bold tracking-[-0.02em] tabular", cancelled && "line-through")}>
            {formatClock(v.startsAt, timeZone)}–{formatClock(v.endsAt, timeZone)}
          </div>
          <h2 className="m-0 mt-1 text-[17px] font-semibold">{v.customerName}</h2>
        </div>
        {cancelled ? <Chip>{t("my.cancelled")}</Chip> : null}
      </div>
      <div className="flex items-start gap-2 text-[15px]">
        <MapPin className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden="true" />
        <span>
          {v.address}
          <span className="block text-[13px] text-muted">{[[v.postalCode, v.city].filter(Boolean).join(" "), v.areaName].filter(Boolean).join(" · ")}</span>
        </span>
      </div>
      {v.checklist ? (
        <div className="flex items-start gap-2 text-sm">
          <ClipboardList className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden="true" />
          <div>
            <div className="font-semibold">{t("my.checklist")}</div>
            <p className="m-0 whitespace-pre-line text-muted">{v.checklist}</p>
          </div>
        </div>
      ) : null}
      {v.siteNotes ? (
        <div className="flex items-start gap-2 text-sm">
          <Info className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden="true" />
          <div>
            <div className="font-semibold">{t("my.notes")}</div>
            <p className="m-0 whitespace-pre-line text-muted">{v.siteNotes}</p>
          </div>
        </div>
      ) : null}
      {!cancelled ? (
        v.checkedOutAt ? (
          <div className="flex items-center gap-2 rounded-xl bg-fill px-3.5 py-3 text-[15px] font-semibold">
            <CheckCircle2 className="size-5 text-accent" aria-hidden="true" />
            {t("my.doneAt", { time: formatClock(v.checkedOutAt, timeZone) })}
          </div>
        ) : v.checkedInAt ? (
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2 text-[15px] font-medium">
              <span className="size-2 rounded-full bg-accent-solid" aria-hidden="true" />
              {t("my.startedAt", { time: formatClock(v.checkedInAt, timeZone) })}
            </div>
            <Button size="lg" className="w-full" disabled={check.isPending} onClick={() => run(true)}>
              {t("my.checkOut")}
            </Button>
          </div>
        ) : (
          <Button size="lg" className="w-full" disabled={check.isPending} onClick={() => run(false)}>
            {t("my.checkIn")}
          </Button>
        )
      ) : null}
    </article>
  );
}
