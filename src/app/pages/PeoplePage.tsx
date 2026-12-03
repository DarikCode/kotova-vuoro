import { PersonAvatar } from "@/app/PersonAvatar";
import { Copy, Ellipsis, Plus, Trash2, UserCog } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router";
import {
  useInvitations,
  useInviteMember,
  useMembers,
  useRemoveMember,
  useRevokeInvitation,
  useSetMemberRoles,
  type Member,
} from "@/app/data";
import { useReadySession } from "@/app/session";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/animate-ui/components/radix/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/animate-ui/components/radix/dropdown-menu";
import { showToast } from "@/components/Toast";
import { Avatar } from "@/components/ui/avatar";
import { Chip } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Group, GroupRow, LargeTitle, SectionHeader } from "@/components/ui/card";
import { CheckChip, Field, Input } from "@/components/ui/field";
import { errorText, type Translate } from "@/i18n";
import { useI18n } from "@/i18n/useI18n";
import { formatDateTime } from "@/lib/datetime";
import { errorCode } from "@/lib/errors";
import { looksLikeEmail, normalizeEmail } from "@/lib/people";
import { assignableRoles, canManageMember, canManagePeople, sortRoles, type Role } from "@/lib/roles";

const signInLink = (email: string) => `${window.location.origin}/login?email=${encodeURIComponent(email)}`;

async function copy(text: string, t: Translate) {
  try {
    await navigator.clipboard.writeText(text);
    showToast(t("invite.copied"));
  } catch {
    showToast(text);
  }
}

export function PeoplePage() {
  const { t, lang } = useI18n();
  const s = useReadySession();
  const company = s.current.company;
  const myRoles = s.current.roles;
  const manage = canManagePeople(myRoles);

  const members = useMembers(company.id);
  const invitations = useInvitations(company.id, manage);
  const [inviting, setInviting] = useState(false);
  const [editing, setEditing] = useState<Member | null>(null);
  const [removing, setRemoving] = useState<Member | null>(null);
  const revoke = useRevokeInvitation(company.id);

  const count = members.data?.length ?? 0;

  return (
    <div className="flex flex-col gap-6">
      <LargeTitle
        title={t("people.title")}
        subtitle={members.data ? (count === 1 ? t("people.countOne") : t("people.count", { count })) : t("common.loading")}
        actions={
          manage ? (
            <Button onClick={() => setInviting(true)}>
              <Plus aria-hidden="true" />
              {t("people.invite")}
            </Button>
          ) : null
        }
      />

      {members.isError ? <LoadError onRetry={() => void members.refetch()} /> : null}

      <section aria-labelledby="members-h" className="flex flex-col gap-2">
        <SectionHeader id="members-h">{t("people.members")}</SectionHeader>
        <Group>
          {(members.data ?? []).map((m) => {
            const isMe = m.userId === s.profile.id;
            return (
              <GroupRow key={m.userId}>
                <Link to={`/people/${m.userId}`} className="flex min-w-0 flex-1 items-center gap-3 rounded-lg text-text no-underline hover:opacity-80">
                  <PersonAvatar userId={m.userId} name={m.displayName} size={40} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">
                      {m.displayName}
                      {isMe ? <span className="font-normal text-muted"> · {t("people.you")}</span> : null}
                    </span>
                    <span className="block truncate text-[13px] text-muted">{m.email}</span>
                  </span>
                </Link>
                <div className="hidden flex-wrap justify-end gap-1.5 sm:flex">
                  {m.roles.map((r) => (
                    <Chip key={r} tone={r === "owner" || r === "admin" ? "accent" : "neutral"}>
                      {t(`role.${r}`)}
                    </Chip>
                  ))}
                </div>
                {manage && canManageMember(myRoles, m.roles) ? (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="gray" size="icon-sm" aria-label={t("common.more", { name: m.displayName })}>
                        <Ellipsis aria-hidden="true" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="min-w-52">
                      <DropdownMenuItem onSelect={() => setEditing(m)}>
                        <UserCog aria-hidden="true" />
                        {t("people.editRoles")}
                      </DropdownMenuItem>
                      {!isMe ? (
                        <DropdownMenuItem variant="destructive" onSelect={() => setRemoving(m)}>
                          <Trash2 aria-hidden="true" />
                          {t("people.remove")}
                        </DropdownMenuItem>
                      ) : null}
                    </DropdownMenuContent>
                  </DropdownMenu>
                ) : null}
              </GroupRow>
            );
          })}
          {members.isPending ? <GroupRow className="text-muted">{t("common.loading")}</GroupRow> : null}
        </Group>
      </section>

      {manage && (invitations.data?.length ?? 0) > 0 ? (
        <section aria-labelledby="pending-h" className="flex flex-col gap-2">
          <SectionHeader id="pending-h">{t("people.pending")}</SectionHeader>
          <Group>
            {invitations.data!.map((inv) => {
              const expired = new Date(inv.expiresAt).getTime() < Date.now();
              return (
                <GroupRow key={inv.id}>
                  <Avatar name={inv.displayName} size={40} className="bg-fill text-muted" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold">{inv.displayName}</div>
                    <div className="truncate text-[13px] text-muted">
                      {inv.email} ·{" "}
                      {expired ? t("people.expired") : t("people.expires", { date: formatDateTime(new Date(inv.expiresAt), company.timeZone, lang) })}
                    </div>
                  </div>
                  <div className="hidden flex-wrap justify-end gap-1.5 sm:flex">
                    {inv.roles.map((r) => (
                      <Chip key={r}>{t(`role.${r}`)}</Chip>
                    ))}
                  </div>
                  <Button variant="tinted" size="sm" onClick={() => void copy(signInLink(inv.email), t)} aria-label={`${t("invite.copy")}: ${inv.email}`}>
                    <Copy aria-hidden="true" />
                    <span className="hidden md:inline">{t("invite.copy")}</span>
                  </Button>
                  <Button
                    variant="destructive-tinted"
                    size="sm"
                    disabled={revoke.isPending}
                    onClick={() =>
                      revoke.mutate(inv.id, {
                        onSuccess: () => showToast(t("people.revoked", { email: inv.email })),
                        onError: (e) => showToast(errorText(t, errorCode(e)), "error"),
                      })
                    }
                  >
                    {t("people.revoke")}
                  </Button>
                </GroupRow>
              );
            })}
          </Group>
        </section>
      ) : null}

      {inviting ? <InviteDialog companyId={company.id} myRoles={myRoles} onClose={() => setInviting(false)} /> : null}
      {editing ? <RolesDialog companyId={company.id} myRoles={myRoles} member={editing} onClose={() => setEditing(null)} /> : null}
      {removing ? <RemoveDialog companyId={company.id} member={removing} onClose={() => setRemoving(null)} /> : null}
    </div>
  );
}

