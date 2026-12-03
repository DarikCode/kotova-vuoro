import { PersonAvatar } from "@/app/PersonAvatar";
import { Camera, LogOut } from "lucide-react";
import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { useUpdateProfile } from "@/app/data";
import { useRemovePhoto, useSetPhoto, useTeamPhotos } from "@/app/photos";
import { PasswordForm } from "@/app/pages/PasswordForm";
import { SignInMethods } from "@/app/pages/SignInMethods";
import { signOut, switchCompany, useReadySession } from "@/app/session";
import { showToast } from "@/components/Toast";
import { Chip } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Group, GroupRow, LargeTitle, SectionHeader } from "@/components/ui/card";
import { Field, Input, Segmented } from "@/components/ui/field";
import { errorText, type Lang } from "@/i18n";
import { useI18n } from "@/i18n/useI18n";
import { errorCode } from "@/lib/errors";
import { MIN_PASSWORD_LENGTH } from "@/lib/people";
import { isPicture } from "@/lib/photo";

export function ProfilePage() {
  const { t, lang, setLang } = useI18n();
  const s = useReadySession();
  const update = useUpdateProfile(s.profile.id);
  const [name, setName] = useState(s.profile.displayName);
  const [error, setError] = useState<string | null>(null);

  function save(e: FormEvent) {
    e.preventDefault();
    setError(null);
    update.mutate(
      { displayName: name.trim(), locale: lang },
      { onSuccess: () => showToast(t("common.saved")), onError: (err) => setError(errorText(t, errorCode(err))) },
    );
  }

  function changeLang(next: Lang) {
    setLang(next);
    update.mutate({ displayName: s.profile.displayName, locale: next });
  }

  return (
    <div className="flex max-w-[560px] flex-col gap-6">
      <LargeTitle title={t("profile.title")} />

      <div className="flex items-center gap-4 px-1">
        <PersonAvatar userId={s.profile.id} name={s.profile.displayName} size={72} />
        <div className="min-w-0">
          <div className="truncate text-[22px] font-bold tracking-[-0.02em]">{s.profile.displayName}</div>
          <div className="truncate text-[15px] text-muted">{s.profile.email}</div>
        </div>
      </div>

      <PhotoControls userId={s.profile.id} companyId={s.current.company.id} />

      <form onSubmit={save} className="flex flex-col gap-3">
        <Field label={t("profile.name")} error={error}>
          {(p) => <Input {...p} value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="name" />}
        </Field>
        <div className="flex justify-end">
          <Button type="submit" variant="tinted" disabled={!name.trim() || name.trim() === s.profile.displayName || update.isPending}>
            {update.isPending ? t("common.saving") : t("common.save")}
          </Button>
        </div>
      </form>

      <div className="flex flex-col gap-2">
        <span className="px-1 text-[13px] font-semibold text-muted">{t("profile.language")}</span>
        <div>
          <Segmented<Lang>
            label={t("profile.language")}
            value={lang}
            onChange={changeLang}
            options={[
              { value: "fi", label: t("language.fi") },
              { value: "en", label: t("language.en") },
            ]}
          />
        </div>
      </div>

      <section aria-labelledby="password-h" className="flex flex-col gap-2">
        <SectionHeader id="password-h">{t("password.title")}</SectionHeader>
        <p className="m-0 px-1 text-[13px] text-muted">{t("password.lead", { min: MIN_PASSWORD_LENGTH })}</p>
        <PasswordForm onSaved={() => showToast(t("password.saved"))} />
      </section>

      <SignInMethods userId={s.profile.id} timeZone={s.current.company.timeZone} />

      <section aria-labelledby="companies-h" className="flex flex-col gap-2">
        <SectionHeader id="companies-h">{t("profile.company")}</SectionHeader>
        <Group>
          {s.memberships.map((m) => {
            const current = m.company.id === s.current.company.id;
            return (
              <GroupRow key={m.company.id}>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{m.company.name}</span>
                  <span className="block truncate text-[13px] text-muted">{m.roles.map((r) => t(`role.${r}`)).join(", ")}</span>
                </span>
                {current ? (
                  <Chip tone="accent">{t("profile.current")}</Chip>
                ) : (
                  <Button variant="tinted" size="sm" onClick={() => switchCompany(m.company.id)}>
                    {t("profile.switchCompany")}
                  </Button>
                )}
              </GroupRow>
            );
          })}
        </Group>
      </section>

      <Button variant="destructive-tinted" size="lg" onClick={() => void signOut()}>
        <LogOut aria-hidden="true" />
        {t("auth.signOut")}
      </Button>
    </div>
  );
}

/** Add, change or remove your own photo. */
function PhotoControls({ userId, companyId }: { userId: string; companyId: string }) {
  const { t } = useI18n();
  const photos = useTeamPhotos(companyId);
  const has = photos.data?.has(userId) ?? false;
  const setPhoto = useSetPhoto(userId, companyId);
  const removePhoto = useRemovePhoto(userId, companyId);
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const busy = setPhoto.isPending || removePhoto.isPending;

  function chosen(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const check = isPicture(file);
    if (check !== "ok") {
      setError(t(check === "tooBig" ? "profile.photoTooBig" : "profile.photoNotPicture"));
      return;
    }
    setError(null);
    setPhoto.mutate(file, {
      onSuccess: () => showToast(t("profile.photoSaved")),
      onError: () => setError(t("profile.photoFailed")),
    });
  }

  return (
    <div className="-mt-2 flex flex-col gap-2 px-1">
      <div className="flex flex-wrap items-center gap-2">
        <input ref={input} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={chosen} />
        <Button variant="tinted" size="sm" disabled={busy} onClick={() => input.current?.click()}>
          <Camera aria-hidden="true" />
          {setPhoto.isPending ? t("profile.photoSaving") : t(has ? "profile.changePhoto" : "profile.addPhoto")}
        </Button>
        {has ? (
          <Button
            variant="plain"
            size="sm"
            className="text-muted hover:text-text"
            disabled={busy}
            onClick={() =>
              removePhoto.mutate(undefined, {
                onSuccess: () => showToast(t("profile.photoRemoved")),
                onError: () => setError(t("profile.photoFailed")),
              })
            }
          >
            {t("profile.removePhoto")}
          </Button>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="m-0 text-[13px] text-danger">
          {error}
        </p>
      ) : (
        <p className="m-0 text-[13px] text-muted">{t("profile.photoHint")}</p>
      )}
    </div>
  );
}
