import { useState } from "react";
import { useReadySession } from "@/app/session";
import { useCleaners, useReportAbsence } from "@/app/visits";
import { showToast } from "@/components/Toast";
import { Field, Input, Select } from "@/components/ui/field";
import { FormSheet } from "@/components/ui/sheet";
import { errorText } from "@/i18n";
import { useI18n } from "@/i18n/useI18n";
import { daysBetween } from "@/lib/recurrence";
import { errorCode } from "@/lib/errors";
import { localDate } from "@/lib/datetime";

/** The office marks a cleaner away for some days. Only the dates are stored. */
export function AbsenceSheet({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  const s = useReadySession();
  const companyId = s.current.company.id;
  const today = localDate(new Date(), s.current.company.timeZone);
  const cleaners = useCleaners(companyId);
  const report = useReportAbsence(companyId);
  const [userId, setUserId] = useState("");
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [errors, setErrors] = useState<{ person?: string; to?: string; form?: string }>({});

  function submit() {
    const next: typeof errors = {};
    if (!userId) next.person = t("absence.personRequired");
    if (!from || !to || to < from) next.to = t("absence.endBeforeStart");
    else if (daysBetween(from, to) > 60) next.to = t("absence.tooLong");
    setErrors(next);
    if (Object.keys(next).length) return;
    const name = cleaners.data?.find((c) => c.id === userId)?.name ?? "";
    report.mutate(
      { userId, from, to },
      {
        onSuccess: (count) => {
          showToast(t("absence.reported", { name, count }));
          onClose();
        },
        onError: (e) => setErrors({ form: errorText(t, errorCode(e)) }),
      },
    );
  }

  return (
    <FormSheet
      title={t("absence.title")}
      description={t("absence.privacy")}
      submitLabel={t("today.reportAbsence")}
      busy={report.isPending}
      error={errors.form ?? null}
      onSubmit={submit}
      onClose={onClose}
    >
      <Field label={t("absence.person")} error={errors.person ?? null}>
        {(p) => (
          <Select {...p} value={userId} onChange={(e) => setUserId(e.target.value)}>
            <option value="">{t("absence.choose")}</option>
            {(cleaners.data ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("absence.from")}>
          {(p) => (
            <Input
              {...p}
              type="date"
              value={from}
              onChange={(e) => {
                setFrom(e.target.value);
                if (to < e.target.value) setTo(e.target.value);
              }}
            />
          )}
        </Field>
        <Field label={t("absence.to")} error={errors.to ?? null}>
          {(p) => <Input {...p} type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />}
        </Field>
      </div>
    </FormSheet>
  );
}
