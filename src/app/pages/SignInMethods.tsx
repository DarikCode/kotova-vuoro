import { ScanFace } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { deviceName, passkeysSupported, useAddPasskey, useRemovePasskey, useSetSignInPhone, useSignInMethods } from "@/app/signIn";
import { showToast } from "@/components/Toast";
import { Button } from "@/components/ui/button";
import { Group, GroupRow, SectionHeader } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/field";
import { errorText } from "@/i18n";
import { useI18n } from "@/i18n/useI18n";
import { formatDate, localDate } from "@/lib/datetime";
import { errorCode } from "@/lib/errors";
import { formatPhone, normalizePhone } from "@/lib/phone";

/** Profile section: the person's own sign-in phone number and passkeys. */
export function SignInMethods({ userId, timeZone }: { userId: string; timeZone: string }) {
  const { t, lang } = useI18n();
  const methods = useSignInMethods(userId);
  const setPhone = useSetSignInPhone(userId);
  const addPasskey = useAddPasskey(userId);
  const removePasskey = useRemovePasskey(userId);
  const saved = methods.data?.phone ?? null;
  const [phone, setValue] = useState("");
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [passkeyError, setPasskeyError] = useState<string | null>(null);
  const supported = passkeysSupported();

  useEffect(() => setValue(saved ? formatPhone(saved) : ""), [saved]);

  function savePhone(e: FormEvent) {
    e.preventDefault();
    const number = normalizePhone(phone);
    if (!number) return setPhoneError(t("login.invalidPhone"));
    setPhoneError(null);
    setPhone.mutate(number, {
      onSuccess: () => showToast(t("methods.phoneSaved")),
      onError: (err) => setPhoneError(errorCode(err) === "duplicate" ? t("methods.phoneTaken") : errorText(t, errorCode(err))),
    });
  }

  function add() {
    setPasskeyError(null);
    const name = deviceName();
    addPasskey.mutate(name, {
      onSuccess: () => showToast(t("methods.passkeyAdded", { name })),
      onError: (err) => setPasskeyError(errorCode(err) === "duplicate" ? t("methods.passkeyDuplicate") : errorText(t, errorCode(err))),
    });
  }

  const day = (d: Date) => formatDate(localDate(d, timeZone), lang);
  const typed = normalizePhone(phone);

  return (
    <section aria-labelledby="methods-h" className="flex flex-col gap-3">
      <SectionHeader id="methods-h">{t("methods.title")}</SectionHeader>

      <form onSubmit={savePhone} noValidate className="flex flex-col gap-3">
        <Field label={t("methods.phone")} error={phoneError} hint={t("methods.phoneHint")}>
          {(p) => <Input {...p} type="tel" inputMode="tel" autoComplete="tel" placeholder="040 123 4567" value={phone} onChange={(e) => setValue(e.target.value)} />}
        </Field>
        <div className="flex justify-end gap-2">
          {saved ? (
            <Button
              variant="plain"
              disabled={setPhone.isPending}
              onClick={() => setPhone.mutate(null, { onSuccess: () => showToast(t("methods.phoneRemoved")) })}
            >
              {t("methods.phoneRemove")}
            </Button>
          ) : null}
          <Button type="submit" variant="tinted" disabled={setPhone.isPending || !phone.trim() || (typed !== null && typed === saved)}>
            {t("methods.phoneSave")}
          </Button>
        </div>
      </form>

      <div className="mt-2 flex flex-col gap-2">
        <h3 className="m-0 px-1 text-[15px] font-semibold">{t("methods.passkeys")}</h3>
        <p className="m-0 px-1 text-[13px] text-muted">{supported ? t("methods.passkeysLead") : t("methods.passkeysUnsupported")}</p>
        <Group>
          {(methods.data?.passkeys ?? []).length === 0 ? (
            <div className="px-4 py-3 text-sm text-muted">{t("methods.passkeysNone")}</div>
          ) : (
            methods.data!.passkeys.map((k) => (
              <GroupRow key={k.id}>
                <ScanFace className="size-5 shrink-0 text-muted" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{k.deviceName}</span>
                  <span className="block text-[13px] text-muted">
                    {t("methods.passkeyMeta", { date: day(k.createdAt) })}
                    {k.lastUsedAt ? ` · ${t("methods.passkeyUsed", { date: day(k.lastUsedAt) })}` : ""}
                  </span>
                </span>
                <Button
                  variant="destructive-tinted"
                  size="sm"
                  aria-label={t("methods.passkeyRemoveAria", { name: k.deviceName })}
                  disabled={removePasskey.isPending}
                  onClick={() => removePasskey.mutate(k.id, { onSuccess: () => showToast(t("methods.passkeyRemoved")) })}
                >
                  {t("methods.passkeyRemove")}
                </Button>
              </GroupRow>
            ))
          )}
        </Group>
        {passkeyError ? (
          <p role="alert" className="m-0 px-1 text-[13px] text-danger">
            {passkeyError}
          </p>
        ) : null}
        {supported ? (
          <div className="flex justify-end">
            <Button variant="tinted" onClick={add} disabled={addPasskey.isPending}>
              <ScanFace aria-hidden="true" />
              {t("methods.passkeyAdd")}
            </Button>
          </div>
        ) : null}
      </div>
    </section>
  );
}
