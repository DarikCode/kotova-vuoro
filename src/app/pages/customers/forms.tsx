import { useMemo, useState } from "react";
import { useMembers } from "@/app/data";
import { useReadySession } from "@/app/session";
import { useAreas, useSkills, type CustomerInput, type CustomerKind, type NoticeChannel, type SiteInput } from "@/app/setupData";
import { CheckChip, Field, Input, Segmented, Select, Textarea } from "@/components/ui/field";
import { formatDuration } from "@/i18n";
import { useI18n } from "@/i18n/useI18n";
import { looksLikeEmail } from "@/lib/people";
import { checkWindow, DURATION_CHOICES, formatClock } from "@/lib/planning";

// ---------------------------------------------------------------- customer

export const EMPTY_CUSTOMER: CustomerInput = {
  name: "",
  kind: "home",
  contactName: null,
  phone: null,
  email: null,
  language: "fi",
  noticeChannel: "sms",
  notes: null,
};

export function validateCustomer(c: CustomerInput, t: (k: "customer.nameRequired" | "customer.invalidEmail") => string) {
  const errors: { name?: string; email?: string } = {};
  if (!c.name.trim()) errors.name = t("customer.nameRequired");
  if (c.email?.trim() && !looksLikeEmail(c.email)) errors.email = t("customer.invalidEmail");
  return errors;
}

export function CustomerFields({
  value,
  onChange,
  errors,
}: {
  value: CustomerInput;
  onChange: (v: CustomerInput) => void;
  errors: { name?: string; email?: string };
}) {
  const { t } = useI18n();
  const set = (patch: Partial<CustomerInput>) => onChange({ ...value, ...patch });
  return (
    <>
      <div className="flex flex-col gap-1.5">
        <span className="px-1 text-[13px] font-semibold text-muted">{t("customer.kind")}</span>
        <div>
          <Segmented<CustomerKind>
            label={t("customer.kind")}
            value={value.kind}
            onChange={(kind) => set({ kind })}
            options={[
              { value: "home", label: t("customer.home") },
              { value: "business", label: t("customer.business") },
            ]}
          />
        </div>
      </div>
      <Field label={t("customer.name")} error={errors.name ?? null}>
        {(p) => <Input {...p} autoComplete="off" value={value.name} onChange={(e) => set({ name: e.target.value })} maxLength={120} />}
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("customer.contact")}>
          {(p) => <Input {...p} autoComplete="off" value={value.contactName ?? ""} onChange={(e) => set({ contactName: e.target.value })} maxLength={120} />}
        </Field>
        <Field label={t("customer.phone")}>
          {(p) => <Input {...p} type="tel" autoComplete="off" value={value.phone ?? ""} onChange={(e) => set({ phone: e.target.value })} maxLength={30} />}
        </Field>
      </div>
      <Field label={t("customer.email")} error={errors.email ?? null}>
        {(p) => <Input {...p} type="email" autoComplete="off" value={value.email ?? ""} onChange={(e) => set({ email: e.target.value })} maxLength={200} />}
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("customer.language")}>
          {(p) => (
            <Select {...p} value={value.language} onChange={(e) => set({ language: e.target.value as CustomerInput["language"] })}>
              <option value="fi">{t("language.fi")}</option>
              <option value="sv">{t("language.sv")}</option>
              <option value="en">{t("language.en")}</option>
            </Select>
          )}
        </Field>
        <Field label={t("customer.notice")}>
          {(p) => (
            <Select {...p} value={value.noticeChannel} onChange={(e) => set({ noticeChannel: e.target.value as NoticeChannel })}>
              <option value="sms">{t("customer.notice.sms")}</option>
              <option value="email">{t("customer.notice.email")}</option>
              <option value="none">{t("customer.notice.none")}</option>
            </Select>
          )}
        </Field>
      </div>
      <Field label={t("customer.notes")}>
        {(p) => <Textarea {...p} value={value.notes ?? ""} onChange={(e) => set({ notes: e.target.value })} maxLength={1000} />}
      </Field>
    </>
  );
}

