/**
 * Generates the SQL that loads the demo data into Supabase, from the same
 * createDemoData() the app uses. A unit test fails if the committed
 * migration is out of date; `npm run gen:seed-sql` rewrites it.
 */
import { createDemoData, WORKDAY_END_MIN, WORKDAY_START_MIN } from "@/lib/seed";

/** SQL string literal with quotes doubled. */
export const sqlString = (s: string) => `'${s.replace(/'/g, "''")}'`;
const q = sqlString;
const arr = (xs: string[]) => (xs.length ? `array[${xs.map(q).join(", ")}]` : "'{}'::text[]");
const opt = (s: string | undefined | null) => (s == null ? "null" : q(s));

function rows(table: string, cols: string[], values: string[][]): string {
  return `insert into public.${table} (${cols.join(", ")}) values\n${values
    .map((v) => `  (${v.join(", ")})`)
    .join(",\n")};\n`;
}

export function buildSeedSql(): string {
  const d = createDemoData();
  const out: string[] = [
    "-- GENERATED from src/lib/seed.ts by src/lib/seedSql.ts. Do not edit by hand:",
    "-- run `npm run gen:seed-sql` after changing the demo data.",
    "-- All names and phone numbers are fictional.",
    "",
    rows(
      "demo_meta",
      ["demo_date", "now_min", "workday_start_min", "workday_end_min"],
      [[q(d.date), String(d.nowMin), String(WORKDAY_START_MIN), String(WORKDAY_END_MIN)]],
    ),
    rows("districts", ["id", "name"], d.districts.map((x) => [q(x.id), q(x.name)])),
    rows(
      "travel_times",
      ["from_district", "to_district", "minutes"],
      d.districts.flatMap((a) => d.districts.map((b) => [q(a.id), q(b.id), String(d.travel[a.id][b.id])])),
    ),
    rows(
      "cleaners",
      ["id", "name", "skills", "home_district", "weekly_max_min", "worked_this_week_min", "prev_shift_end_min", "known_customer_ids"],
      d.cleaners.map((c) => [
        q(c.id),
        q(c.name),
        arr(c.skills),
        q(c.homeDistrict),
        String(c.weeklyMaxMin),
        String(c.workedThisWeekMin),
        String(c.prevShiftEndMin),
        arr(c.knownCustomerIds),
      ]),
    ),
    rows("cleaner_contacts", ["cleaner_id", "phone"], d.cleaners.map((c) => [q(c.id), q(c.phone)])),
    rows(
      "customers",
      ["id", "name", "district", "address_hint", "preferred_cleaner_id"],
      d.customers.map((k) => [q(k.id), q(k.name), q(k.district), q(k.addressHint), opt(k.preferredCleanerId)]),
    ),
    rows("customer_contacts", ["customer_id", "phone"], d.customers.map((k) => [q(k.id), q(k.phone)])),
    rows(
      "visits",
      ["id", "customer_id", "district", "start_min", "duration_min", "required_skills", "cleaner_id", "status"],
      d.visits.map((v) => [
        q(v.id),
        q(v.customerId),
        q(v.district),
        String(v.startMin),
        String(v.durationMin),
        arr(v.requiredSkills),
        opt(v.cleanerId),
        q(v.status),
      ]),
    ),
    "-- The pristine day, restored by reset_demo() and the nightly reset.",
    "insert into private.seed_state (state) values (private.capture_state());",
    "",
  ];
  return out.join("\n");
}

export const SEED_SQL_PATH = "supabase/migrations/20261201000003_demo_data.sql";
