import { useMemo, useState, type FormEvent } from "react";
import { useActivity, useUpdateCompany } from "@/app/data";
import { useReadySession } from "@/app/session";
import { showToast } from "@/components/Toast";
import { Button } from "@/components/ui/button";
import { Group, GroupRow, LargeTitle, SectionHeader } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/field";
import { errorText, type MessageKey } from "@/i18n";
import { useI18n } from "@/i18n/useI18n";
import { formatDateTime } from "@/lib/datetime";
import { errorCode } from "@/lib/errors";
import { canEditCompany, canReadActivity } from "@/lib/roles";

const COMMON_ZONES = ["Europe/Helsinki", "Europe/Stockholm", "Europe/Tallinn", "Europe/Oslo", "Europe/Berlin", "UTC"];

function timeZones(current: string): string[] {
  const all = typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : COMMON_ZONES;
  return [...new Set([current, ...COMMON_ZONES, ...all])];
}

export function SettingsPage() {
  const { t, lang } = useI18n();
  const s = useReadySession();
  const { company, roles } = s.current;
  const editable = canEditCompany(roles);
  const update = useUpdateCompany(company.id);
  const activity = useActivity(company.id, canReadActivity(roles));
  const zones = useMemo(() => timeZones(company.timeZone), [company.timeZone]);

  const [name, setName] = useState(company.name);
  const [zone, setZone] = useState(company.timeZone);
  const [locale, setLocale] = useState<string>(company.locale);
  const [error, setError] = useState<string | null>(null);
  const dirty = name.trim() !== company.name || zone !== company.timeZone || locale !== company.locale;

  function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    update.mutate(
      { name: name.trim(), timeZone: zone, locale },
      { onSuccess: () => showToast(t("common.saved")), onError: (err) => setError(errorText(t, errorCode(err))) },
    );
  }

  return (
    <div className="flex max-w-[720px] flex-col gap-6">
      <LargeTitle title={t("settings.title")} />

      <form onSubmit={submit} className="flex flex-col gap-3" aria-labelledby="company-h">
        <SectionHeader id="company-h">{t("settings.company")}</SectionHeader>
        <div className="flex flex-col gap-4 rounded-2xl bg-bg p-5 shadow-group">
          <Field label={t("settings.name")}>
            {(p) => <Input {...p} value={name} disabled={!editable} onChange={(e) => setName(e.target.value)} minLength={2} maxLength={120} />}
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("settings.timeZone")}>
              {(p) => (
                <Select {...p} value={zone} disabled={!editable} onChange={(e) => setZone(e.target.value)}>
                  {zones.map((z) => (
                    <option key={z} value={z}>
                      {z.replaceAll("_", " ")}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label={t("settings.language")}>
              {(p) => (
                <Select {...p} value={locale} disabled={!editable} onChange={(e) => setLocale(e.target.value)}>
                  <option value="fi">{t("language.fi")}</option>
                  <option value="en">{t("language.en")}</option>
                  <option value="sv">{t("language.sv")}</option>
                </Select>
              )}
            </Field>
          </div>
          {error ? (
            <p role="alert" className="m-0 rounded-xl bg-danger-soft px-3.5 py-2.5 text-sm text-danger">
              {error}
            </p>
          ) : null}
          {editable ? (
            <div className="flex justify-end">
              <Button type="submit" disabled={!dirty || name.trim().length < 2 || update.isPending}>
                {update.isPending ? t("common.saving") : t("common.save")}
              </Button>
            </div>
          ) : (
            <p className="m-0 text-[13px] text-muted">{t("settings.readOnly")}</p>
          )}
        </div>
      </form>

      {canReadActivity(roles) ? (
        <section aria-labelledby="activity-h" className="flex flex-col gap-2">
          <SectionHeader id="activity-h">{t("settings.activity")}</SectionHeader>
          <Group>
            {activity.data?.length === 0 ? <GroupRow className="text-muted">{t("settings.activityEmpty")}</GroupRow> : null}
            {(activity.data ?? []).map((a) => (
              <GroupRow key={a.id}>
                <span className="min-w-0 flex-1">
                  {t(`activity.${a.kind}` as MessageKey, { actor: a.actorName ?? t("activity.someone"), subject: a.subject ?? "" })}
                </span>
                <time dateTime={a.at} className="shrink-0 text-[13px] text-muted tabular">
                  {formatDateTime(new Date(a.at), company.timeZone, lang)}
                </time>
              </GroupRow>
            ))}
          </Group>
        </section>
      ) : null}
    </div>
  );
}