// ---------------------------------------------------------------- site

export const EMPTY_SITE: SiteInput = {
  name: null,
  address: "",
  postalCode: null,
  city: "Helsinki",
  areaId: null,
  defaultDurationMin: 120,
  windowStartMin: null,
  windowEndMin: null,
  checklist: null,
  notes: null,
  skillIds: [],
  preferredIds: [],
  blockedIds: [],
  access: null,
};

/** The form keeps the time window as typed text; it is checked on submit. */
export interface SiteDraft {
  site: SiteInput;
  windowFrom: string;
  windowTo: string;
}

export const toDraft = (s: SiteInput): SiteDraft => ({
  site: s,
  windowFrom: s.windowStartMin === null ? "" : formatClock(s.windowStartMin),
  windowTo: s.windowEndMin === null ? "" : formatClock(s.windowEndMin),
});

/** Validates the draft; returns the site to save or the field errors. */
export function finishDraft(
  d: SiteDraft,
  t: (k: "site.addressRequired" | "site.windowError") => string,
): { site: SiteInput; errors: null } | { site: null; errors: { address?: string; window?: string } } {
  const errors: { address?: string; window?: string } = {};
  if (!d.site.address.trim()) errors.address = t("site.addressRequired");
  const w = checkWindow(d.windowFrom, d.windowTo);
  if (w.error) errors.window = t("site.windowError");
  if (Object.keys(errors).length) return { site: null, errors };
  return { site: { ...d.site, windowStartMin: w.start, windowEndMin: w.end }, errors: null };
}

