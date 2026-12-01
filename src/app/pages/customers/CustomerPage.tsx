import { Archive, ChevronLeft, Clock, KeyRound, MapPin, Pencil, Plus, RotateCcw } from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useParams } from "react-router";
import { SiteAgreements } from "@/app/pages/customers/agreements";
import { CustomerFields, EMPTY_SITE, finishDraft, SiteFields, toDraft, validateCustomer, windowText } from "@/app/pages/customers/forms";
import { useMembers } from "@/app/data";
import { useReadySession } from "@/app/session";
import {
  useArchiveCustomer,
  useArchiveSite,
  useAreas,
  useCustomer,
  useSaveSite,
  useSkills,
  useUpdateCustomer,
  type Customer,
  type CustomerInput,
  type Site,
} from "@/app/setupData";
import { useCustomerAgreements } from "@/app/visits";
import { showToast } from "@/components/Toast";
import { Chip } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Group, GroupRow, SectionHeader } from "@/components/ui/card";
import { ConfirmDialog, FormSheet } from "@/components/ui/sheet";
import { errorText, formatDuration } from "@/i18n";
import { useI18n } from "@/i18n/useI18n";
import { errorCode } from "@/lib/errors";
import { canPlan } from "@/lib/roles";

export function CustomerPage() {
  const { t } = useI18n();
  const { customerId = "" } = useParams();
  const s = useReadySession();
  const companyId = s.current.company.id;
  const planner = canPlan(s.current.roles);
  const data = useCustomer(customerId);
  const areas = useAreas(companyId);
  const skills = useSkills(companyId);
  const archive = useArchiveCustomer(companyId, customerId);
  const archiveSite = useArchiveSite(companyId, customerId);
  const areaName = useMemo(() => new Map((areas.data ?? []).map((a) => [a.id, a.name])), [areas.data]);
  const skillName = useMemo(() => new Map((skills.data ?? []).map((k) => [k.id, k.name])), [skills.data]);
  const agreements = useCustomerAgreements(customerId);
  const members = useMembers(companyId);
  const memberName = useMemo(() => new Map((members.data ?? []).map((m) => [m.userId, m.displayName])), [members.data]);
  const [editing, setEditing] = useState(false);
  const [siteSheet, setSiteSheet] = useState<Site | "new" | null>(null);
  const [confirmArchive, setConfirmArchive] = useState(false);

  if (data.isPending) return <p className="text-muted">{t("common.loading")}</p>;
  if (!data.data) {
    return (
      <div className="flex flex-col gap-4">
        <BackLink />
        <p className="text-muted">{t("customers.notFound")}</p>
      </div>
    );
  }
  const { customer, sites } = data.data;
  const archived = Boolean(customer.archivedAt);
  const notice = { sms: t("customer.notice.sms"), email: t("customer.notice.email"), none: t("customer.notice.none") }[customer.noticeChannel];
  const language = { fi: t("language.fi"), en: t("language.en"), sv: t("language.sv") }[customer.language];

  return (
    <div className="flex max-w-[820px] flex-col gap-6">
      <BackLink />
      <header className="flex flex-wrap items-end gap-4">
        <div className="min-w-0">
          <h1 className="m-0 text-[34px] leading-[1.1] font-bold tracking-[-0.025em]">{customer.name}</h1>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Chip>{customer.kind === "business" ? t("customer.business") : t("customer.home")}</Chip>
            {archived ? <Chip tone="warning">{t("customer.archivedChip")}</Chip> : null}
          </div>
        </div>
        {planner ? (
          <div className="ml-auto flex flex-wrap gap-2">
            <Button variant="tinted" onClick={() => setEditing(true)}>
              <Pencil aria-hidden="true" />
              {t("customer.edit")}
            </Button>
            {archived ? (
              <Button
                variant="gray"
                onClick={() =>
                  archive.mutate(false, {
                    onSuccess: () => showToast(t("customer.restoredToast", { name: customer.name })),
                    onError: (e) => showToast(errorText(t, errorCode(e)), "error"),
                  })
                }
              >
                <RotateCcw aria-hidden="true" />
                {t("customer.restore")}
              </Button>
            ) : (
              <Button variant="gray" onClick={() => setConfirmArchive(true)}>
                <Archive aria-hidden="true" />
                {t("customer.archive")}
              </Button>
            )}
          </div>
        ) : null}
      </header>

      <section aria-labelledby="details-h" className="flex flex-col gap-2">
        <SectionHeader id="details-h">{t("customer.details")}</SectionHeader>
        <Group>
          <DetailRow label={t("customer.contact")} value={customer.contactName} />
          <DetailRow label={t("customer.phone")} value={customer.phone} href={customer.phone ? `tel:${customer.phone.replace(/\s/g, "")}` : null} />
          <DetailRow label={t("customer.email")} value={customer.email} href={customer.email ? `mailto:${customer.email}` : null} />
          <DetailRow label={t("customer.language")} value={language} />
          <DetailRow label={t("customer.notice")} value={notice} />
          {customer.notes ? <DetailRow label={t("customer.notes")} value={customer.notes} /> : null}
        </Group>
      </section>

      <section aria-labelledby="sites-h" className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <SectionHeader id="sites-h">{t("site.title")}</SectionHeader>
          {planner && !archived ? (
            <Button variant="plain" size="sm" className="ml-auto" onClick={() => setSiteSheet("new")}>
              <Plus aria-hidden="true" />
              {t("site.add")}
            </Button>
          ) : null}
        </div>
        {sites.length === 0 ? <div className="rounded-2xl bg-bg p-4 text-muted shadow-group">{t("site.empty")}</div> : null}
        {sites.map((site) => (
          <article key={site.id} className={`flex flex-col gap-3 rounded-2xl bg-bg p-4 shadow-group ${site.archivedAt ? "opacity-70" : ""}`}>
            <div className="flex items-start gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent-soft text-accent">
                <MapPin className="size-[18px]" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="m-0 text-[17px] font-semibold">
                  {site.address}
                  {site.name ? <span className="font-normal text-muted"> · {site.name}</span> : null}
                </h3>
                <div className="text-[13px] text-muted">
                  {[site.postalCode, site.city].filter(Boolean).join(" ")}
                  {site.areaId && areaName.get(site.areaId) ? ` · ${areaName.get(site.areaId)}` : ""}
                </div>
              </div>
              {site.archivedAt ? <Chip tone="warning">{t("customer.archivedChip")}</Chip> : null}
              {planner && !archived ? (
                <Button variant="gray" size="sm" onClick={() => setSiteSheet(site)}>
                  {t("customer.edit")}
                </Button>
              ) : null}
            </div>
            <div className="flex flex-wrap gap-x-5 gap-y-1.5 pl-12 text-sm">
              <span className="inline-flex items-center gap-1.5">
                <Clock className="size-4 text-muted" aria-hidden="true" />
                <span className="tabular">{formatDuration(site.defaultDurationMin)}</span>
                <span className="text-muted">· {windowText(site.windowStartMin, site.windowEndMin, t("site.anyTime"))}</span>
              </span>
              {site.access ? (
                <span className="inline-flex items-center gap-1.5 text-muted">
                  <KeyRound className="size-4" aria-hidden="true" />
                  {t("site.access")}
                </span>
              ) : null}
            </div>
            {site.notes ? <p className="m-0 pl-12 text-sm whitespace-pre-line text-muted">{site.notes}</p> : null}
            {site.skillIds.length ? (
              <div className="flex flex-wrap gap-1.5 pl-12">
                {site.skillIds.map((id) => (
                  <Chip key={id} tone="accent">
                    {skillName.get(id) ?? "…"}
                  </Chip>
                ))}
              </div>
            ) : null}
            {!site.archivedAt ? (
              <SiteAgreements
                site={site}
                agreements={(agreements.data ?? []).filter((a) => a.siteId === site.id)}
                editable={planner && !archived}
                cleanerName={(id) => memberName.get(id) ?? null}
              />
            ) : null}
            {planner && site.archivedAt && !archived ? (
              <div className="pl-12">
                <Button variant="plain" size="sm" onClick={() => archiveSite.mutate({ id: site.id, archive: false })}>
                  <RotateCcw aria-hidden="true" />
                  {t("site.restore")}
                </Button>
              </div>
            ) : null}
          </article>
        ))}
      </section>

      {editing ? <EditCustomerSheet customer={customer} onClose={() => setEditing(false)} /> : null}
      {siteSheet ? <SiteSheet customerId={customerId} site={siteSheet === "new" ? null : siteSheet} onClose={() => setSiteSheet(null)} /> : null}
      {confirmArchive ? (
        <ConfirmDialog
          title={t("customer.archiveTitle", { name: customer.name })}
          body={t("customer.archiveBody")}
          confirmLabel={t("customer.archive")}
          destructive={false}
          busy={archive.isPending}
          onClose={() => setConfirmArchive(false)}
          onConfirm={() =>
            archive.mutate(true, {
              onSuccess: () => {
                showToast(t("customer.archivedToast", { name: customer.name }));
                setConfirmArchive(false);
              },
              onError: (e) => showToast(errorText(t, errorCode(e)), "error"),
            })
          }
        />
      ) : null}
    </div>
  );
}

