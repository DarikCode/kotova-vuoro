import { Plus, X } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router";
import { useActivity, useUpdateCompany } from "@/app/data";
import { useReadySession } from "@/app/session";
import {
  travelKey,
  useAddArea,
  useAddSkill,
  useAreas,
  useDeleteArea,
  useDeleteSkill,
  useSetTravelTime,
  useSkills,
  useTravelTimes,
  type Area,
  type Skill,
} from "@/app/setupData";
import { showToast } from "@/components/Toast";
import { Button } from "@/components/ui/button";
import { Group, GroupRow, LargeTitle, SectionHeader } from "@/components/ui/card";
import { Field, Input, Segmented, Select } from "@/components/ui/field";
import { ConfirmDialog } from "@/components/ui/sheet";
import { errorText, type MessageKey } from "@/i18n";
import { fi as DICT_FI } from "@/i18n/fi";
import { useI18n } from "@/i18n/useI18n";
import { formatDateTime } from "@/lib/datetime";
import { errorCode } from "@/lib/errors";
import { canEditCompany, canReadActivity } from "@/lib/roles";

type Tab = "company" | "areas" | "travel" | "activity";
const COMMON_ZONES = ["Europe/Helsinki", "Europe/Stockholm", "Europe/Tallinn", "Europe/Oslo", "Europe/Berlin", "UTC"];

export function SettingsPage() {
  const { t } = useI18n();
  const s = useReadySession();
  const [params, setParams] = useSearchParams();
  const showActivity = canReadActivity(s.current.roles);
  const tabs: { value: Tab; label: string }[] = [
    { value: "company", label: t("settings.tabCompany") },
    { value: "areas", label: t("settings.tabAreas") },
    { value: "travel", label: t("settings.tabTravel") },
    ...(showActivity ? [{ value: "activity" as const, label: t("settings.tabActivity") }] : []),
  ];
  const wanted = params.get("tab") as Tab | null;
  const tab: Tab = tabs.some((x) => x.value === wanted) ? wanted! : "company";

  return (
    <div className="flex max-w-[820px] flex-col gap-6">
      <LargeTitle title={t("settings.title")} />
      <div className="overflow-x-auto">
        <Segmented<Tab> label={t("settings.tabs")} value={tab} options={tabs} onChange={(v) => setParams({ tab: v }, { replace: true })} />
      </div>
      {tab === "company" ? <CompanyForm /> : null}
      {tab === "areas" ? <AreasAndSkills /> : null}
      {tab === "travel" ? <TravelGrid /> : null}
      {tab === "activity" ? <Activity /> : null}
    </div>
  );
}

function CompanyForm() {
  const { t } = useI18n();
  const s = useReadySession();
  const { company, roles } = s.current;
  const editable = canEditCompany(roles);
  const update = useUpdateCompany(company.id);
  const zones = useMemo(() => {
    const all = typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : COMMON_ZONES;
    return [...new Set([company.timeZone, ...COMMON_ZONES, ...all])];
  }, [company.timeZone]);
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
    <form onSubmit={submit} className="flex flex-col gap-4 rounded-2xl bg-bg p-5 shadow-group">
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
    </form>
  );
}

/** Add-by-name row used for both areas and skills. */
function AddByName({ label, placeholder, busy, onAdd }: { label: string; placeholder: string; busy: boolean; onAdd: (name: string) => Promise<boolean> }) {
  const [name, setName] = useState("");
  return (
    <form
      className="flex gap-2"
      onSubmit={async (e) => {
        e.preventDefault();
        if (name.trim() && (await onAdd(name.trim()))) setName("");
      }}
    >
      <Input aria-label={label} placeholder={placeholder} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} className="flex-1" />
      <Button type="submit" variant="tinted" disabled={busy || !name.trim()}>
        <Plus aria-hidden="true" />
        {label}
      </Button>
    </form>
  );
}

