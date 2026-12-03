import { useState } from "react";
import { useFixVisitTimes } from "@/app/reports";
import { showToast } from "@/components/Toast";
import { Field, Input, Textarea } from "@/components/ui/field";
import { FormSheet } from "@/components/ui/sheet";
import { errorText } from "@/i18n";
import { useI18n } from "@/i18n/useI18n";
import { addDays, formatClock, formatDayShort, zonedTime } from "@/lib/datetime";
import { errorCode } from "@/lib/errors";
import type { HoursVisit } from "@/lib/hours";
import { parseClock } from "@/lib/planning";

/** Supervisors set a visit's check-in and check-out by hand, with a reason. */
export function FixTimesSheet({ visit, companyId, timeZone, onClose }: { visit: HoursVisit; companyId: string; timeZone: string; onClose: () => void }) {
  const { t, lang } = useI18n();
  const fix = useFixVisitTimes(companyId);
  const [inText, setIn] = useState(formatClock(visit.checkedInAt ?? visit.startsAt, timeZone));
  const [outText, setOut] = useState(formatClock(visit.checkedOutAt ?? visit.endsAt, timeZone));
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<{ in?: string; out?: string; reason?: string; form?: string }>({});

  const inMin = parseClock(inText);
  const outMin = parseClock(outText);
  const nextDay = inMin !== null && outMin !== null && outMin <= inMin;

  function submit() {
    const next = {
      ...(inMin === null ? { in: t("reports.fixInvalidClock") } : {}),
      ...(outMin === null ? { out: t("reports.fixInvalidClock") } : {}),
      ...(reason.trim().length < 5 ? { reason: t("reports.fixReasonShort") } : {}),
    };
    setErrors(next);
    if (Object.keys(next).length || inMin === null || outMin === null) return;
    const checkedIn = zonedTime(visit.onDate, inMin, timeZone);
    const checkedOut = zonedTime(nextDay ? addDays(visit.onDate, 1) : visit.onDate, outMin, timeZone);
    fix.mutate(
      { visitId: visit.id, checkedIn, checkedOut, reason },
      {
        onSuccess: () => {
          showToast(t("reports.fixSaved"));
          onClose();
        },
        onError: (e) => setErrors({ form: errorText(t, errorCode(e)) }),
      },
    );
  }

  return (
    <FormSheet
      title={t("reports.fixTitle")}
      description={t("reports.fixDescription", {
        customer: visit.customerName,
        date: formatDayShort(visit.onDate, lang),
        planned: `${formatClock(visit.startsAt, timeZone)}–${formatClock(visit.endsAt, timeZone)}`,
      })}
      submitLabel={t("reports.fixSubmit")}
      busy={fix.isPending}
      error={errors.form}
      onSubmit={submit}
      onClose={onClose}
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("reports.fixIn")} error={errors.in}>
          {(p) => <Input {...p} inputMode="numeric" value={inText} onChange={(e) => setIn(e.target.value)} />}
        </Field>
        <Field label={t("reports.fixOut")} error={errors.out} hint={nextDay ? t("reports.fixNextDay") : undefined}>
          {(p) => <Input {...p} inputMode="numeric" value={outText} onChange={(e) => setOut(e.target.value)} />}
        </Field>
      </div>
      <Field label={t("reports.fixReason")} error={errors.reason} hint={t("reports.fixReasonHint")}>
        {(p) => <Textarea {...p} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />}
      </Field>
    </FormSheet>
  );
}
