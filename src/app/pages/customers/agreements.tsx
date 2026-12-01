import { Plus, Repeat } from "lucide-react";
import { useState } from "react";
import { useMembers } from "@/app/data";
import { useReadySession } from "@/app/session";
import type { Site } from "@/app/setupData";
import { useEndAgreement, useSaveAgreement, type Agreement, type AgreementInput } from "@/app/visits";
import { showToast } from "@/components/Toast";
import { Chip } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CheckChip, Field, Input, Segmented, Select, Textarea } from "@/components/ui/field";
import { FormSheet } from "@/components/ui/sheet";
import { errorText, formatDuration, type Lang, type Translate } from "@/i18n";
import { useI18n } from "@/i18n/useI18n";
import { formatDate, formatDayShort, localDate, weekdayName } from "@/lib/datetime";
import { errorCode } from "@/lib/errors";
import { DURATION_CHOICES, formatClock, parseClock } from "@/lib/planning";
import { nextOccurrences, scheduleProblems, type Nth, type Recurrence, type Weekday } from "@/lib/recurrence";

const WEEKDAYS: Weekday[] = [1, 2, 3, 4, 5, 6, 7];
const NTHS: Nth[] = [1, 2, 3, 4, -1];
const nthKey = (n: Nth) => (n === -1 ? "agreement.nthLast" : (`agreement.nth${n}` as const));

/** "Joka viikko · ti, to" / "Kuun ensimmäinen maanantai" */
export function describeRecurrence(r: Recurrence, t: Translate, lang: Lang): string {
  if (r.kind === "monthly") {
    return t("agreement.monthlyText", { nth: t(nthKey(r.nth)), weekday: weekdayName(r.weekday, lang, "long") });
  }
  const every = r.intervalWeeks === 1 ? t("agreement.everyWeek") : t("agreement.everyNWeeks", { n: r.intervalWeeks });
  return `${every} · ${r.weekdays.map((d) => weekdayName(d, lang, "short")).join(", ")}`;
}

/** The recurring visits on one site card. */
export function SiteAgreements({
  site,
  agreements,
  editable,
  cleanerName,
}: {
  site: Site;
  agreements: Agreement[];
  editable: boolean;
  cleanerName: (id: string) => string | null;
}) {
  const { t, lang } = useI18n();
  const [sheet, setSheet] = useState<Agreement | "new" | null>(null);
  const active = agreements.filter((a) => !a.archivedAt);
  const headingId = `agreements-${site.id}`;

  return (
    <section aria-labelledby={headingId} className="ml-12 flex flex-col gap-2.5 border-t border-line-soft pt-3">
      <h4 id={headingId} className="m-0 text-[13px] font-semibold text-muted">
        {t("agreement.title")}
      </h4>
      {active.length === 0 ? <p className="m-0 text-sm text-muted">{t("agreement.none")}</p> : null}
      {active.map((a) => (
        <div key={a.id} className="flex items-center gap-3">
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-fill text-muted">
            <Repeat className="size-4" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[15px] font-medium">{describeRecurrence(a.recurrence, t, lang)}</div>
            <div className="text-[13px] text-muted">
              <span className="tabular">{t("agreement.at", { time: formatClock(a.startMin) })}</span>
              {" · "}
              {formatDuration(a.durationMin)}
              {" · "}
              {(a.defaultCleanerId && cleanerName(a.defaultCleanerId)) ?? t("agreement.noCleaner")}
            </div>
          </div>
          {a.endsOn ? <Chip>{t("agreement.endsChip", { date: formatDate(a.endsOn, lang) })}</Chip> : null}
          {editable ? (
            <Button variant="gray" size="sm" onClick={() => setSheet(a)} aria-label={`${t("customer.edit")}: ${describeRecurrence(a.recurrence, t, lang)}`}>
              {t("customer.edit")}
            </Button>
          ) : null}
        </div>
      ))}
      {editable ? (
        <Button variant="plain" size="sm" className="-ml-2 w-fit" onClick={() => setSheet("new")}>
          <Plus aria-hidden="true" />
          {t("agreement.add")}
        </Button>
      ) : null}
      {sheet ? <AgreementSheet site={site} agreement={sheet === "new" ? null : sheet} onClose={() => setSheet(null)} /> : null}
    </section>
  );
}

interface Draft {
  kind: "weekly" | "monthly";
  interval: number;
  weekdays: Weekday[];
  nth: Nth;
  weekday: Weekday;
  start: string;
  duration: number;
  cleanerId: string;
  startsOn: string;
  endsOn: string;
  notes: string;
}

