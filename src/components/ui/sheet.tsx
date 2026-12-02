import type { FormEvent, ReactNode } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/animate-ui/components/radix/dialog";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/useI18n";
import { cn } from "@/lib/utils";

/**
 * A form in a dialog: fixed title and buttons, scrolling body. Used for every
 * create/edit form so they all look and behave the same.
 */
export function FormSheet({
  title,
  description,
  submitLabel,
  busy,
  error,
  onSubmit,
  onClose,
  children,
  extraActions,
  wide,
}: {
  title: string;
  description?: string;
  submitLabel: string;
  busy?: boolean;
  error?: string | null;
  onSubmit: () => void;
  onClose: () => void;
  children: ReactNode;
  extraActions?: ReactNode;
  wide?: boolean;
}) {
  const { t } = useI18n();
  function submit(e: FormEvent) {
    e.preventDefault();
    onSubmit();
  }
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        closeLabel={t("common.close")}
        className={cn("flex max-h-[min(90dvh,860px)] flex-col gap-0 rounded-3xl border-0 p-0 shadow-float", wide ? "sm:max-w-[620px]" : "sm:max-w-[480px]")}
      >
        <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
          <DialogHeader className="px-6 pt-6 pb-4">
            <DialogTitle className="text-[22px] font-bold tracking-[-0.02em]">{title}</DialogTitle>
            {description ? <DialogDescription className="text-[15px]">{description}</DialogDescription> : null}
          </DialogHeader>
          <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-6 pb-2">{children}</div>
          {error ? (
            <p role="alert" className="mx-6 mt-3 mb-0 rounded-xl bg-danger-soft px-3.5 py-2.5 text-sm text-danger">
              {error}
            </p>
          ) : null}
          <DialogFooter className="items-center gap-2 border-t border-line-soft px-6 py-4 sm:justify-between">
            <div className="flex gap-2">{extraActions}</div>
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <Button variant="gray" onClick={onClose}>
                {t("common.cancel")}
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? t("common.saving") : submitLabel}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Asks before something that can't be undone. */
export function ConfirmDialog({
  title,
  body,
  confirmLabel,
  busy,
  destructive = true,
  onConfirm,
  onClose,
}: {
  title: string;
  body: string;
  confirmLabel: string;
  busy?: boolean;
  destructive?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent closeLabel={t("common.close")} className="rounded-3xl border-0 p-6 shadow-float sm:max-w-[420px]">
        <DialogHeader>
          <DialogTitle className="text-[22px] font-bold tracking-[-0.02em]">{title}</DialogTitle>
          <DialogDescription className="text-[15px]">{body}</DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2">
          <Button variant="gray" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button variant={destructive ? "destructive" : "filled"} disabled={busy} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
