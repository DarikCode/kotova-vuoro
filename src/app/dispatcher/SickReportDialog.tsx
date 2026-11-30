import { useId, useState } from "react";
import { appStore, useAppState } from "@/app/appStore";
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
import type { Cleaner } from "@/lib/types";

/** Confirms a sick report. Shows how many visits it will affect before anything changes. */
export function SickReportDialog({
  cleaner,
  onClose,
  onReported,
}: {
  cleaner: Cleaner | null;
  onClose: () => void;
  /** Called after a successful report, e.g. to open the coverage panel. */
  onReported?: () => void;
}) {
  const { t } = useI18n();
  const { data } = useAppState();
  const [reason, setReason] = useState("");
  const reasonId = useId();

  const affected = cleaner
    ? data.visits.filter((v) => v.cleanerId === cleaner.id && v.startMin >= data.nowMin).length
    : 0;

  const close = () => {
    setReason("");
    onClose();
  };

  const confirm = async () => {
    if (!cleaner) return;
    const result = await appStore.dispatch({ type: "reportSick", cleanerId: cleaner.id, reason });
    if (result.ok) {
      showToast(t("sick.done", { name: cleaner.name, count: affected }), { undo: true });
      close();
      if (affected > 0) onReported?.();
      return;
    } else {
      showToast(describeError(t, data, result.error), { tone: "error" });
    }
    close();
  };

  return (
    <Dialog open={cleaner !== null} onOpenChange={(open) => !open && close()}>
      <DialogContent className="sm:max-w-md" closeLabel={t("common.close")}>
        <DialogHeader>
          <DialogTitle>{cleaner ? t("sick.title", { name: cleaner.name }) : ""}</DialogTitle>
          <DialogDescription>
            {affected > 0 ? t("sick.body", { count: affected }) : t("sick.bodyNone")}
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
            placeholder={t("sick.reasonPlaceholder")}
            maxLength={200}
            className="block min-h-11 w-full rounded-md border bg-bg px-3 text-base text-text placeholder:text-muted"
          />
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={close} className="min-h-11">
            {t("sick.cancel")}
          </Button>
          <Button variant="destructive" onClick={() => void confirm()} className="min-h-11">
            {t("sick.confirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
