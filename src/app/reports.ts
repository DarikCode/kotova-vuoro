/**
 * Data for the hours report and the customer outbox. Worked time comes from
 * check-ins; notices are drafted by the database when a change to a visit the
 * customer knew about is published.
 */
import { useMutation, useQuery } from "@tanstack/react-query";
import { run, str, useInvalidate, type Row } from "@/app/setupData";
import type { HoursVisit } from "@/lib/hours";
import type { CustomerLang, NoticeKind } from "@/lib/notices";
import { requireSupabase } from "@/lib/supabase";

const db = () => requireSupabase();

export const reportKeys = {
  hours: (companyId: string) => ["hours", companyId] as const,
  hoursBetween: (companyId: string, from: string, to: string) => ["hours", companyId, from, to] as const,
  notices: (companyId: string) => ["notices", companyId] as const,
};

const one = (v: unknown) => (Array.isArray(v) ? v[0] : v) as Row;
const date = (v: unknown) => (v ? new Date(v as string) : null);

/** Visits from `from` to `to` (both included), for the hours report. */
export function useHoursVisits(companyId: string, from: string, to: string) {
  return useQuery({
    queryKey: reportKeys.hoursBetween(companyId, from, to),
    queryFn: async (): Promise<HoursVisit[]> => {
      const rows = await run(
        db()
          .from("visits")
          .select(
            "id, on_date, starts_at, ends_at, duration_min, cleaner_id, status, checked_in_at, checked_out_at, times_fixed_reason, site:sites(address, customer:customers(name))",
          )
          .eq("company_id", companyId)
          .gte("on_date", from)
          .lte("on_date", to)
          .order("starts_at"),
      );
      return (rows ?? []).map((r: Row) => {
        const site = one(r.site);
        return {
          id: r.id as string,
          onDate: r.on_date as string,
          startsAt: new Date(r.starts_at as string),
          endsAt: new Date(r.ends_at as string),
          durationMin: r.duration_min as number,
          cleanerId: str(r.cleaner_id),
          status: r.status as HoursVisit["status"],
          checkedInAt: date(r.checked_in_at),
          checkedOutAt: date(r.checked_out_at),
          customerName: one(site.customer).name as string,
          address: site.address as string,
          timesFixedReason: str(r.times_fixed_reason),
        };
      });
    },
  });
}

export function useFixVisitTimes(companyId: string) {
  const done = useInvalidate(reportKeys.hours(companyId), ["visits", companyId], ["activity", companyId]);
  return useMutation({
    mutationFn: async (v: { visitId: string; checkedIn: Date; checkedOut: Date; reason: string }) => {
      await run(
        db().rpc("fix_visit_times", {
          p_visit: v.visitId,
          p_in: v.checkedIn.toISOString(),
          p_out: v.checkedOut.toISOString(),
          p_reason: v.reason.trim(),
        }),
      );
    },
    onSuccess: done,
  });
}

export type NoticeStatus = "open" | "sent" | "dismissed";

export interface Notice {
  id: string;
  visitId: string;
  kind: NoticeKind;
  oldStartsAt: Date;
  oldEndsAt: Date;
  newStartsAt: Date;
  newEndsAt: Date;
  newCleanerName: string | null;
  address: string;
  status: NoticeStatus;
  body: string | null;
  handledAt: Date | null;
  handledBy: string | null;
  createdAt: Date;
  customer: {
    id: string;
    name: string;
    contactName: string | null;
    phone: string | null;
    email: string | null;
    language: CustomerLang;
    channel: "sms" | "email" | "none";
  };
}

const NOTICE_COLS =
  "id, visit_id, kind, old_starts_at, old_ends_at, new_starts_at, new_ends_at, new_cleaner_name, address, status, body, handled_at, handled_by, created_at, customer:customers(id, name, contact_name, phone, email, language, notice_channel)";

function toNotice(r: Row): Notice {
  const c = one(r.customer);
  return {
    id: r.id as string,
    visitId: r.visit_id as string,
    kind: r.kind as NoticeKind,
    oldStartsAt: new Date(r.old_starts_at as string),
    oldEndsAt: new Date(r.old_ends_at as string),
    newStartsAt: new Date(r.new_starts_at as string),
    newEndsAt: new Date(r.new_ends_at as string),
    newCleanerName: str(r.new_cleaner_name),
    address: r.address as string,
    status: r.status as NoticeStatus,
    body: str(r.body),
    handledAt: date(r.handled_at),
    handledBy: str(r.handled_by),
    createdAt: new Date(r.created_at as string),
    customer: {
      id: c.id as string,
      name: c.name as string,
      contactName: str(c.contact_name),
      phone: str(c.phone),
      email: str(c.email),
      language: c.language as CustomerLang,
      channel: c.notice_channel as Notice["customer"]["channel"],
    },
  };
}

/** Open notices (soonest visit first) and the 50 most recently handled. */
export function useNotices(companyId: string) {
  return useQuery({
    queryKey: reportKeys.notices(companyId),
    queryFn: async (): Promise<{ open: Notice[]; handled: Notice[] }> => {
      const [open, handled] = await Promise.all([
        run(db().from("customer_notices").select(NOTICE_COLS).eq("company_id", companyId).eq("status", "open").order("old_starts_at")),
        run(
          db()
            .from("customer_notices")
            .select(NOTICE_COLS)
            .eq("company_id", companyId)
            .neq("status", "open")
            .order("handled_at", { ascending: false })
            .limit(50),
        ),
      ]);
      return { open: (open ?? []).map(toNotice), handled: (handled ?? []).map(toNotice) };
    },
  });
}

export function useHandleNotice(companyId: string) {
  const done = useInvalidate(reportKeys.notices(companyId));
  return useMutation({
    mutationFn: async (v: { id: string; status: NoticeStatus; body?: string | null }) => {
      await run(db().rpc("handle_notice", { p_notice: v.id, p_status: v.status, p_body: v.body ?? null }));
    },
    onSuccess: done,
  });
}
