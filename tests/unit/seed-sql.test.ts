import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildSeedSql, SEED_SQL_PATH, sqlString } from "@/lib/seedSql";

const path = new URL(`../../${SEED_SQL_PATH}`, import.meta.url);

describe("database seed SQL", () => {
  it("is generated from the same demo data as the app", () => {
    const sql = buildSeedSql();
    if (process.env.UPDATE_SEED_SQL === "1") writeFileSync(path, sql);
    expect(existsSync(path), `${SEED_SQL_PATH} missing: run npm run gen:seed-sql`).toBe(true);
    expect(readFileSync(path, "utf8"), "out of date: run npm run gen:seed-sql").toBe(sql);
  });

  it("escapes quotes in text", () => {
    expect(sqlString("O'Brien")).toBe("'O''Brien'");
    expect(sqlString("x'); drop table visits; --")).toBe("'x''); drop table visits; --'");
  });

  it("covers the full travel matrix (8 x 8)", () => {
    const section = buildSeedSql().split("insert into public.travel_times")[1]!.split(";")[0]!;
    expect(section.match(/\('/g)).toHaveLength(64);
  });
});
