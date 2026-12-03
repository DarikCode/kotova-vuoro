import { PersonAvatar } from "@/app/PersonAvatar";
import { CalendarCheck, Check, ChevronRight, ClipboardList, Info, MapPin, Thermometer, Timer } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { MyDay, useVisitTotal } from "@/app/pages/MyDayList";
import { SickSheet } from "@/app/pages/SickSheet";
import { useReadySession } from "@/app/session";
import { useAbsences, useAnswerOffer, useCheckInOut, useMyOffers, useMyVisits, type MyOffer, type MyVisit } from "@/app/visits";
import { showToast } from "@/components/Toast";
import { Chip } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Group, SectionHeader } from "@/components/ui/card";
import { errorText, type MessageKey } from "@/i18n";
import { useI18n } from "@/i18n/useI18n";
import { addDays, formatClock, formatDayLong, formatDayShort, localDate } from "@/lib/datetime";
import { errorCode } from "@/lib/errors";
import { minutesLeft } from "@/lib/offers";
import { cn } from "@/lib/utils";

/**
 * The cleaner's home screen. Today reads as a timeline: times on the left,
 * a rail with each visit's state, and the visit to do now opened up with
 * everything needed at the door. The coming days follow as lists.
 */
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
  const total = useVisitTotal();
  const list = visits.data ?? [];
  const todays = list.filter((v) => localDate(v.startsAt, tz) === today);
  const later = list.filter((v) => localDate(v.startsAt, tz) !== today);
  const laterDays = [...new Set(later.map((v) => localDate(v.startsAt, tz)))];
  const planned = todays.filter((v) => v.status === "planned");
  const done = planned.filter((v) => v.checkedOutAt).length;
  // The visit under way, or else the first one not done yet, is the open one.
  const focus = (planned.find((v) => v.checkedInAt && !v.checkedOutAt) ?? planned.find((v) => !v.checkedOutAt))?.id ?? null;
  const date = formatDayLong(today, lang);

  return (
    <div className="flex flex-col gap-6">
      <header className="flex items-start gap-3 px-1">
        <div className="min-w-0 flex-1">
          <h1 className="m-0 text-[34px] leading-[1.1] font-bold tracking-[-0.025em]">{t("my.title")}</h1>
          <p className="m-0 mt-1 text-[15px] text-muted tabular">
            <span className="whitespace-nowrap">{date.charAt(0).toUpperCase() + date.slice(1)}</span>
            {planned.length ? <span className="whitespace-nowrap">{` · ${total(planned)}`}</span> : null}
            {done ? <span className="whitespace-nowrap">{` · ${t("my.doneCount", { count: done })}`}</span> : null}
          </p>
        </div>
        <Link to="/my/profile" className="mt-1 rounded-full">
          <PersonAvatar userId={s.profile.id} name={s.profile.displayName} size={36} />
          <span className="sr-only">{`${t("profile.title")}: ${s.profile.displayName}`}</span>
        </Link>
      </header>

      {offers.data?.length ? (
        <section aria-labelledby="my-offers-h" className="flex flex-col gap-1.5">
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
        <div role="status" className="flex items-start gap-3 rounded-2xl bg-warning-soft px-4 py-3.5">
          <Thermometer className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden="true" />
          <div>
            <div className="font-semibold text-warning">{t("my.awayBanner", { to: formatDayShort(awayUntil, lang) })}</div>
            <div className="text-sm">{t("my.awayBannerHint")}</div>
          </div>
        </div>
      ) : null}

      {visits.isPending ? <p className="px-1 text-muted">{t("common.loading")}</p> : null}

      {visits.data && list.length === 0 ? (
        <Group className="flex flex-col items-start gap-2 px-4 py-5">
          <CalendarCheck className="size-6 text-accent" aria-hidden="true" />
          <div className="text-[17px] font-semibold">{t("my.emptyTitle")}</div>
          <p className="m-0 text-[15px] text-muted">{t("my.emptyBody")}</p>
        </Group>
      ) : null}

      {visits.data && list.length > 0 ? (
        todays.length === 0 ? (
          <Group className="px-4 py-3.5 text-[15px] text-muted">{t("my.noneToday")}</Group>
        ) : (
          <ol aria-label={t("my.title")} className="m-0 list-none p-0">
            {todays.map((v, i) => (
              <TimelineItem key={v.id} visit={v} timeZone={tz} companyId={company.id} open={v.id === focus} first={i === 0} last={i === todays.length - 1} />
            ))}
          </ol>
        )
      ) : null}

      {laterDays.length ? (
        <section aria-labelledby="my-later-h" className="flex flex-col gap-4">
          <h2 id="my-later-h" className="m-0 px-1 text-[20px] font-bold tracking-[-0.015em]">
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

      {!awayUntil && absences.data ? (
        <Group>
          <button
            type="button"
            onClick={() => setSick(true)}
            className="flex min-h-[52px] w-full items-center gap-3 px-4 text-left text-[15px] font-medium text-danger transition-colors hover:bg-fill focus-visible:bg-fill focus-visible:outline-none"
          >
            <Thermometer className="size-5 shrink-0" aria-hidden="true" />
            <span className="flex-1">{t("my.reportSick")}</span>
            <ChevronRight className="size-4 text-faint" aria-hidden="true" />
          </button>
        </Group>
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
    <article className="flex flex-col gap-3 rounded-2xl bg-bg bg-(image:--panel-sheen) p-4 shadow-[0_0_0_1px_var(--color-accent-soft-2),0_1px_2px_rgb(0_0_0/0.4)]">
      <div>
        <div className="text-[13px] font-semibold text-muted first-letter:uppercase">
          {formatDayLong(localDate(o.startsAt, timeZone), lang)} · {formatClock(o.startsAt, timeZone)}–{formatClock(o.endsAt, timeZone)}
        </div>
        <h3 className="m-0 mt-1 text-[17px] font-semibold">{o.customerName}</h3>
        <div className="text-[15px] text-muted">{[o.address, o.areaName].filter(Boolean).join(" · ")}</div>
      </div>
      <div className="flex items-center gap-1.5 text-[13px] font-medium text-accent tabular">
        <Timer className="size-4" aria-hidden="true" />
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

/**
 * One visit on today's timeline. The open one shows the full address,
 * the tasks, the notes and the big button; the others are one line each,
 * with a smaller button so any visit can still be started.
 */
function TimelineItem({
  visit: v,
  timeZone,
  companyId,
  open,
  first,
  last,
}: {
  visit: MyVisit;
  timeZone: string;
  companyId: string;
  open: boolean;
  first: boolean;
  last: boolean;
}) {
  const { t } = useI18n();
  const cancelled = v.status === "cancelled";
  const check = useCheckInOut(companyId);
  const run = (out: boolean) =>
    check.mutate({ visitId: v.id, out }, { onError: (e) => showToast(errorText(t, errorCode(e)), "error") });
  const state = cancelled ? "cancelled" : v.checkedOutAt ? "done" : v.checkedInAt ? "now" : "todo";
  // The time column is drawn for the eye; screen readers hear the range inside the card.
  const range = `${formatClock(v.startsAt, timeZone)}–${formatClock(v.endsAt, timeZone)}`;

  const action = cancelled || v.checkedOutAt ? null : v.checkedInAt ? (
    <Button size={open ? "lg" : "md"} variant={open ? "filled" : "tinted"} className={open ? "w-full" : undefined} disabled={check.isPending} onClick={() => run(true)}>
      {t("my.checkOut")}
    </Button>
  ) : (
    <Button size={open ? "lg" : "md"} variant={open ? "filled" : "tinted"} className={open ? "w-full" : undefined} disabled={check.isPending} onClick={() => run(false)}>
      {t("my.checkIn")}
    </Button>
  );

  const status =
    state === "done" ? (
      <p className="m-0 flex items-center gap-1.5 text-[14px] font-medium text-success">
        <Check className="size-4" strokeWidth={2.5} aria-hidden="true" />
        <span>{t("my.doneAt", { time: formatClock(v.checkedOutAt!, timeZone) })}</span>
      </p>
    ) : state === "now" ? (
      <p className="m-0 flex items-center gap-2 text-[14px] font-medium text-accent">
        <span aria-hidden="true" className="size-2 rounded-full bg-accent" />
        <span>{t("my.startedAt", { time: formatClock(v.checkedInAt!, timeZone) })}</span>
      </p>
    ) : null;

  return (
    <li className="grid grid-cols-[46px_22px_minmax(0,1fr)] gap-x-1.5">
      <div aria-hidden="true" className={cn("pt-3 text-right leading-tight tabular", cancelled && "text-muted line-through")}>
        <div className="text-[15px] font-semibold">{formatClock(v.startsAt, timeZone)}</div>
        <div className="text-[13px] text-muted">{formatClock(v.endsAt, timeZone)}</div>
      </div>

      <div aria-hidden="true" className="relative flex justify-center">
        <span className={cn("absolute left-1/2 w-px -translate-x-1/2 bg-line", first ? "top-[22px]" : "top-0", last ? "h-[22px]" : "bottom-0", first && last && "hidden")} />
        <span
          className={cn(
            "relative mt-[17px] grid size-[11px] place-items-center rounded-full",
            state === "done" && "size-[15px] mt-[15px] bg-success-soft text-success",
            state === "now" && "border-[3px] border-ground bg-accent outline outline-1 outline-accent",
            state === "todo" && "border-2 border-muted bg-ground",
            state === "cancelled" && "border-2 border-line bg-ground",
          )}
        >
          {state === "done" ? <Check className="size-[10px]" strokeWidth={3.5} /> : null}
        </span>
      </div>

      <div className={cn("min-w-0", last ? "pb-0" : "pb-5")}>
        {open ? (
          <article className="flex flex-col gap-3.5 rounded-2xl bg-bg bg-(image:--panel-sheen) p-4 shadow-group">
            <div>
              <h2 className="m-0 text-[19px] leading-tight font-semibold tracking-[-0.01em]">{v.customerName}</h2>
              <p className="sr-only">{range}</p>
              <div className="mt-2 flex items-start gap-2 text-[15px]">
                <MapPin className="mt-[3px] size-4 shrink-0 text-muted" aria-hidden="true" />
                <span>
                  {v.address}
                  <span className="block text-[13px] text-muted">{[[v.postalCode, v.city].filter(Boolean).join(" "), v.areaName].filter(Boolean).join(" · ")}</span>
                </span>
              </div>
            </div>
            {v.checklist || v.siteNotes ? (
              <div className="flex flex-col gap-3 border-t border-line-soft pt-3.5">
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
                    <Info className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
                    <div>
                      <div className="font-semibold">{t("my.notes")}</div>
                      <p className="m-0 whitespace-pre-line text-muted">{v.siteNotes}</p>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}
            {status}
            {action}
          </article>
        ) : (
          <article className="flex flex-col gap-2 pt-2.5">
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <h2 className={cn("m-0 truncate text-[16px] font-semibold", state === "done" || cancelled ? "text-muted" : "text-text")}>{v.customerName}</h2>
                <p className="sr-only">{range}</p>
                <p className="m-0 truncate text-[13px] text-muted">{v.address}</p>
              </div>
              {cancelled ? <Chip>{t("my.cancelled")}</Chip> : null}
            </div>
            {status}
            {action ? <div>{action}</div> : null}
          </article>
        )}
      </div>
    </li>
  );
}
