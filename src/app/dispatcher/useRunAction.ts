import { appStore } from "@/app/appStore";
import { showToast } from "@/components/Toast";
import { describeError } from "@/i18n";
import { useI18n } from "@/i18n/useI18n";
import type { Command } from "@/lib/commands";

/**
 * Sends a command through the store and reports the outcome:
 * success -> toast with undo; failure -> error toast in plain language.
 */
export function useRunAction() {
  const { t } = useI18n();
  return async (cmd: Command, successText: string): Promise<boolean> => {
    const result = await appStore.dispatch(cmd);
    if (result.ok) showToast(successText, { undo: true });
    else showToast(describeError(t, appStore.getState().data, result.error), { tone: "error" });
    return result.ok;
  };
}
