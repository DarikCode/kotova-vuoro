import { PersonAvatar } from "@/app/PersonAvatar";
import { ChevronLeft } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router";
import { useMembers } from "@/app/data";
import { useReadySession } from "@/app/session";
import { DEFAULT_WORKER, useAreas, useSaveWorkerProfile, useSkills, useWorkerProfile, type WorkerProfile } from "@/app/setupData";
import { showToast } from "@/components/Toast";
import { Chip } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SectionHeader } from "@/components/ui/card";
import { CheckChip, Field, Input, Select, Textarea } from "@/components/ui/field";
import { errorText } from "@/i18n";
import { useI18n } from "@/i18n/useI18n";
import { errorCode } from "@/lib/errors";
import { formatHours, parseHours } from "@/lib/planning";
import { canManagePeople } from "@/lib/roles";

interface FormState {
  homeAreaId: string;
  skillIds: string[];
  weekly: string;
  preferred: string;
  daily: string;
  start: string;
  end: string;
  phone: string;
  notes: string;
}

const toForm = (w: WorkerProfile, lang: "fi" | "en"): FormState => ({
  homeAreaId: w.homeAreaId ?? "",
  skillIds: w.skillIds,
  weekly: formatHours(w.weeklyMaxMin, lang),
  preferred: w.preferredWeeklyMin === null ? "" : formatHours(w.preferredWeeklyMin, lang),
  daily: formatHours(w.dailyMaxMin, lang),
  start: w.employmentStart ?? "",
  end: w.employmentEnd ?? "",
  phone: w.phone ?? "",
  notes: w.notes ?? "",
});

