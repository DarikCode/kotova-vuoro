/**
 * Parity: the database rule engine (private.rule_violations, SQL) must give
 * exactly the same answer as checkRules in logic.ts for every visit x
 * cleaner pair, both on the starting day and after Aino is reported sick.
 *
 * Needs the local Supabase stack (npx supabase start); skipped otherwise,
 * e.g. in CI where no database is running.
 */
import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { checkRules, reportSick } from "@/lib/logic";
import { createDemoData } from "@/lib/seed";
import type { DemoData } from "@/lib/types";

const CONTAINER = "supabase_db_kotova-vuorodemo";

function dbRunning(): boolean {
  try {
    return execFileSync("docker", ["inspect", "-f", "{{.State.Status}}", CONTAINER], { encoding: "utf8" }).trim() === "running";
  } catch {
    return false;
  }
}

/** Runs SQL inside a transaction that is always rolled back. */
function psql(sql: string): string {
  return execFileSync(
    "docker",
    ["exec", "-i", CONTAINER, "psql", "-U", "postgres", "-At", "-v", "ON_ERROR_STOP=1"],
    { input: `begin;\n${sql}\nrollback;\n`, encoding: "utf8" },
  );
}

const PAIRS_SQL = `
select v.id || '|' || c.id || '|' || array_to_string(private.rule_violations(v.id, c.id), ',')
from public.visits v cross join public.cleaners c
order by v.id, c.id;`;

function sqlResults(setup = ""): Map<string, string> {
  // Start from the seed inside this (rolled-back) transaction, so other test
  // files using the same local database can't change what we compare.
  const out = psql(`select private.reset_to_seed();\n${setup}\n${PAIRS_SQL}`)
    .split("\n")
    .filter((l) => l.includes("|"));
  return new Map(out.map((l) => { const [v, c, codes] = l.split("|"); return [`${v}|${c}`, codes ?? ""]; }));
}

function tsResults(d: DemoData): Map<string, string> {
  const m = new Map<string, string>();
  for (const v of d.visits) for (const c of d.cleaners) {
    m.set(`${v.id}|${c.id}`, checkRules(d, v, c.id).violations.map((x) => x.code).join(","));
  }
  return m;
}

describe.skipIf(!dbRunning())("database rules match logic.ts (local Supabase)", () => {
  it("on the starting day: all 128 visit x cleaner pairs agree", () => {
    const sql = sqlResults();
    const ts = tsResults(createDemoData());
    expect(sql.size).toBe(128);
    expect(Object.fromEntries(sql)).toEqual(Object.fromEntries(ts));
  });

  it("after Aino is reported sick: all pairs still agree", () => {
    const sql = sqlResults(
      "select set_config('request.jwt.claims', '{\"sub\":\"00000000-0000-4000-a000-000000000001\"}', true);\n" +
        "select public.report_sick('c-aino');",
    );
    const r = reportSick(createDemoData(), "c-aino");
    if (!r.ok) throw new Error("setup");
    expect(Object.fromEntries(sql)).toEqual(Object.fromEntries(tsResults(r.data)));
  });
});
