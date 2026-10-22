import { UserPlusIcon } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ErrorState } from '@/components/states/ErrorState';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import type { StaffRole } from '@/features/auth';
import { userFacingMessage } from '@/lib/errors';
import { showErrorsAndFocus } from '@/lib/forms';
import { useInviteStaff } from '../api/queries';
import { checkInvite, ROLE_CHOICES, type InviteDraft, type InviteErrors } from '../model/admin';

const EMPTY: InviteDraft = { email: '', displayName: '', role: '' };

/** Invite someone to the portal with a role. They get an email to choose a password. */
export function InviteStaffDialog({ onInvited }: { onInvited: (email: string) => void }) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <UserPlusIcon aria-hidden="true" data-icon="inline-start" />
          Invite staff
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Invite staff</DialogTitle>
          <DialogDescription>
            They get an email with a link to choose a password, then sign in with their role.
          </DialogDescription>
        </DialogHeader>
        {/* Mounted only while open, so each invite starts empty. */}
        {open && (
          <InviteForm
            onInvited={(email) => {
              setOpen(false);
              onInvited(email);
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function InviteForm({ onInvited }: { onInvited: (email: string) => void }) {
  const [draft, setDraft] = useState<InviteDraft>(EMPTY);
  const [errors, setErrors] = useState<InviteErrors>({});
  const invite = useInviteStaff();

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const check = checkInvite(draft);
    if (!check.ok) {
      showErrorsAndFocus(event.currentTarget, () => setErrors(check.errors));
      return;
    }
    setErrors({});
    invite.mutate(check.invite, { onSuccess: (account) => onInvited(account.email) });
  };

  return (
    <form noValidate onSubmit={submit}>
      <FieldGroup className="gap-4">
        <Field data-invalid={Boolean(errors.displayName)}>
          <FieldLabel htmlFor="invite-name">Name</FieldLabel>
          <Input
            id="invite-name"
            autoComplete="off"
            value={draft.displayName}
            aria-invalid={Boolean(errors.displayName)}
            onChange={(event) => setDraft((d) => ({ ...d, displayName: event.target.value }))}
          />
          <FieldError>{errors.displayName}</FieldError>
        </Field>
        <Field data-invalid={Boolean(errors.email)}>
          <FieldLabel htmlFor="invite-email">Hospital email</FieldLabel>
          <Input
            id="invite-email"
            type="email"
            autoComplete="off"
            value={draft.email}
            aria-invalid={Boolean(errors.email)}
            onChange={(event) => setDraft((d) => ({ ...d, email: event.target.value }))}
          />
          <FieldError>{errors.email}</FieldError>
        </Field>
        <Field data-invalid={Boolean(errors.role)}>
          <FieldLabel htmlFor="invite-role">Role</FieldLabel>
          <NativeSelect
            id="invite-role"
            className="w-full"
            value={draft.role}
            aria-invalid={Boolean(errors.role)}
            onChange={(event) =>
              setDraft((d) => ({ ...d, role: event.target.value as StaffRole | '' }))
            }
          >
            <NativeSelectOption value="">Choose…</NativeSelectOption>
            {ROLE_CHOICES.filter((r) => r.value !== 'none').map((choice) => (
              <NativeSelectOption key={choice.value} value={choice.value}>
                {choice.label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <FieldError>{errors.role}</FieldError>
        </Field>
        {invite.isError && (
          <ErrorState title="Couldn't send the invite" message={userFacingMessage(invite.error)} />
        )}
        <DialogFooter>
          <Button type="submit" disabled={invite.isPending}>
            {invite.isPending ? 'Sending…' : 'Send invite'}
          </Button>
        </DialogFooter>
      </FieldGroup>
    </form>
  );
}