function DetailRow({ label, value, href }: { label: string; value: string | null; href?: string | null }) {
  return (
    <GroupRow>
      <span className="w-40 shrink-0 text-sm text-muted">{label}</span>
      <span className="min-w-0 flex-1 break-words">{value ? href ? <a href={href}>{value}</a> : value : <span className="text-faint">–</span>}</span>
    </GroupRow>
  );
}

function BackLink() {
  const { t } = useI18n();
  return (
    <Link to="/customers" className="inline-flex w-fit items-center gap-0.5 text-[15px] font-medium no-underline">
      <ChevronLeft className="size-5" aria-hidden="true" />
      {t("customers.back")}
    </Link>
  );
}

function EditCustomerSheet({ customer, onClose }: { customer: Customer; onClose: () => void }) {
  const { t } = useI18n();
  const s = useReadySession();
  const update = useUpdateCustomer(s.current.company.id, customer.id);
  const { id: _id, archivedAt: _a, ...initial } = customer;
  const [value, setValue] = useState<CustomerInput>(initial);
  const [errors, setErrors] = useState<{ name?: string; email?: string; form?: string }>({});

  function submit() {
    const next = validateCustomer(value, t);
    setErrors(next);
    if (Object.keys(next).length) return;
    update.mutate(value, {
      onSuccess: () => {
        showToast(t("common.saved"));
        onClose();
      },
      onError: (e) => setErrors({ form: errorText(t, errorCode(e)) }),
    });
  }

  return (
    <FormSheet title={t("customer.editTitle")} submitLabel={t("common.save")} busy={update.isPending} error={errors.form ?? null} onSubmit={submit} onClose={onClose}>
      <CustomerFields value={value} onChange={setValue} errors={errors} />
    </FormSheet>
  );
}

