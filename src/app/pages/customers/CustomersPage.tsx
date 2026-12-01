import { Briefcase, ChevronRight, House, Plus, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router";
import { EMPTY_CUSTOMER, EMPTY_SITE, CustomerFields, finishDraft, SiteFields, toDraft, validateCustomer } from "@/app/pages/customers/forms";
import { useReadySession } from "@/app/session";
import { useAreas, useCreateCustomer, useCustomers, type CustomerInput } from "@/app/setupData";
import { showToast } from "@/components/Toast";
import { Button } from "@/components/ui/button";
import { Group, GroupRow, LargeTitle } from "@/components/ui/card";
import { Input, Segmented } from "@/components/ui/field";
import { FormSheet } from "@/components/ui/sheet";
import { errorText } from "@/i18n";
import { useI18n } from "@/i18n/useI18n";
import { errorCode } from "@/lib/errors";
import { canPlan } from "@/lib/roles";

type Filter = "active" | "archived";

export function CustomersPage() {
  const { t } = useI18n();
  const s = useReadySession();
  const companyId = s.current.company.id;
  const planner = canPlan(s.current.roles);
  const customers = useCustomers(companyId);
  const areas = useAreas(companyId);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("active");
  const [adding, setAdding] = useState(false);
  const areaName = useMemo(() => new Map((areas.data ?? []).map((a) => [a.id, a.name])), [areas.data]);

  const visible = useMemo(() => {
    const q = query.trim().toLocaleLowerCase("fi");
    return (customers.data ?? []).filter((c) => {
      if ((filter === "archived") !== Boolean(c.archivedAt)) return false;
      if (!q) return true;
      return c.name.toLocaleLowerCase("fi").includes(q) || c.sites.some((x) => x.address.toLocaleLowerCase("fi").includes(q));
    });
  }, [customers.data, query, filter]);

  const activeCount = (customers.data ?? []).filter((c) => !c.archivedAt).length;

  return (
    <div className="flex flex-col gap-6">
      <LargeTitle
        title={t("customers.title")}
        subtitle={customers.data ? (activeCount === 1 ? t("customers.countOne") : t("customers.count", { count: activeCount })) : t("common.loading")}
        actions={
          planner ? (
            <Button onClick={() => setAdding(true)}>
              <Plus aria-hidden="true" />
              {t("customers.add")}
            </Button>
          ) : null
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <label className="relative min-w-[240px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
          <Input type="search" aria-label={t("customers.search")} placeholder={t("customers.search")} value={query} onChange={(e) => setQuery(e.target.value)} className="pl-10" />
        </label>
        <Segmented<Filter>
          label={t("customers.filter")}
          value={filter}
          onChange={setFilter}
          options={[
            { value: "active", label: t("customers.active") },
            { value: "archived", label: t("customers.archived") },
          ]}
        />
      </div>

      <Group>
        {customers.isPending ? <GroupRow className="text-muted">{t("common.loading")}</GroupRow> : null}
        {customers.data && visible.length === 0 ? (
          <GroupRow className="text-muted">{query ? t("customers.noMatch") : t("customers.empty")}</GroupRow>
        ) : null}
        {visible.map((c) => {
          const sites = c.sites.filter((x) => !x.archivedAt);
          const first = sites[0];
          const Icon = c.kind === "business" ? Briefcase : House;
          return (
            <Link
              key={c.id}
              to={`/customers/${c.id}`}
              className="relative flex min-h-[60px] items-center gap-3 px-4 py-2.5 text-text no-underline hover:bg-sidebar [&+&]:before:absolute [&+&]:before:top-0 [&+&]:before:right-0 [&+&]:before:left-16 [&+&]:before:h-px [&+&]:before:bg-line-soft"
            >
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-fill text-muted">
                <Icon className="size-[18px]" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{c.name}</span>
                <span className="block truncate text-[13px] text-muted">
                  {first ? `${first.address}${first.areaId && areaName.get(first.areaId) ? ` · ${areaName.get(first.areaId)}` : ""}` : t("site.empty")}
                  {sites.length > 1 ? ` · ${t("customers.moreSites", { count: sites.length - 1 })}` : ""}
                </span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-faint" aria-hidden="true" />
            </Link>
          );
        })}
      </Group>

      {adding ? <NewCustomerSheet onClose={() => setAdding(false)} /> : null}
    </div>
  );
}

function NewCustomerSheet({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  const s = useReadySession();
  const navigate = useNavigate();
  const create = useCreateCustomer(s.current.company.id);
  const [customer, setCustomer] = useState<CustomerInput>(EMPTY_CUSTOMER);
  const [draft, setDraft] = useState(() => toDraft(EMPTY_SITE));
  const [errors, setErrors] = useState<{ name?: string; email?: string; address?: string; window?: string; form?: string }>({});

  function submit() {
    const c = validateCustomer(customer, t);
    const site = finishDraft(draft, t);
    const next = { ...c, ...(site.errors ?? {}) };
    setErrors(next);
    if (Object.keys(next).length || !site.site) return;
    create.mutate(
      { customer, site: site.site, canSeeAccess: true },
      {
        onSuccess: (id) => {
          showToast(t("customer.created", { name: customer.name.trim() }));
          onClose();
          navigate(`/customers/${id}`);
        },
        onError: (e) => setErrors({ form: errorText(t, errorCode(e)) }),
      },
    );
  }

  return (
    <FormSheet title={t("customer.newTitle")} submitLabel={t("customers.add")} busy={create.isPending} error={errors.form ?? null} onSubmit={submit} onClose={onClose} wide>
      <CustomerFields value={customer} onChange={setCustomer} errors={errors} />
      <h3 className="m-0 mt-2 border-t border-line-soft pt-5 text-[17px] font-semibold">{t("customer.firstSite")}</h3>
      <SiteFields draft={draft} onChange={setDraft} errors={errors} showAccess />
    </FormSheet>
  );
}
