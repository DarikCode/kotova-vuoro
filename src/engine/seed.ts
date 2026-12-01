/**
 * Fictional demo data for Vuorokone.
 *
 * Every name, phone number and customer is invented. Phone numbers use the
 * +358 40 000 00xx / +358 50 000 00xx ranges, which are not in use.
 *
 * The day is fixed (Tue 1 Dec 2026, now 07:00) and the data is designed so
 * every workflow and exception can be tried. Scenarios (Aino reports sick):
 *
 *  A. Happy path   v-01 Kallio 07:45  -> Mikko, Elina, Ville eligible
 *                                        (Mikko knows the customer)
 *  B. Rest rule    v-01               -> Tuomas finished 22:00 yesterday, so
 *                                        he can't start before 09:00 (override)
 *  C. No candidate v-02 move-out 10:30 -> only Jari has the skill and he is busy;
 *                                        moving it to 12:30 makes it fit
 *  D. Weekly limit v-03 Töölö 14:15   -> Leena knows the customer but would go
 *                                        30 min over her 25 h week (override);
 *                                        Elina is eligible
 *  E. Many options v-04 Töölö 18:00   -> Mikko, Leena, Sanna, Elina eligible
 *  F. Second sick  Mikko takes v-01, then reports sick himself -> v-01 is
 *                  uncovered again together with his own visits
 */
import { parseTime } from "@/engine/time";
import type { Cleaner, Customer, DemoData, District, DistrictId, Skill, TravelMatrix, Visit } from "@/engine/types";

export const DEMO_DATE = "2026-12-01";
export const DEMO_NOW_MIN = parseTime("07:00");

/** Visits are only planned inside the working day. */
export const WORKDAY_START_MIN = parseTime("07:00");
export const WORKDAY_END_MIN = parseTime("20:00");

export const DISTRICTS: District[] = [
  { id: "kallio", name: "Kallio" },
  { id: "kamppi", name: "Kamppi" },
  { id: "toolo", name: "Töölö" },
  { id: "pasila", name: "Pasila" },
  { id: "herttoniemi", name: "Herttoniemi" },
  { id: "lauttasaari", name: "Lauttasaari" },
  { id: "munkkiniemi", name: "Munkkiniemi" },
  { id: "itakeskus", name: "Itäkeskus" },
];

/** Simplified public-transport minutes between districts (upper triangle). */
const TRAVEL_PAIRS: [DistrictId, DistrictId, number][] = [
  ["kallio", "kamppi", 15],
  ["kallio", "toolo", 18],
  ["kallio", "pasila", 12],
  ["kallio", "herttoniemi", 20],
  ["kallio", "lauttasaari", 25],
  ["kallio", "munkkiniemi", 25],
  ["kallio", "itakeskus", 22],
  ["kamppi", "toolo", 10],
  ["kamppi", "pasila", 15],
  ["kamppi", "herttoniemi", 25],
  ["kamppi", "lauttasaari", 12],
  ["kamppi", "munkkiniemi", 18],
  ["kamppi", "itakeskus", 30],
  ["toolo", "pasila", 12],
  ["toolo", "herttoniemi", 28],
  ["toolo", "lauttasaari", 20],
  ["toolo", "munkkiniemi", 12],
  ["toolo", "itakeskus", 32],
  ["pasila", "herttoniemi", 25],
  ["pasila", "lauttasaari", 22],
  ["pasila", "munkkiniemi", 18],
  ["pasila", "itakeskus", 25],
  ["herttoniemi", "lauttasaari", 32],
  ["herttoniemi", "munkkiniemi", 35],
  ["herttoniemi", "itakeskus", 12],
  ["lauttasaari", "munkkiniemi", 22],
  ["lauttasaari", "itakeskus", 40],
  ["munkkiniemi", "itakeskus", 40],
];

/** Moving between two addresses in the same district. */
export const SAME_DISTRICT_TRAVEL_MIN = 5;

export function buildTravelMatrix(): TravelMatrix {
  const ids = DISTRICTS.map((d) => d.id);
  const m = Object.fromEntries(
    ids.map((a) => [a, Object.fromEntries(ids.map((b) => [b, a === b ? SAME_DISTRICT_TRAVEL_MIN : -1]))]),
  ) as TravelMatrix;
  for (const [a, b, min] of TRAVEL_PAIRS) {
    m[a][b] = min;
    m[b][a] = min;
  }
  return m;
}

function cleaner(
  id: string,
  name: string,
  n: number,
  skills: Skill[],
  homeDistrict: DistrictId,
  weeklyHours: number,
  workedHours: number,
  prevShiftEnd: string,
  knownCustomerIds: string[],
): Cleaner {
  return {
    id,
    name,
    phone: `+358 40 000 00${String(n).padStart(2, "0")}`,
    skills,
    homeDistrict,
    weeklyMaxMin: weeklyHours * 60,
    workedThisWeekMin: workedHours * 60,
    prevShiftEndMin: parseTime(prevShiftEnd) - 1440,
    knownCustomerIds,
  };
}

