/** Pure text helpers shared by the app's UI texts and the rules engine. */

export type Lang = "fi" | "en";
export type Params = Record<string, string | number>;

/** Fills `{name}` placeholders. Unknown placeholders are left visible so they get noticed. */
export function interpolate(template: string, params: Params = {}): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) => (name in params ? String(params[name]) : match));
}

/** 90 -> "1 h 30 min", 45 -> "45 min", 120 -> "2 h". Same format in both languages. */
export function formatDuration(min: number): string {
  const abs = Math.abs(Math.round(min));
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}
