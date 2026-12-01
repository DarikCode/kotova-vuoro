import { useCallback, useMemo, useSyncExternalStore } from "react";
import { translator, type Translate } from "@/i18n";
import type { Lang } from "@/i18n/format";

const LANG_KEY = "vuorokone:lang";
const listeners = new Set<() => void>();

function readSaved(): Lang {
  try {
    return window.localStorage.getItem(LANG_KEY) === "en" ? "en" : "fi";
  } catch {
    return "fi";
  }
}

let current: Lang = typeof window === "undefined" ? "fi" : readSaved();
if (typeof document !== "undefined") document.documentElement.lang = current;

export function setLang(lang: Lang): void {
  current = lang;
  document.documentElement.lang = lang;
  try {
    window.localStorage.setItem(LANG_KEY, lang);
  } catch {
    // language still switches for this tab
  }
  for (const l of listeners) l();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Current language and its translate function. Finnish by default. */
export function useI18n(): { lang: Lang; t: Translate; setLang: (lang: Lang) => void; toggleLang: () => void } {
  const lang = useSyncExternalStore(subscribe, () => current, () => "fi" as Lang);
  const t = useMemo(() => translator(lang), [lang]);
  const toggleLang = useCallback(() => setLang(lang === "fi" ? "en" : "fi"), [lang]);
  return { lang, t, setLang, toggleLang };
}
