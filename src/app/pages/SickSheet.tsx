import { useState } from "react";
import { useReadySession } from "@/app/session";
import { useReportAbsence } from "@/app/visits";
import { showToast } from "@/components/Toast";
import { Field, Input, Segmented } from "@/components/ui/field";
import { FormSheet } from "@/components/ui/sheet";
import { errorText } from "@/i18n";
import { useI18n } from "@/i18n/useI18n";
import { addDays, localDate } from "@/lib/datetime";
import { errorCode } from "@/lib/errors";
import { daysBetween } from "@/lib/recurrence";

type Length = "today" | "tomorrow" | "longer";

/** A cleaner reports sick from their phone: just the days, never why. */
export function SickSheet({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  const s = useReadySession();
  const companyId = s.current.company.id;
  const today = localDate(new Date(), s.current.company.timeZone);
  const report = useReportAbsence(companyId);
  const [length, setLength] = useState<Length>("today");
  const [until, setUntil] = useState(addDays(today, 2));
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  function submit() {
    const to = length === "today" ? today : length === "tomorrow" ? addDays(today, 1) : until;
    if (!to || to < today) return setError(t("absence.endBeforeStart"));
    if (daysBetween(today, to) > 60) return setError(t("absence.tooLong"));
    setError(null);
    report.mutate(
      { userId: s.profile.id, from: today, to },
      {
        onSuccess: () => {
          showToast(t("my.sickSent"));
          onClose();
        },
        onError: (e) => setFormError(errorText(t, errorCode(e))),
      },
    );
  }

  return (
    <FormSheet
      title={t("my.reportSick")}
      description={t("my.sickLead")}
      submitLabel={t("my.sickSend")}
      busy={report.isPending}
      error={formError}
      onSubmit={submit}
      onClose={onClose}
    >
      <div className="flex flex-col items-start gap-2">
        <span className="px-1 text-[13px] font-semibold text-muted">{t("my.sickDays")}</span>
        <Segmented
          label={t("my.sickDays")}
          value={length}
          options={[
            { value: "today", label: t("my.sickToday") },
            { value: "tomorrow", label: t("my.sickTomorrow") },
            { value: "longer", label: t("my.sickLonger") },
          ]}
          onChange={setLength}
        />
      </div>
      {length === "longer" ? (
        <Field label={t("my.sickUntil")} error={error}>
          {(p) => <Input {...p} type="date" min={today} value={until} onChange={(e) => setUntil(e.target.value)} />}
        </Field>
      ) : null}
    </FormSheet>
  );
}
