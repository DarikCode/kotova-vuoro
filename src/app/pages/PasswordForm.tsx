import { useState, type FormEvent } from "react";
import { setPassword } from "@/app/session";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { errorText } from "@/i18n";
import { useI18n } from "@/i18n/useI18n";
import { errorCode } from "@/lib/errors";
import { MIN_PASSWORD_LENGTH, passwordProblem } from "@/lib/people";

/**
 * New password, typed twice. Used on the profile page (set or change) and on
 * the page a password-reset link opens.
 */
export function PasswordForm({ onSaved, size = "md" }: { onSaved: () => void; size?: "md" | "lg" }) {
  const { t } = useI18n();
  const [password, setValue] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<{ password?: string; confirm?: string }>({});
  const [saving, setSaving] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const problem = passwordProblem(password, confirm);
    if (problem === "short") return setErrors({ password: t("password.short", { min: MIN_PASSWORD_LENGTH }) });
    if (problem === "mismatch") return setErrors({ confirm: t("password.mismatch") });
    setErrors({});
    setSaving(true);
    const { error } = await setPassword(password);
    setSaving(false);
    if (error) {
      setErrors({ password: errorText(t, errorCode(error)) });
      return;
    }
    setValue("");
    setConfirm("");
    onSaved();
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      <Field label={t("password.new")} error={errors.password}>
        {(p) => (
          <Input {...p} type="password" autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH} value={password} onChange={(e) => setValue(e.target.value)} />
        )}
      </Field>
      <Field label={t("password.confirm")} error={errors.confirm}>
        {(p) => <Input {...p} type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />}
      </Field>
      <div className="flex justify-end">
        <Button type="submit" variant={size === "lg" ? "filled" : "tinted"} size={size} className={size === "lg" ? "w-full" : undefined} disabled={saving || !password}>
          {saving ? t("common.saving") : t("password.save")}
        </Button>
      </div>
    </form>
  );
}
