/**
 * Database rows <-> app data. Pure functions, unit-tested.
 */
import type { Command } from "@/lib/commands";
import type { ActionError } from "@/lib/logic";
import type {
  Cleaner,
  Customer,
  DemoData,
  District,
  DistrictId,
  Draft,
  LogEntry,
  LogType,
  Skill,
  TravelMatrix,
  Visit,
  VisitStatus,
} from "@/lib/types";

export interface Rows {
  meta: { demo_date: string; now_min: number };
  districts: { id: string; name: string }[];
  travel: { from_district: string; to_district: string; minutes: number }[];
  cleaners: {
    id: string;
    name: string;
    skills: string[];
    home_district: string;
    weekly_max_min: number;
    worked_this_week_min: number;
    prev_shift_end_min: number;
    known_customer_ids: string[];
  }[];
  cleanerContacts: { cleaner_id: string; phone: string }[];
  customers: { id: string; name: string; district: string; address_hint: string; preferred_cleaner_id: string | null }[];
  customerContacts: { customer_id: string; phone: string }[];
  visits: {
    id: string;
    customer_id: string;
    district: string;
    start_min: number;
    duration_min: number;
    required_skills: string[];
    cleaner_id: string | null;
    status: string;
    original_cleaner_id: string | null;
    override_reason: string | null;
    note: string | null;
  }[];
  absences: { cleaner_id: string; reason: string | null; at_min: number }[];
  log: { id: number; at_min: number; type: string; visit_id: string | null; cleaner_id: string | null; text: string | null }[];
  outbox: { id: number; kind: string; visit_id: string; recipient_name: string; phone: string; body: string; at_min: number }[];
  checkIns: { visit_id: string; cleaner_id: string; out_at: string | null }[];
}

const opt = <K extends string, V>(key: K, value: V | null | undefined) =>
  (value == null ? {} : { [key]: value }) as Partial<Record<K, V>>;

export function rowsToDemoData(r: Rows): DemoData {
  const cleanerPhone = new Map(r.cleanerContacts.map((c) => [c.cleaner_id, c.phone]));
  const customerPhone = new Map(r.customerContacts.map((c) => [c.customer_id, c.phone]));

  const districts: District[] = r.districts.map((d) => ({ id: d.id as DistrictId, name: d.name }));
  const travel = Object.fromEntries(districts.map((d) => [d.id, {}])) as TravelMatrix;
  for (const t of r.travel) travel[t.from_district as DistrictId][t.to_district as DistrictId] = t.minutes;

  return {
    date: r.meta.demo_date,
    nowMin: r.meta.now_min,
    districts,
    travel,
    cleaners: r.cleaners.map(
      (c): Cleaner => ({
        id: c.id,
        name: c.name,
        phone: cleanerPhone.get(c.id) ?? "",
        skills: c.skills as Skill[],
        homeDistrict: c.home_district as DistrictId,
        weeklyMaxMin: c.weekly_max_min,
        workedThisWeekMin: c.worked_this_week_min,
        prevShiftEndMin: c.prev_shift_end_min,
        knownCustomerIds: c.known_customer_ids,
      }),
    ),
    customers: r.customers.map(
      (k): Customer => ({
        id: k.id,
        name: k.name,
        district: k.district as DistrictId,
        addressHint: k.address_hint,
        phone: customerPhone.get(k.id) ?? "",
        ...opt("preferredCleanerId", k.preferred_cleaner_id),
      }),
    ),
    visits: r.visits
      .map(
        (v): Visit => ({
          id: v.id,
          customerId: v.customer_id,
          district: v.district as DistrictId,
          startMin: v.start_min,
          durationMin: v.duration_min,
          requiredSkills: v.required_skills as Skill[],
          cleanerId: v.cleaner_id,
          status: v.status as VisitStatus,
          ...opt("originalCleanerId", v.original_cleaner_id),
          ...opt("overrideReason", v.override_reason),
          ...opt("note", v.note),
        }),
      )
      .sort((a, b) => a.id.localeCompare(b.id)),
    absences: r.absences.map((a) => ({ cleanerId: a.cleaner_id, atMin: a.at_min, ...opt("reason", a.reason) })),
    // Newest first, like the local store.
    log: [...r.log]
      .sort((a, b) => b.id - a.id)
      .map(
        (l): LogEntry => ({
          id: `l-${l.id}`,
          atMin: l.at_min,
          type: l.type as LogType,
          ...opt("visitId", l.visit_id),
          ...opt("cleanerId", l.cleaner_id),
          ...opt("text", l.text),
        }),
      ),
    outbox: [...r.outbox]
      .sort((a, b) => b.id - a.id)
      .map(
        (o): Draft => ({
          id: `d-${o.id}`,
          kind: o.kind as Draft["kind"],
          visitId: o.visit_id,
          recipientName: o.recipient_name,
          phone: o.phone,
          body: o.body,
          atMin: o.at_min,
        }),
      ),
    checkIns: r.checkIns
      .map((c) => ({ visitId: c.visit_id, cleanerId: c.cleaner_id, checkedOut: c.out_at !== null }))
      .sort((a, b) => a.visitId.localeCompare(b.visitId)),
  };
}

export interface RpcCall {
  fn: string;
  args: Record<string, string | number | null>;
}

/**
 * The server function for a command. `after` is the local result of the
 * same command: the message draft text it produced is sent along, because
 * drafts are translated on the client.
 */
export function commandToRpc(cmd: Command, after: DemoData): RpcCall {
  const newestDraft = (visitId: string) => after.outbox.find((d) => d.visitId === visitId)?.body ?? "";
  switch (cmd.type) {
    case "reportSick":
      return { fn: "report_sick", args: { p_cleaner_id: cmd.cleanerId, p_reason: cmd.reason?.trim() || null } };
    case "assign":
      return {
        fn: "assign_visit",
        args: {
          p_visit_id: cmd.visitId,
          p_cleaner_id: cmd.cleanerId,
          p_sms_body: newestDraft(cmd.visitId),
          p_override_reason: cmd.overrideReason?.trim() || null,
        },
      };
    case "shift":
      return {
        fn: "shift_visit",
        args: { p_visit_id: cmd.visitId, p_start_min: cmd.startMin, p_customer_body: newestDraft(cmd.visitId) },
      };
    case "moveDay":
      return { fn: "move_visit_to_another_day", args: { p_visit_id: cmd.visitId, p_customer_body: newestDraft(cmd.visitId) } };
    case "escalate":
      return { fn: "escalate_visit", args: { p_visit_id: cmd.visitId, p_note: cmd.note?.trim() || null } };
    // The server takes the cleaner from the login, never from the request.
    case "checkIn":
      return { fn: "check_in", args: { p_visit_id: cmd.visitId } };
    case "checkOut":
      return { fn: "check_out", args: { p_visit_id: cmd.visitId } };
  }
}

const KNOWN: ActionError["code"][] = [
  "NOT_FOUND",
  "NOT_ASSIGNABLE",
  "RULE_BLOCKED",
  "OVERRIDE_REASON_REQUIRED",
  "OUTSIDE_WORKDAY",
  "IN_THE_PAST",
  "ALREADY_STARTED",
  "ABSENT_TODAY",
  "ALREADY_CHECKED_IN",
  "OTHER_VISIT_OPEN",
  "NOT_CHECKED_IN",
];

/** Server error message (a code raised by the SQL functions) -> code, or null if unknown. */
export function serverErrorCode(message: string | undefined): ActionError["code"] | "FORBIDDEN" | null {
  if (message === "FORBIDDEN") return "FORBIDDEN";
  return KNOWN.find((c) => c === message) ?? null;
}
