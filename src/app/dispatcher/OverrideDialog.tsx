import { AlertTriangle } from "lucide-react";
import { useId, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/animate-ui/components/radix/dialog";
import { Button } from "@/components/ui/button";
import { describeViolation } from "@/i18n";
import { useI18n } from "@/i18n/useI18n";
import { getCleaner, MIN_OVERRIDE_REASON_LENGTH, type Candidate } from "@/lib/logic";
import type { DemoData } from "@/lib/types";

/**
 * An explicit, written override. The button stays disabled until the reason
 * is long enough, and the logic checks the same rule again on submit.
 */
export function OverrideDialog({
  data,
  candidate,
  onConfirm,
  onClose,
}: {
  data: DemoData;
  candidate: Candidate | null;
  onConfirm: (reason: string) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [reason, setReason] = useState("");
  const reasonId = useId();
  const helpId = useId();
  const valid = reason.trim().length >= MIN_OVERRIDE_REASON_LENGTH;

  const close = () => {
    setReason("");
    onClose();
  };
  const confirm = () => {
    if (!valid) return;
    onConfirm(reason.trim());
    setReason("");
  };

  return (
    <Dialog open={candidate !== null} onOpenChange={(open) => !open && close()}>
      <DialogContent className="sm:max-w-md" closeLabel={t("common.close")}>
        <DialogHeader>
          <DialogTitle>
            {candidate ? t("override.title", { name: getCleaner(data, candidate.cleanerId).name }) : ""}
          </DialogTitle>
          <DialogDescription>{t("override.body")}</DialogDescription>
        </DialogHeader>
        <ul className="m-0 list-none space-y-1 rounded-md bg-warning-soft p-3">
          {candidate?.violations.map((v) => (
            <li key={v.code} className="flex items-start gap-2 text-sm font-medium text-warning">
              <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              {describeViolation(t, data, v)}
            </li>
          ))}
        </ul>
        <div className="space-y-1.5">
          <label htmlFor={reasonId} className="text-sm font-medium">
            {t("override.reason")}
          </label>
          <textarea
            id={reasonId}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={t("override.placeholder")}
            aria-describedby={helpId}
            aria-required="true"
            rows={3}
            maxLength={300}
            className="block w-full rounded-md border bg-bg px-3 py-2 text-base text-text placeholder:text-muted"
          />
          <p id={helpId} className="m-0 text-xs text-muted">
            {t("override.help")}
          </p>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={close} className="min-h-11">
            {t("common.cancel")}
          </Button>
          <Button onClick={confirm} disabled={!valid} className="min-h-11">
            {t("override.confirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