function AreasAndSkills() {
  const { t } = useI18n();
  const s = useReadySession();
  const companyId = s.current.company.id;
  const editable = canEditCompany(s.current.roles);
  const areas = useAreas(companyId);
  const skills = useSkills(companyId);
  const addArea = useAddArea(companyId);
  const delArea = useDeleteArea(companyId);
  const addSkill = useAddSkill(companyId);
  const delSkill = useDeleteSkill(companyId);
  const [confirmArea, setConfirmArea] = useState<Area | null>(null);
  const [confirmSkill, setConfirmSkill] = useState<Skill | null>(null);

  const add = (m: typeof addArea, okKey: MessageKey) => (name: string) =>
    m
      .mutateAsync(name)
      .then(() => (showToast(t(okKey, { name })), true))
      .catch((e: unknown) => (showToast(errorText(t, errorCode(e)), "error"), false));

  return (
    <div className="flex flex-col gap-7">
      <section aria-labelledby="areas-h" className="flex flex-col gap-2">
        <SectionHeader id="areas-h">{t("areas.title")}</SectionHeader>
        <p className="m-0 px-1 text-[13px] text-muted">{t("areas.lead")}</p>
        <Group>
          {areas.data?.length === 0 ? <GroupRow className="text-muted">{t("areas.empty")}</GroupRow> : null}
          {(areas.data ?? []).map((a) => (
            <GroupRow key={a.id}>
              <span className="flex-1 font-medium">{a.name}</span>
              {editable ? (
                <Button variant="gray" size="icon-sm" aria-label={`${t("areas.delete")}: ${a.name}`} onClick={() => setConfirmArea(a)}>
                  <X aria-hidden="true" />
                </Button>
              ) : null}
            </GroupRow>
          ))}
        </Group>
        {editable ? <AddByName label={t("areas.add")} placeholder={t("areas.placeholder")} busy={addArea.isPending} onAdd={add(addArea, "areas.added")} /> : null}
      </section>

      <section aria-labelledby="skills-h" className="flex flex-col gap-2">
        <SectionHeader id="skills-h">{t("skills.title")}</SectionHeader>
        <p className="m-0 px-1 text-[13px] text-muted">{t("skills.lead")}</p>
        <div className="flex flex-wrap gap-2 rounded-2xl bg-bg p-4 shadow-group">
          {skills.data?.length === 0 ? <span className="text-muted">{t("skills.empty")}</span> : null}
          {(skills.data ?? []).map((k) => (
            <span key={k.id} className="inline-flex h-9 items-center gap-1 rounded-full bg-accent-soft pr-1 pl-3.5 text-sm font-semibold text-accent">
              {k.name}
              {editable ? (
                <button
                  type="button"
                  aria-label={t("skills.remove", { name: k.name })}
                  onClick={() => setConfirmSkill(k)}
                  className="grid size-7 place-items-center rounded-full hover:bg-accent-soft-2"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              ) : null}
            </span>
          ))}
        </div>
        {editable ? <AddByName label={t("skills.add")} placeholder={t("skills.placeholder")} busy={addSkill.isPending} onAdd={add(addSkill, "skills.added")} /> : null}
      </section>

      {confirmArea ? (
        <ConfirmDialog
          title={t("areas.deleteTitle", { name: confirmArea.name })}
          body={t("areas.deleteBody")}
          confirmLabel={t("areas.delete")}
          busy={delArea.isPending}
          onClose={() => setConfirmArea(null)}
          onConfirm={() =>
            delArea.mutate(confirmArea.id, {
              onSuccess: () => {
                showToast(t("areas.deleted", { name: confirmArea.name }));
                setConfirmArea(null);
              },
              onError: (e) => showToast(errorText(t, errorCode(e)), "error"),
            })
          }
        />
      ) : null}
      {confirmSkill ? (
        <ConfirmDialog
          title={t("skills.deleteTitle", { name: confirmSkill.name })}
          body={t("skills.deleteBody")}
          confirmLabel={t("skills.delete")}
          busy={delSkill.isPending}
          onClose={() => setConfirmSkill(null)}
          onConfirm={() =>
            delSkill.mutate(confirmSkill.id, {
              onSuccess: () => setConfirmSkill(null),
              onError: (e) => showToast(errorText(t, errorCode(e)), "error"),
            })
          }
        />
      ) : null}
    </div>
  );
}

