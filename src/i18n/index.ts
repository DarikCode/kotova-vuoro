/**
 * UI translation helpers. Pure functions (no React) so they are unit-tested;
 * src/i18n/useI18n.ts binds them to the current language.
 */
import { en } from "@/i18n/en";
import { fi, type MessageKey } from "@/i18n/fi";
import { formatDuration, interpolate, type Lang, type Params } from "@/i18n/format";
import type { ErrorCode } from "@/lib/errors";

export type { Lang, MessageKey, Params };
export { formatDuration, interpolate };

export const DICTIONARIES: Record<Lang, Record<MessageKey, string>> = { fi, en };
export const LANGS: Lang[] = ["fi", "en"];

export type Translate = (key: MessageKey, params?: Params) => string;

export function translator(lang: Lang): Translate {
  const dict = DICTIONARIES[lang];
  return (key, params) => interpolate(dict[key] ?? fi[key] ?? key, params);
}

export const errorText = (t: Translate, code: ErrorCode): string => t(`error.${code}`);