function toDraft(a: Agreement | null, site: Site, today: string): Draft {
  const r = a?.recurrence;
  return {
    kind: r?.kind ?? "weekly",
    interval: r?.kind === "weekly" ? r.intervalWeeks : 1,
    weekdays: r?.kind === "weekly" ? r.weekdays : [],
    nth: r?.kind === "monthly" ? r.nth : 1,
    weekday: r?.kind === "monthly" ? r.weekday : 1,
    start: formatClock(a?.startMin ?? site.windowStartMin ?? 480),
    duration: a?.durationMin ?? site.defaultDurationMin,
    cleanerId: a?.defaultCleanerId ?? "",
    startsOn: a?.startsOn ?? today,
    endsOn: a?.endsOn ?? "",
    notes: a?.notes ?? "",
  };
}

const recurrenceOf = (d: Draft): Recurrence =>
  d.kind === "weekly" ? { kind: "weekly", intervalWeeks: d.interval, weekdays: d.weekdays } : { kind: "monthly", nth: d.nth, weekday: d.weekday };

function AgreementSheet({ site, agreement, onClose }: { site: Site; agreement: Agreement | null; onClose: () => void }) {
  const { t, lang } = useI18n();
  const s = useReadySession();
  const companyId = s.current.company.id;
  const today = localDate(new Date(), s.current.company.timeZone);
  const members = useMembers(companyId);
  const save = useSaveAgreement(companyId, site.customerId);
  const end = useEndAgreement(companyId, site.customerId);
  const [d, setD] = useState<Draft>(() => toDraft(agreement, site, today));
  const [errors, setErrors] = useState<{ start?: string; weekdays?: string; startsOn?: string; endsOn?: string; form?: string }>({});
  const set = (patch: Partial<Draft>) => setD((x) => ({ ...x, ...patch }));

  const cleaners = (members.data ?? []).filter((m) => m.roles.includes("cleaner"));
  const durations = DURATION_CHOICES.includes(d.duration) ? DURATION_CHOICES : [...DURATION_CHOICES, d.duration].sort((a, b) => a - b);
  const schedule = { recurrence: recurrenceOf(d), startsOn: d.startsOn || today, endsOn: d.endsOn || null };
  const problems = scheduleProblems(schedule);
  const preview = problems.length ? [] : nextOccurrences(schedule, today, 6);

  function submit() {
    const startMin = parseClock(d.start);
    const next: typeof errors = {};
    if (startMin === null || startMin >= 1440) next.start = t("agreement.invalidTime");
    if (!d.startsOn) next.startsOn = t("agreement.startRequired");
    for (const p of problems) {
      if (p === "noWeekdays") next.weekdays = t("agreement.noWeekdays");
      if (p === "endBeforeStart") next.endsOn = t("agreement.endBeforeStart");
    }
    setErrors(next);
    if (Object.keys(next).length) return;
    const input: AgreementInput = {
      recurrence: schedule.recurrence,
      startMin: startMin!,
      durationMin: d.duration,
      defaultCleanerId: d.cleanerId || null,
      startsOn: d.startsOn,
      endsOn: d.endsOn || null,
      notes: d.notes,
    };
    save.mutate(
      { id: agreement?.id ?? null, siteId: site.id, agreement: input },
      {
        onSuccess: (count) => {
          showToast(t("agreement.saved", { count }));
          onClose();
        },
        onError: (e) => setErrors({ form: errorText(t, errorCode(e)) }),
      },
    );
  }

  return (
    <FormSheet
      title={agreement ? t("agreement.editTitle") : t("agreement.newTitle")}
      description={site.address}
      submitLabel={t("common.save")}
      busy={save.isPending}
      error={errors.form ?? null}
      onSubmit={submit}
      onClose={onClose}
      wide
      extraActions={
        agreement ? (
          <Button
            variant="destructive-tinted"
            disabled={end.isPending}
            onClick={() =>
              end.mutate(agreement.id, {
                onSuccess: () => {
                  showToast(t("agreement.ended"));
                  onClose();
                },
                onError: (e) => setErrors({ form: errorText(t, errorCode(e)) }),
              })
            }
          >
            {t("agreement.end")}
          </Button>
        ) : null
      }
    >
      <div className="flex flex-col items-start gap-2">
        <span className="px-1 text-[13px] font-semibold text-muted">{t("agreement.pattern")}</span>
        <Segmented
          label={t("agreement.pattern")}
          value={d.kind}
          options={[
            { value: "weekly", label: t("agreement.weekly") },
            { value: "monthly", label: t("agreement.monthly") },
          ]}
          onChange={(kind) => set({ kind })}
        />
      </div>

      {d.kind === "weekly" ? (
        <>
          <fieldset className="m-0 flex flex-col gap-2 border-0 p-0" aria-describedby={errors.weekdays ? "weekdays-error" : undefined}>
            <legend className="mb-2 px-1 text-[13px] font-semibold text-muted">{t("agreement.weekdays")}</legend>
            <div className="flex flex-wrap gap-2">
              {WEEKDAYS.map((wd) => (
                <CheckChip
                  key={wd}
                  checked={d.weekdays.includes(wd)}
                  onChange={(on) => set({ weekdays: on ? [...d.weekdays, wd].sort() : d.weekdays.filter((x) => x !== wd) })}
                >
                  {weekdayName(wd, lang, "short")}
                </CheckChip>
              ))}
            </div>
            {errors.weekdays ? (
              <p id="weekdays-error" className="m-0 px-1 text-[13px] text-danger">
                {errors.weekdays}
              </p>
            ) : null}
          </fieldset>
          <Field label={t("agreement.interval")}>
            {(p) => (
              <Select {...p} value={d.interval} onChange={(e) => set({ interval: Number(e.target.value) })}>
                {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                  <option key={n} value={n}>
                    {n === 1 ? t("agreement.everyWeek") : t("agreement.everyNWeeks", { n })}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("agreement.which")}>
            {(p) => (
              <Select {...p} value={d.nth} onChange={(e) => set({ nth: Number(e.target.value) as Nth })}>
                {NTHS.map((n) => (
                  <option key={n} value={n}>
                    {t(nthKey(n))}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label={t("agreement.weekday")}>
            {(p) => (
              <Select {...p} value={d.weekday} onChange={(e) => set({ weekday: Number(e.target.value) as Weekday })}>
                {WEEKDAYS.map((wd) => (
                  <option key={wd} value={wd}>
                    {weekdayName(wd, lang, "long")}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <Field label={t("agreement.startTime")} error={errors.start ?? null}>
          {(p) => <Input {...p} inputMode="numeric" value={d.start} onChange={(e) => set({ start: e.target.value })} />}
        </Field>
        <Field label={t("agreement.duration")}>
          {(p) => (
            <Select {...p} value={d.duration} onChange={(e) => set({ duration: Number(e.target.value) })}>
              {durations.map((m) => (
                <option key={m} value={m}>
                  {formatDuration(m)}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label={t("agreement.cleaner")}>
          {(p) => (
            <Select {...p} value={d.cleanerId} onChange={(e) => set({ cleanerId: e.target.value })}>
              <option value="">{t("agreement.noCleaner")}</option>
              {cleaners.map((m) => (
                <option key={m.userId} value={m.userId}>
                  {m.displayName}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("agreement.startsOn")} error={errors.startsOn ?? null}>
          {(p) => <Input {...p} type="date" value={d.startsOn} onChange={(e) => set({ startsOn: e.target.value })} />}
        </Field>
        <Field label={t("agreement.endsOn")} hint={t("agreement.endsOnHint")} error={errors.endsOn ?? null}>
          {(p) => <Input {...p} type="date" value={d.endsOn} onChange={(e) => set({ endsOn: e.target.value })} />}
        </Field>
      </div>

      <Field label={t("agreement.notes")}>
        {(p) => <Textarea {...p} value={d.notes} onChange={(e) => set({ notes: e.target.value })} maxLength={500} />}
      </Field>

      <section aria-labelledby="preview-h" className="flex flex-col gap-2 rounded-2xl bg-fill px-4 py-3.5">
        <h3 id="preview-h" className="m-0 text-[13px] font-semibold text-muted">
          {t("agreement.preview")}
        </h3>
        {preview.length ? (
          <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0" aria-live="polite">
            {preview.map((date) => (
              <li key={date} className="rounded-full bg-bg px-3 py-1 text-[13px] font-medium tabular shadow-group">
                {formatDayShort(date, lang)}
              </li>
            ))}
          </ul>
        ) : (
          <p className="m-0 text-sm text-muted">{problems.length ? "–" : t("agreement.previewNone")}</p>
        )}
      </section>
    </FormSheet>
  );
}
