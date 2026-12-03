import { ArrowRight, Copy, Mail, MessageSquare, Send } from "lucide-react";
import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { useHandleNotice, useNotices, type Notice, type NoticeStatus } from "@/app/reports";
import { useReadySession } from "@/app/session";
import { showToast } from "@/components/Toast";
import { Chip } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Group, LargeTitle } from "@/components/ui/card";
import { Segmented, Textarea } from "@/components/ui/field";
import { errorText } from "@/i18n";
import { useI18n } from "@/i18n/useI18n";
import { formatDateTime } from "@/lib/datetime";
import { errorCode } from "@/lib/errors";
import { composeLink, noticeText, noticeTime } from "@/lib/notices";
import { canPlan } from "@/lib/roles";

const KIND_TONE = { moved: "accent", cancelled: "danger", cleaner_changed: "neutral" } as const;

/**
 * Messages to customers about changed visits. The database drafts them when
 * a change is published; the office sends them from its own phone or email.
 */
export function OutboxPage() {
  const { t } = useI18n();
  const s = useReadySession();
  const { company } = s.current;
  const planner = canPlan(s.current.roles);
  const notices = useNotices(company.id);
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "handled" ? "handled" : "open";
  const list = (tab === "open" ? notices.data?.open : notices.data?.handled) ?? [];

  function setTab(next: "open" | "handled") {
    const p = new URLSearchParams(params);
    if (next === "open") p.delete("tab");
    else p.set("tab", next);
    setParams(p, { replace: true });
  }

  return (
    <div className="flex max-w-[860px] flex-col gap-6">
      <LargeTitle
        title={t("outbox.title")}
        actions={
          <Segmented
            label={t("outbox.view")}
            value={tab}
            onChange={setTab}
            options={[
              { value: "open", label: t("outbox.tabOpen", { count: notices.data?.open.length ?? 0 }) },
              { value: "handled", label: t("outbox.tabHandled") },
            ]}
          />
        }
      />
      <p className="m-0 -mt-3 px-1 text-[15px] text-muted">{t("outbox.lead")}</p>
      {!planner ? <p className="m-0 px-1 text-[13px] text-muted">{t("outbox.readOnly")}</p> : null}

      {notices.isError ? (
        <p role="alert" className="m-0 rounded-xl bg-danger-soft px-3.5 py-2.5 text-sm text-danger">
          {errorText(t, errorCode(notices.error))}
        </p>
      ) : null}
      {notices.isPending ? <p className="m-0 text-muted">{t("common.loading")}</p> : null}
      {notices.data && list.length === 0 ? (
        <p className="m-0 rounded-2xl bg-bg p-5 text-[15px] text-muted shadow-group">
          {tab === "open" ? t("outbox.emptyOpen") : t("outbox.emptyHandled")}
        </p>
      ) : null}

      <ul className="m-0 flex list-none flex-col gap-4 p-0">
        {list.map((n) => (
          <li key={n.id}>
            <NoticeCard notice={n} companyId={company.id} companyName={company.name} timeZone={company.timeZone} canSend={planner} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function NoticeCard({
  notice: n,
  companyId,
  companyName,
  timeZone,
  canSend,
}: {
  notice: Notice;
  companyId: string;
  companyName: string;
  timeZone: string;
  canSend: boolean;
}) {
  const { t, lang } = useI18n();
  const handle = useHandleNotice(companyId);
  const template = noticeText(n, n.customer.language, companyName, timeZone);
  const [text, setText] = useState(n.body ?? template.body);
  const open = n.status === "open";
  const channel = n.customer.channel === "email" ? "email" : "sms";
  const to = channel === "email" ? n.customer.email : n.customer.phone;
  const link = composeLink(channel, to, template.subject, text);
  const headingId = `notice-${n.id}`;
  const lng = n.customer.language;

  function mark(status: NoticeStatus) {
    handle.mutate(
      { id: n.id, status, body: status === "sent" ? text : null },
      {
        onSuccess: () =>
          showToast(t(status === "sent" ? "outbox.sentToast" : status === "dismissed" ? "outbox.dismissedToast" : "outbox.reopenedToast")),
        onError: (e) => showToast(errorText(t, errorCode(e)), "error"),
      },
    );
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      showToast(t("outbox.copied"));
    } catch {
      showToast(t("error.unknown"), "error");
    }
  }

  return (
    <Group aria-labelledby={headingId} role="article" className="flex flex-col gap-4 p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id={headingId} className="m-0 text-[17px] font-semibold">
          {n.customer.name}
        </h2>
        <Chip tone={KIND_TONE[n.kind]}>{t(`outbox.kind.${n.kind}`)}</Chip>
        {!open ? (
          <Chip tone={n.status === "sent" ? "success" : "neutral"}>
            {t(n.status === "sent" ? "outbox.statusSent" : "outbox.statusDismissed", {
              when: n.handledAt ? formatDateTime(n.handledAt, timeZone, lang) : "",
            })}
          </Chip>
        ) : null}
        <Link to={`/customers/${n.customer.id}`} className="ml-auto text-[13px] font-medium">
          {t("outbox.openCustomer")}
        </Link>
      </div>

      <dl className="m-0 grid gap-x-4 gap-y-1 text-[15px] sm:grid-cols-[auto_1fr]">
        <dt className="text-muted">{t("outbox.before")}</dt>
        <dd className="m-0 tabular">{`${noticeTime(n.oldStartsAt, n.oldEndsAt, timeZone, lang === "fi" ? "fi" : "en")} · ${n.address}`}</dd>
        <dt className="text-muted">{t("outbox.after")}</dt>
        <dd className="m-0 flex items-center gap-1.5 font-semibold tabular">
          <ArrowRight className="size-4 text-muted" aria-hidden="true" />
          {n.kind === "cancelled"
            ? t("outbox.cancelledAfter")
            : n.kind === "cleaner_changed"
              ? t("outbox.newCleaner", { name: n.newCleanerName ?? "?" })
              : noticeTime(n.newStartsAt, n.newEndsAt, timeZone, lang === "fi" ? "fi" : "en")}
        </dd>
      </dl>

      <div className="flex flex-wrap items-center gap-2 text-[13px] text-muted">
        {channel === "email" ? <Mail className="size-4" aria-hidden="true" /> : <MessageSquare className="size-4" aria-hidden="true" />}
        <span>
          {t(`outbox.channel.${n.customer.channel}`)}
          {to ? ` · ${to}` : ""}
          {n.customer.contactName ? ` · ${n.customer.contactName}` : ""}
        </span>
        <span aria-hidden="true">·</span>
        <span>{t("outbox.customerLanguage", { language: t(`language.${lng}`) })}</span>
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${headingId}-text`} className="px-1 text-[13px] font-semibold text-muted">
          {t("outbox.message")}
        </label>
        <Textarea id={`${headingId}-text`} rows={4} maxLength={1000} lang={lng} value={text} readOnly={!open || !canSend} onChange={(e) => setText(e.target.value)} />
        {open && canSend && text !== template.body ? (
          <div>
            <Button variant="plain" size="sm" onClick={() => setText(template.body)}>
              {t("outbox.resetText")}
            </Button>
          </div>
        ) : null}
      </div>

      {open && canSend && !to ? (
        <p className="m-0 rounded-xl bg-warning-soft px-3.5 py-2.5 text-sm text-warning">{channel === "email" ? t("outbox.noEmail") : t("outbox.noPhone")}</p>
      ) : null}

      {canSend ? (
        <div className="flex flex-wrap gap-2">
          {open ? (
            <>
              {link ? (
                <Button asChild>
                  <a href={link}>
                    <Send aria-hidden="true" />
                    {t("outbox.compose")}
                  </a>
                </Button>
              ) : null}
              <Button variant="gray" onClick={() => void copy()}>
                <Copy aria-hidden="true" />
                {t("outbox.copy")}
              </Button>
              <Button variant="tinted" className="sm:ml-auto" onClick={() => mark("sent")} disabled={handle.isPending}>
                {t("outbox.markSent")}
              </Button>
              <Button variant="plain" onClick={() => mark("dismissed")} disabled={handle.isPending}>
                {t("outbox.dismiss")}
              </Button>
            </>
          ) : (
            <Button variant="plain" onClick={() => mark("open")} disabled={handle.isPending}>
              {t("outbox.reopen")}
            </Button>
          )}
        </div>
      ) : null}
    </Group>
  );
}
