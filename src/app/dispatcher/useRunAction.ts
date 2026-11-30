import { appStore } from "@/app/appStore";
import { showToast } from "@/components/Toast";
import { describeError } from "@/i18n";
import { useI18n } from "@/i18n/useI18n";
import type { ActionResult } from "@/lib/logic";
import type { DemoData } from "@/lib/types";

/**
 * Runs a logic action through the store and reports the outcome:
 * success -> toast with undo; failure -> error toast in plain language.
 */
export function useRunAction() {
  const { t } = useI18n();
  return (action: (d: DemoData) => ActionResult, successText: string): boolean => {
    const result = appStore.run(action);
    if (result.ok) showToast(successText, { undo: true });
    else showToast(describeError(t, appStore.getState().data, result.error), { tone: "error" });
    return result.ok;
  };
}