export function PersonPage() {
  const { t, lang } = useI18n();
  const { userId = "" } = useParams();
  const s = useReadySession();
  const companyId = s.current.company.id;
  const editable = canManagePeople(s.current.roles);
  const members = useMembers(companyId);
  const member = members.data?.find((m) => m.userId === userId);
  const worker = useWorkerProfile(companyId, userId);
  const areas = useAreas(companyId);
  const skills = useSkills(companyId);
  const save = useSaveWorkerProfile(companyId, userId);
  const [form, setForm] = useState<FormState>(() => toForm(DEFAULT_WORKER, lang));
  const [errors, setErrors] = useState<Partial<Record<"weekly" | "preferred" | "daily" | "end" | "form", string>>>({});

  useEffect(() => {
    if (worker.data) setForm(toForm(worker.data, lang));
  }, [worker.data, lang]);

  if (members.isPending) return <p className="text-muted">{t("common.loading")}</p>;
  if (!member) {
    return (
      <div className="flex flex-col gap-4">
        <BackLink />
        <p className="text-muted">{t("error.not_found")}</p>
      </div>
    );
  }

  const set = (patch: Partial<FormState>) => setForm((f) => ({ ...f, ...patch }));

  function submit(e: FormEvent) {
    e.preventDefault();
    const weekly = parseHours(form.weekly);
    const preferred = parseHours(form.preferred);
    const daily = parseHours(form.daily);
    const next: typeof errors = {};
    if (weekly === null || Number.isNaN(weekly)) next.weekly = t("worker.invalidHours");
    else if (weekly < 60 || weekly > 3600) next.weekly = t("worker.weeklyRange");
    if (preferred !== null && (Number.isNaN(preferred) || preferred > 3600)) next.preferred = t("worker.invalidHours");
    if (daily === null || Number.isNaN(daily)) next.daily = t("worker.invalidHours");
    else if (daily < 60 || daily > 960) next.daily = t("worker.dailyRange");
    if (form.start && form.end && form.end < form.start) next.end = t("worker.endBeforeStart");
    setErrors(next);
    if (Object.keys(next).length) return;
    save.mutate(
      {
        homeAreaId: form.homeAreaId || null,
        skillIds: form.skillIds,
        weeklyMaxMin: weekly!,
        preferredWeeklyMin: preferred,
        dailyMaxMin: daily!,
        employmentStart: form.start || null,
        employmentEnd: form.end || null,
        phone: form.phone,
        notes: form.notes,
      },
      { onSuccess: () => showToast(t("worker.saved")), onError: (err) => setErrors({ form: errorText(t, errorCode(err)) }) },
    );
  }

  return (
    <div className="flex max-w-[720px] flex-col gap-6">
      <BackLink />
      <header className="flex items-center gap-4">
        <PersonAvatar userId={member.userId} name={member.displayName} size={64} />
        <div className="min-w-0">
          <h1 className="m-0 truncate text-[28px] leading-tight font-bold tracking-[-0.025em]">{member.displayName}</h1>
          <div className="truncate text-[15px] text-muted">{member.email}</div>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {member.roles.map((r) => (
              <Chip key={r} tone={r === "owner" || r === "admin" ? "accent" : "neutral"}>
                {t(`role.${r}`)}
              </Chip>
            ))}
          </div>
        </div>
      </header>

      <form onSubmit={submit} noValidate className="flex flex-col gap-3" aria-labelledby="work-h">
        <SectionHeader id="work-h">{t("worker.title")}</SectionHeader>
        <fieldset disabled={!editable || worker.isPending} className="m-0 flex flex-col gap-5 rounded-2xl border-0 bg-bg p-5 shadow-group">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("worker.homeArea")}>
              {(p) => (
                <Select {...p} value={form.homeAreaId} onChange={(e) => set({ homeAreaId: e.target.value })}>
                  <option value="">{t("worker.noArea")}</option>
                  {(areas.data ?? []).map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label={t("worker.phone")}>
              {(p) => <Input {...p} type="tel" autoComplete="off" value={form.phone} onChange={(e) => set({ phone: e.target.value })} maxLength={30} />}
            </Field>
          </div>

          <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
            <legend className="mb-2 px-1 text-[13px] font-semibold text-muted">{t("worker.skills")}</legend>
            <div className="flex flex-wrap gap-2">
              {(skills.data ?? []).length === 0 ? <span className="px-1 text-sm text-muted">{t("worker.noSkills")}</span> : null}
              {(skills.data ?? []).map((k) => (
                <CheckChip
                  key={k.id}
                  checked={form.skillIds.includes(k.id)}
                  disabled={!editable}
                  onChange={(on) => set({ skillIds: on ? [...form.skillIds, k.id] : form.skillIds.filter((x) => x !== k.id) })}
                >
                  {k.name}
                </CheckChip>
              ))}
            </div>
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-3">
            <Field label={t("worker.weeklyMax")} hint={t("worker.hoursHint")} error={errors.weekly ?? null}>
              {(p) => <Input {...p} inputMode="decimal" value={form.weekly} onChange={(e) => set({ weekly: e.target.value })} />}
            </Field>
            <Field label={t("worker.preferred")} error={errors.preferred ?? null}>
              {(p) => <Input {...p} inputMode="decimal" value={form.preferred} onChange={(e) => set({ preferred: e.target.value })} />}
            </Field>
            <Field label={t("worker.dailyMax")} error={errors.daily ?? null}>
              {(p) => <Input {...p} inputMode="decimal" value={form.daily} onChange={(e) => set({ daily: e.target.value })} />}
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("worker.start")}>
              {(p) => <Input {...p} type="date" value={form.start} onChange={(e) => set({ start: e.target.value })} />}
            </Field>
            <Field label={t("worker.end")} error={errors.end ?? null}>
              {(p) => <Input {...p} type="date" value={form.end} onChange={(e) => set({ end: e.target.value })} />}
            </Field>
          </div>

          <Field label={t("worker.notes")}>
            {(p) => <Textarea {...p} value={form.notes} onChange={(e) => set({ notes: e.target.value })} maxLength={500} />}
          </Field>

          {errors.form ? (
            <p role="alert" className="m-0 rounded-xl bg-danger-soft px-3.5 py-2.5 text-sm text-danger">
              {errors.form}
            </p>
          ) : null}
          {editable ? (
            <div className="flex justify-end">
              <Button type="submit" disabled={save.isPending}>
                {save.isPending ? t("common.saving") : t("common.save")}
              </Button>
            </div>
          ) : (
            <p className="m-0 text-[13px] text-muted">{t("worker.readOnly")}</p>
          )}
        </fieldset>
      </form>
    </div>
  );
}

function BackLink() {
  const { t } = useI18n();
  return (
    <Link to="/people" className="inline-flex w-fit items-center gap-0.5 text-[15px] font-medium no-underline">
      <ChevronLeft className="size-5" aria-hidden="true" />
      {t("people.title")}
    </Link>
  );
}