function SiteSheet({ customerId, site, onClose }: { customerId: string; site: Site | null; onClose: () => void }) {
  const { t } = useI18n();
  const s = useReadySession();
  const companyId = s.current.company.id;
  const save = useSaveSite(companyId, customerId);
  const archive = useArchiveSite(companyId, customerId);
  const [draft, setDraft] = useState(() => toDraft(site ?? EMPTY_SITE));
  const [errors, setErrors] = useState<{ address?: string; window?: string; form?: string }>({});

  function submit() {
    const done = finishDraft(draft, t);
    if (!done.site) {
      setErrors(done.errors);
      return;
    }
    setErrors({});
    save.mutate(
      { id: site?.id ?? null, site: done.site, canSeeAccess: canPlan(s.current.roles) },
      {
        onSuccess: () => {
          showToast(t("site.saved"));
          onClose();
        },
        onError: (e) => setErrors({ form: errorText(t, errorCode(e)) }),
      },
    );
  }

  return (
    <FormSheet
      title={site ? t("site.editTitle") : t("site.newTitle")}
      submitLabel={t("common.save")}
      busy={save.isPending}
      error={errors.form ?? null}
      onSubmit={submit}
      onClose={onClose}
      wide
      extraActions={
        site && !site.archivedAt ? (
          <Button
            variant="destructive-tinted"
            onClick={() =>
              archive.mutate(
                { id: site.id, archive: true },
                { onSuccess: onClose, onError: (e) => setErrors({ form: errorText(t, errorCode(e)) }) },
              )
            }
          >
            <Archive aria-hidden="true" />
            {t("site.archive")}
          </Button>
        ) : null
      }
    >
      <SiteFields draft={draft} onChange={setDraft} errors={errors} showAccess={canPlan(s.current.roles)} />
    </FormSheet>
  );
}
