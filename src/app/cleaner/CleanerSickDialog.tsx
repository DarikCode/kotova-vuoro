import { useId, useState } from "react";
import { appStore } from "@/app/appStore";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/animate-ui/components/radix/dialog";
import { showToast } from "@/components/Toast";
import { Button } from "@/components/ui/button";
import { describeError } from "@/i18n";
import { useI18n } from "@/i18n/useI18n";

/** "Olen sairas": the cleaner reports herself sick from her phone. */
export function CleanerSickDialog({
  open,
  cleanerId,
  affected,
  onClose,
}: {
  open: boolean;
  cleanerId: string;
  /** Visits that will go to the dispatcher for re-coverage. */
  affected: number;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const reasonId = useId();

  const close = () => {
    setReason("");
    onClose();
  };

  const confirm = async () => {
    if (busy) return;
    setBusy(true);
    const result = await appStore.dispatch({ type: "reportSick", cleanerId, reason });
    setBusy(false);
    if (result.ok) showToast(t("cleaner.sickDoneTitle"));
    else showToast(describeError(t, appStore.getState().data, result.error), { tone: "error" });
    close();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent className="sm:max-w-md" closeLabel={t("common.close")}>
        <DialogHeader>
          <DialogTitle>{t("cleaner.sickTitle")}</DialogTitle>
          <DialogDescription>
            {affected > 0 ? t("cleaner.sickBody", { count: affected }) : t("cleaner.sickBodyNone")}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <label htmlFor={reasonId} className="text-sm font-medium">
            {t("sick.reason")}
          </label>
          <input
            id={reasonId}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && void confirm()}
            placeholder={t("cleaner.sickPlaceholder")}
            maxLength={200}
            className="block min-h-11 w-full rounded-md border bg-bg px-3 text-base text-text placeholder:text-muted"
          />
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={close} className="min-h-11">
            {t("sick.cancel")}
          </Button>
          <Button variant="destructive" onClick={() => void confirm()} disabled={busy} className="min-h-11">
            {t("sick.confirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
