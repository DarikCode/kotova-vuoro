/**
 * Domain types for Vuorokone.
 * All times of day are minutes from today's midnight (07:45 = 465).
 * Negative values mean "yesterday" (22:00 yesterday = -120).
 */

export type DistrictId =
  | "kallio"
  | "kamppi"
  | "toolo"
  | "pasila"
  | "herttoniemi"
  | "lauttasaari"
  | "munkkiniemi"
  | "itakeskus";

export type Skill = "basic" | "windows" | "moveout" | "deep" | "pets";

export type VisitStatus =
  | "planned"
  | "covered"
  | "uncovered"
  | "warning"
  | "moved"
  | "escalated"
  /** Escalation outcome: an outside substitute does the visit. */
  | "external"
  /** Escalation outcome: cancelled, the customer is told. */
  | "cancelled";

export interface District {
  id: DistrictId;
  name: string;
}

/** Symmetric public-transport travel times in minutes. */
export type TravelMatrix = Record<DistrictId, Record<DistrictId, number>>;

export interface Cleaner {
  id: string;
  name: string;
  /** Fictional number from the reserved +358 40 000 00xx range. */
  phone: string;
  skills: Skill[];
  homeDistrict: DistrictId;
  /** Contract limit per week: 2250 (37.5 h) or 1500 (25 h). */
  weeklyMaxMin: number;
  /** Minutes already worked this week before today. */
  workedThisWeekMin: number;
  /** End of yesterday's last visit, relative to today's midnight (negative). */
  prevShiftEndMin: number;
  /** Customers this cleaner has visited before. */
  knownCustomerIds: string[];
}

export interface Customer {
  id: string;
  name: string;
  district: DistrictId;
  /** Vague location hint only, never a full address. */
  addressHint: string;
  /** Fictional number from the reserved +358 50 000 00xx range. */
  phone: string;
  preferredCleanerId?: string;
}

export interface Visit {
  id: string;
  customerId: string;
  district: DistrictId;
  startMin: number;
  durationMin: number;
  requiredSkills: Skill[];
  cleanerId: string | null;
  status: VisitStatus;
  /** Who had the visit before it was reassigned. */
  originalCleanerId?: string;
  overrideReason?: string;
  /** The supervisor approved the override (or the flagged visit). */
  overrideApproved?: boolean;
  note?: string;
}

export interface Absence {
  cleanerId: string;
  reason?: string;
  atMin: number;
}

export type Lang = "fi" | "en";

export type LogType =
  | "sick"
  | "sick_duplicate"
  | "assign"
  | "assign_override"
  | "shift"
  | "move_day"
  | "escalate"
  | "started_flagged"
  | "check_in"
  | "check_out"
  | "offer"
  | "offer_accepted"
  | "offer_declined"
  | "offer_expired"
  | "offers_withdrawn"
  | "override_approved"
  | "override_rejected"
  | "external"
  | "cancelled";

/** A cleaner's arrival at (and departure from) one of her visits. */
export interface CheckIn {
  visitId: string;
  cleanerId: string;
  /** True once she has checked out: the visit is done. */
  checkedOut: boolean;
}

export interface LogEntry {
  id: string;
  atMin: number;
  type: LogType;
  visitId?: string;
  cleanerId?: string;
  /** Free text from the dispatcher (override reason, escalation note). */
  text?: string;
  /** Real time it happened (server mode only; the demo clock stands still). */
  createdAt?: string;
}

export type OfferStatus = "open" | "accepted" | "declined" | "expired" | "filled" | "withdrawn";

/** An uncovered visit offered to one cleaner. The first to accept gets it. */
export interface Offer {
  id: string;
  visitId: string;
  cleanerId: string;
  status: OfferStatus;
  /** Real time (ISO) when it expires: 15 min after it was sent. */
  expiresAt: string;
}

/** A message that would be sent. Demo only: it is stored, never sent. */
export interface Draft {
  id: string;
  kind: "sms" | "customer";
  visitId: string;
  recipientName: string;
  phone: string;
  body: string;
  atMin: number;
}

export interface DemoData {
  /** ISO date of the fixed demo day. */
  date: string;
  /** Fixed "now" so every tester sees the same scenario. */
  nowMin: number;
  districts: District[];
  travel: TravelMatrix;
  cleaners: Cleaner[];
  customers: Customer[];
  visits: Visit[];
  absences: Absence[];
  log: LogEntry[];
  outbox: Draft[];
  checkIns: CheckIn[];
  offers: Offer[];
}