const CLEANERS: Cleaner[] = [
  cleaner("c-aino", "Aino Lehtinen", 1, ["basic", "windows", "moveout", "pets"], "kallio", 37.5, 8, "16:00", ["k-01", "k-03", "k-04"]),
  cleaner("c-mikko", "Mikko Salonen", 2, ["basic", "deep", "windows"], "pasila", 37.5, 7.5, "15:30", ["k-01", "k-05", "k-06"]),
  cleaner("c-leena", "Leena Virtanen", 3, ["basic", "pets", "windows"], "toolo", 25, 20, "17:00", ["k-03", "k-07"]),
  cleaner("c-jari", "Jari Nieminen", 4, ["basic", "moveout", "deep"], "itakeskus", 37.5, 7, "16:00", ["k-08", "k-09"]),
  cleaner("c-sanna", "Sanna Koskinen", 5, ["basic", "windows"], "lauttasaari", 37.5, 15, "16:30", ["k-10", "k-11"]),
  cleaner("c-tuomas", "Tuomas Heikkinen", 6, ["basic", "deep", "pets"], "herttoniemi", 37.5, 10, "22:00", ["k-12", "k-13"]),
  cleaner("c-elina", "Elina Mäkinen", 7, ["basic", "windows", "pets"], "kamppi", 25, 10, "16:00", ["k-14"]),
  cleaner("c-ville", "Ville Laaksonen", 8, ["basic", "deep"], "munkkiniemi", 37.5, 5, "15:00", ["k-15", "k-16"]),
];

function customer(n: number, name: string, district: DistrictId, addressHint: string, preferredCleanerId?: string): Customer {
  const id = `k-${String(n).padStart(2, "0")}`;
  return {
    id,
    name,
    district,
    addressHint,
    phone: `+358 50 000 00${String(n).padStart(2, "0")}`,
    ...(preferredCleanerId ? { preferredCleanerId } : {}),
  };
}

const CUSTOMERS: Customer[] = [
  customer(1, "Perhe Aaltonen", "kallio", "Kerrostalo, B-rappu"),
  customer(2, "Tapio Rantanen", "itakeskus", "Rivitalo, pääty, muutto"),
  customer(3, "Perhe Hiltunen", "toolo", "Kerrostalo, 4. krs, koira", "c-aino"),
  customer(4, "Marjatta Kivelä", "toolo", "Kerrostalo, hissi"),
  customer(5, "Perhe Rautio", "pasila", "Kerrostalo, A-rappu"),
  customer(6, "Antti Peltola", "kallio", "Yksiö, pihan puolella"),
  customer(7, "Perhe Suominen", "toolo", "Kerrostalo, kissa"),
  customer(8, "Liisa Lindqvist", "herttoniemi", "Kerrostalo, 2. krs, muutto"),
  customer(9, "Perhe Halonen", "itakeskus", "Paritalo"),
  customer(10, "Kaisa Ström", "lauttasaari", "Kerrostalo, merinäköala"),
  customer(11, "Perhe Nurmi", "kamppi", "Kerrostalo, C-rappu"),
  customer(12, "Perhe Väisänen", "herttoniemi", "Rivitalo, kaksi koiraa"),
  customer(13, "Eero Manninen", "itakeskus", "Kerrostalo, 7. krs"),
  customer(14, "Perhe Kallio-Berg", "kamppi", "Kerrostalo, kissa"),
  customer(15, "Perhe Saarinen", "munkkiniemi", "Omakotitalo"),
  customer(16, "Helena Toivonen", "toolo", "Kerrostalo, 1. krs"),
];

function visit(
  n: number,
  customerId: string,
  district: DistrictId,
  start: string,
  durationMin: number,
  requiredSkills: Skill[],
  cleanerId: string,
): Visit {
  return {
    id: `v-${String(n).padStart(2, "0")}`,
    customerId,
    district,
    startMin: parseTime(start),
    durationMin,
    requiredSkills,
    cleanerId,
    status: "planned",
  };
}

const VISITS: Visit[] = [
  // Aino (reported sick in the demo)
  visit(1, "k-01", "kallio", "07:45", 120, ["basic"], "c-aino"),
  visit(2, "k-02", "itakeskus", "10:30", 180, ["moveout"], "c-aino"),
  visit(3, "k-03", "toolo", "14:15", 210, ["basic", "pets"], "c-aino"),
  visit(4, "k-04", "toolo", "18:00", 90, ["windows"], "c-aino"),
  // Mikko
  visit(5, "k-05", "pasila", "10:30", 120, ["deep"], "c-mikko"),
  visit(6, "k-06", "kallio", "13:30", 150, ["windows"], "c-mikko"),
  // Leena
  visit(7, "k-07", "toolo", "08:00", 120, ["pets"], "c-leena"),
  // Jari
  visit(8, "k-08", "herttoniemi", "09:30", 150, ["moveout"], "c-jari"),
  visit(9, "k-09", "itakeskus", "16:00", 120, ["deep"], "c-jari"),
  // Sanna
  visit(10, "k-10", "lauttasaari", "08:00", 180, ["windows"], "c-sanna"),
  visit(11, "k-11", "kamppi", "12:00", 120, ["basic"], "c-sanna"),
  // Tuomas
  visit(12, "k-12", "herttoniemi", "10:30", 150, ["deep", "pets"], "c-tuomas"),
  visit(13, "k-13", "itakeskus", "14:00", 120, ["basic"], "c-tuomas"),
  // Elina
  visit(14, "k-14", "kamppi", "10:30", 150, ["pets", "windows"], "c-elina"),
  // Ville
  visit(15, "k-15", "munkkiniemi", "10:30", 120, ["deep"], "c-ville"),
  visit(16, "k-16", "toolo", "13:00", 120, ["basic"], "c-ville"),
];

/** A fresh, independent copy of the demo data (used by reset). */
export function createDemoData(): DemoData {
  return structuredClone({
    date: DEMO_DATE,
    nowMin: DEMO_NOW_MIN,
    districts: DISTRICTS,
    travel: buildTravelMatrix(),
    cleaners: CLEANERS,
    customers: CUSTOMERS,
    visits: VISITS,
    absences: [],
    log: [],
    outbox: [],
    checkIns: [],
    offers: [],
  });
}