function LoadError({ onRetry }: { onRetry: () => void }) {
  const { t } = useI18n();
  return (
    <div role="alert" className="flex items-center gap-3 rounded-2xl bg-danger-soft px-4 py-3 text-danger">
      <span className="flex-1">{t("error.unknown")}</span>
      <Button variant="gray" size="sm" onClick={onRetry}>
        {t("common.retry")}
      </Button>
    </div>
  );
}

function RolePicker({ value, onChange, allowed }: { value: Role[]; onChange: (r: Role[]) => void; allowed: Role[] }) {
  const { t } = useI18n();
  return (
    <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
      <legend className="mb-2 px-1 text-[13px] font-semibold text-muted">{t("invite.roles")}</legend>
      <div className="flex flex-wrap gap-2">
        {allowed.map((r) => (
          <CheckChip
            key={r}
            checked={value.includes(r)}
            onChange={(on) => onChange(sortRoles(on ? [...value, r] : value.filter((x) => x !== r)))}
          >
            {t(`role.${r}`)}
          </CheckChip>
        ))}
      </div>
      <ul className="m-0 mt-1 flex list-none flex-col gap-0.5 p-0 px-1 text-[13px] text-muted">
        {value.map((r) => (
          <li key={r}>
            <span className="font-semibold text-text">{t(`role.${r}`)}</span>: {t(`role.${r}.hint`)}
          </li>
        ))}
      </ul>
    </fieldset>
  );
}