export function SiteFields({
  draft,
  onChange,
  errors,
  showAccess,
}: {
  draft: SiteDraft;
  onChange: (d: SiteDraft) => void;
  errors: { address?: string; window?: string };
  showAccess: boolean;
}) {
  const { t } = useI18n();
  const s = useReadySession();
  const companyId = s.current.company.id;
  const areas = useAreas(companyId);
  const skills = useSkills(companyId);
  const members = useMembers(companyId);
  const cleaners = useMemo(() => (members.data ?? []).filter((m) => m.roles.includes("cleaner")), [members.data]);
  const site = draft.site;
  const set = (patch: Partial<SiteInput>) => onChange({ ...draft, site: { ...site, ...patch } });
  const toggle = (list: string[], id: string, on: boolean) => (on ? [...list, id] : list.filter((x) => x !== id));

  return (
    <>
      <Field label={t("site.address")} error={errors.address ?? null}>
        {(p) => <Input {...p} autoComplete="off" value={site.address} onChange={(e) => set({ address: e.target.value })} maxLength={200} />}
      </Field>
      <div className="grid gap-4 sm:grid-cols-[1fr_2fr]">
        <Field label={t("site.postalCode")}>
          {(p) => <Input {...p} inputMode="numeric" autoComplete="off" value={site.postalCode ?? ""} onChange={(e) => set({ postalCode: e.target.value })} maxLength={10} />}
        </Field>
        <Field label={t("site.city")}>
          {(p) => <Input {...p} autoComplete="off" value={site.city ?? ""} onChange={(e) => set({ city: e.target.value })} maxLength={80} />}
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("site.area")}>
          {(p) => (
            <Select {...p} value={site.areaId ?? ""} onChange={(e) => set({ areaId: e.target.value || null })}>
              <option value="">{t("site.noArea")}</option>
              {(areas.data ?? []).map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label={t("site.duration")}>
          {(p) => (
            <Select {...p} value={site.defaultDurationMin} onChange={(e) => set({ defaultDurationMin: Number(e.target.value) })}>
              {DURATION_CHOICES.map((m) => (
                <option key={m} value={m}>
                  {formatDuration(m)}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>
      <fieldset className="m-0 flex flex-col gap-1.5 border-0 p-0" aria-describedby="window-note">
        <legend className="mb-1.5 px-1 text-[13px] font-semibold text-muted">{t("site.window")}</legend>
        <div className="grid grid-cols-2 gap-3">
          <Input
            aria-label={t("site.windowFrom")}
            placeholder={t("site.windowFrom")}
            inputMode="numeric"
            value={draft.windowFrom}
            aria-invalid={errors.window ? true : undefined}
            onChange={(e) => onChange({ ...draft, windowFrom: e.target.value })}
          />
          <Input
            aria-label={t("site.windowTo")}
            placeholder={t("site.windowTo")}
            inputMode="numeric"
            value={draft.windowTo}
            aria-invalid={errors.window ? true : undefined}
            onChange={(e) => onChange({ ...draft, windowTo: e.target.value })}
          />
        </div>
        <p id="window-note" className={`m-0 px-1 text-[13px] ${errors.window ? "text-danger" : "text-muted"}`}>
          {errors.window ?? t("site.windowHint")}
        </p>
      </fieldset>

      <ChipPicker label={t("site.skills")} empty={t("worker.noSkills")}>
        {(skills.data ?? []).map((k) => (
          <CheckChip key={k.id} checked={site.skillIds.includes(k.id)} onChange={(on) => set({ skillIds: toggle(site.skillIds, k.id, on) })}>
            {k.name}
          </CheckChip>
        ))}
      </ChipPicker>
      <ChipPicker label={t("site.preferred")} empty={t("site.noCleaners")}>
        {cleaners.map((m) => (
          <CheckChip
            key={m.userId}
            checked={site.preferredIds.includes(m.userId)}
            onChange={(on) => set({ preferredIds: toggle(site.preferredIds, m.userId, on), blockedIds: site.blockedIds.filter((x) => x !== m.userId) })}
          >
            {m.displayName}
          </CheckChip>
        ))}
      </ChipPicker>
      <ChipPicker label={t("site.blocked")} empty={t("site.noCleaners")}>
        {cleaners.map((m) => (
          <CheckChip
            key={m.userId}
            checked={site.blockedIds.includes(m.userId)}
            onChange={(on) => set({ blockedIds: toggle(site.blockedIds, m.userId, on), preferredIds: site.preferredIds.filter((x) => x !== m.userId) })}
          >
            {m.displayName}
          </CheckChip>
        ))}
      </ChipPicker>

      {showAccess ? (
        <Field label={t("site.access")} hint={t("site.accessHint")}>
          {(p) => <Textarea {...p} rows={2} value={site.access ?? ""} onChange={(e) => set({ access: e.target.value })} maxLength={1000} />}
        </Field>
      ) : null}
      <Field label={t("site.checklist")}>
        {(p) => <Textarea {...p} value={site.checklist ?? ""} onChange={(e) => set({ checklist: e.target.value })} maxLength={1000} />}
      </Field>
      <Field label={t("site.name")} hint={t("site.nameHint")}>
        {(p) => <Input {...p} autoComplete="off" value={site.name ?? ""} onChange={(e) => set({ name: e.target.value })} maxLength={80} />}
      </Field>
      <Field label={t("site.notes")}>
        {(p) => <Textarea {...p} value={site.notes ?? ""} onChange={(e) => set({ notes: e.target.value })} maxLength={1000} />}
      </Field>
    </>
  );
}

function ChipPicker({ label, empty, children }: { label: string; empty: string; children: React.ReactNode[] }) {
  return (
    <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
      <legend className="mb-2 px-1 text-[13px] font-semibold text-muted">{label}</legend>
      <div className="flex flex-wrap gap-2">{children.length ? children : <span className="px-1 text-sm text-muted">{empty}</span>}</div>
    </fieldset>
  );
}

/** "07:00–10:00", or "Any time". */
export function windowText(startMin: number | null, endMin: number | null, anyTime: string): string {
  return startMin === null || endMin === null ? anyTime : `${formatClock(startMin)}–${formatClock(endMin)}`;
}

export function useSiteDraft(initial: SiteInput) {
  return useState<SiteDraft>(() => toDraft(initial));
}