function TravelGrid() {
  const { t } = useI18n();
  const s = useReadySession();
  const companyId = s.current.company.id;
  const editable = canEditCompany(s.current.roles);
  const areas = useAreas(companyId);
  const travel = useTravelTimes(companyId);
  const save = useSetTravelTime(companyId);
  const list = areas.data ?? [];

  function commit(from: Area, to: Area, text: string) {
    const current = travel.data?.get(travelKey(from.id, to.id)) ?? null;
    const trimmed = text.trim();
    const minutes = trimmed === "" ? null : Number(trimmed);
    if (minutes === current) return;
    if (minutes !== null && (!Number.isInteger(minutes) || minutes < 0 || minutes > 240)) {
      showToast(t("travel.invalid"), "error");
      return;
    }
    save.mutate(
      { from: from.id, to: to.id, minutes },
      { onSuccess: () => showToast(t("travel.saved")), onError: (e) => showToast(errorText(t, errorCode(e)), "error") },
    );
  }

  return (
    <section aria-labelledby="travel-h" className="flex flex-col gap-2">
      <SectionHeader id="travel-h">{t("travel.title")}</SectionHeader>
      <p className="m-0 px-1 text-[13px] text-muted">{t("travel.lead")}</p>
      {list.length < 2 ? (
        <div className="rounded-2xl bg-bg p-4 text-muted shadow-group">{t("travel.needAreas")}</div>
      ) : (
        <div className="overflow-x-auto rounded-2xl bg-bg pb-2 shadow-group">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr>
                <th className="sticky left-0 bg-bg" />
                {list.map((a) => (
                  <th key={a.id} scope="col" className="px-1 py-3 text-center text-xs font-semibold whitespace-nowrap text-muted">
                    {a.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {list.map((row, i) => (
                <tr key={row.id} className="border-t border-line-soft">
                  <th scope="row" className="sticky left-0 bg-bg px-4 py-1.5 text-left font-semibold whitespace-nowrap">
                    {row.name}
                  </th>
                  {list.map((col, j) => {
                    if (i === j) return <td key={col.id} className="text-center text-faint" aria-hidden="true">–</td>;
                    const value = travel.data?.get(travelKey(row.id, col.id));
                    // Only the upper triangle is editable; the lower one mirrors it.
                    if (j < i || !editable) {
                      return (
                        <td key={col.id} className="px-1 py-1.5 text-center text-muted tabular">
                          {value ?? ""}
                        </td>
                      );
                    }
                    return (
                      <td key={`${col.id}-${value ?? "none"}`} className="px-1 py-1.5">
                        <input
                          inputMode="numeric"
                          aria-label={t("travel.cell", { from: row.name, to: col.name })}
                          defaultValue={value ?? ""}
                          onBlur={(e) => commit(row, col, e.target.value)}
                          onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
                          className="h-9 w-14 rounded-lg bg-fill text-center text-sm tabular outline-none focus:bg-bg focus:shadow-[0_0_0_2px_var(--accent)]"
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function Activity() {
  const { t, lang } = useI18n();
  const s = useReadySession();
  const { company } = s.current;
  const activity = useActivity(company.id, true);
  return (
    <Group>
      {activity.data?.length === 0 ? <GroupRow className="text-muted">{t("settings.activityEmpty")}</GroupRow> : null}
      {(activity.data ?? []).map((a) => {
        const key = `activity.${a.kind}` as MessageKey;
        const text = key in DICT_FI ? t(key, { actor: a.actorName ?? t("activity.someone"), subject: a.subject ?? "" }) : `${a.kind}: ${a.subject ?? ""}`;
        return (
          <GroupRow key={a.id}>
            <span className="min-w-0 flex-1">{text}</span>
            <time dateTime={a.at} className="shrink-0 text-[13px] text-muted tabular">
              {formatDateTime(new Date(a.at), company.timeZone, lang)}
            </time>
          </GroupRow>
        );
      })}
    </Group>
  );
}