function InviteDialog({ companyId, myRoles, onClose }: { companyId: string; myRoles: Role[]; onClose: () => void }) {
  const { t } = useI18n();
  const invite = useInviteMember(companyId);
  const allowed = useMemo(() => assignableRoles(myRoles), [myRoles]);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [roles, setRoles] = useState<Role[]>(["cleaner"]);
  const [errors, setErrors] = useState<{ name?: string; email?: string; form?: string }>({});
  const [done, setDone] = useState<{ name: string; email: string } | null>(null);

  function submit(e: FormEvent) {
    e.preventDefault();
    const address = normalizeEmail(email);
    const next = {
      ...(name.trim() ? {} : { name: t("invite.nameRequired") }),
      ...(looksLikeEmail(address) ? {} : { email: t("invite.invalidEmail") }),
      ...(roles.length ? {} : { form: t("error.invalid_roles") }),
    };
    setErrors(next);
    if (Object.keys(next).length) return;
    invite.mutate(
      { email: address, displayName: name.trim(), roles },
      {
        onSuccess: () => setDone({ name: name.trim(), email: address }),
        onError: (err) => setErrors({ form: errorText(t, errorCode(err)) }),
      },
    );
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent closeLabel={t("common.close")} className="rounded-3xl border-0 p-6 shadow-float sm:max-w-[460px]">
        {done ? (
          <>
            <DialogHeader>
              <DialogTitle className="text-[22px] font-bold tracking-[-0.02em]">{t("invite.doneTitle")}</DialogTitle>
              <DialogDescription className="text-[15px]">{t("invite.doneBody", done)}</DialogDescription>
            </DialogHeader>
            <div className="rounded-xl bg-fill px-3.5 py-3 text-sm break-all select-all">{signInLink(done.email)}</div>
            <DialogFooter className="gap-2">
              <Button variant="gray" onClick={onClose}>
                {t("common.done")}
              </Button>
              <Button onClick={() => void copy(signInLink(done.email), t)}>
                <Copy aria-hidden="true" />
                {t("invite.copy")}
              </Button>
            </DialogFooter>
          </>
        ) : (
          <form onSubmit={submit} noValidate className="flex flex-col gap-5">
            <DialogHeader>
              <DialogTitle className="text-[22px] font-bold tracking-[-0.02em]">{t("invite.title")}</DialogTitle>
              <DialogDescription className="text-[15px]">{t("invite.lead")}</DialogDescription>
            </DialogHeader>
            <Field label={t("invite.name")} error={errors.name ?? null}>
              {(p) => <Input {...p} autoFocus autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} placeholder="Aino Lehtinen" />}
            </Field>
            <Field label={t("invite.email")} error={errors.email ?? null}>
              {(p) => (
                <Input
                  {...p}
                  type="email"
                  inputMode="email"
                  autoComplete="off"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="aino@esimerkki.fi"
                />
              )}
            </Field>
            <RolePicker value={roles} onChange={setRoles} allowed={allowed} />
            {errors.form ? (
              <p role="alert" className="m-0 rounded-xl bg-danger-soft px-3.5 py-2.5 text-sm text-danger">
                {errors.form}
              </p>
            ) : null}
            <DialogFooter className="gap-2">
              <Button variant="gray" onClick={onClose}>
                {t("common.cancel")}
              </Button>
              <Button type="submit" disabled={invite.isPending}>
                {invite.isPending ? t("common.saving") : t("invite.submit")}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

function RolesDialog({ companyId, myRoles, member, onClose }: { companyId: string; myRoles: Role[]; member: Member; onClose: () => void }) {
  const { t } = useI18n();
  const save = useSetMemberRoles(companyId);
  const [roles, setRoles] = useState<Role[]>(member.roles);
  const [error, setError] = useState<string | null>(null);
  const allowed = useMemo(() => {
    const a = assignableRoles(myRoles);
    // An admin can't change an owner's owner role, but still sees it.
    return member.roles.includes("owner") && !a.includes("owner") ? sortRoles([...a, "owner"]) : a;
  }, [myRoles, member.roles]);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!roles.length) {
      setError(t("error.invalid_roles"));
      return;
    }
    save.mutate(
      { userId: member.userId, roles },
      {
        onSuccess: () => {
          showToast(t("roles.saved", { name: member.displayName }));
          onClose();
        },
        onError: (err) => setError(errorText(t, errorCode(err))),
      },
    );
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent closeLabel={t("common.close")} className="rounded-3xl border-0 p-6 shadow-float sm:max-w-[460px]">
        <form onSubmit={submit} className="flex flex-col gap-5">
          <DialogHeader>
            <DialogTitle className="text-[22px] font-bold tracking-[-0.02em]">{t("roles.title", { name: member.displayName })}</DialogTitle>
            <DialogDescription className="text-[15px]">{member.email}</DialogDescription>
          </DialogHeader>
          <RolePicker value={roles} onChange={setRoles} allowed={allowed} />
          {error ? (
            <p role="alert" className="m-0 rounded-xl bg-danger-soft px-3.5 py-2.5 text-sm text-danger">
              {error}
            </p>
          ) : null}
          <DialogFooter className="gap-2">
            <Button variant="gray" onClick={onClose}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? t("common.saving") : t("common.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function RemoveDialog({ companyId, member, onClose }: { companyId: string; member: Member; onClose: () => void }) {
  const { t } = useI18n();
  const remove = useRemoveMember(companyId);
  const [error, setError] = useState<string | null>(null);
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent closeLabel={t("common.close")} className="rounded-3xl border-0 p-6 shadow-float sm:max-w-[420px]">
        <DialogHeader>
          <DialogTitle className="text-[22px] font-bold tracking-[-0.02em]">{t("people.removeTitle", { name: member.displayName })}</DialogTitle>
          <DialogDescription className="text-[15px]">{t("people.removeBody", { name: member.displayName })}</DialogDescription>
        </DialogHeader>
        {error ? (
          <p role="alert" className="m-0 rounded-xl bg-danger-soft px-3.5 py-2.5 text-sm text-danger">
            {error}
          </p>
        ) : null}
        <DialogFooter className="gap-2">
          <Button variant="gray" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button
            variant="destructive"
            disabled={remove.isPending}
            onClick={() =>
              remove.mutate(member.userId, {
                onSuccess: () => {
                  showToast(t("people.removed", { name: member.displayName }));
                  onClose();
                },
                onError: (err) => setError(errorText(t, errorCode(err))),
              })
            }
          >
            {t("people.remove")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
