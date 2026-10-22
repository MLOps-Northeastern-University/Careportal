import { useState } from 'react';
import { ErrorState } from '@/components/states/ErrorState';
import { LoadingState } from '@/components/states/LoadingState';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useSignedInUser, type StaffRole } from '@/features/auth';
import { userFacingMessage } from '@/lib/errors';
import { formatTimeAgo } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useStaff, useUpdateStaff } from '../api/queries';
import { ROLE_CHOICES, type StaffAccount } from '../model/admin';

/** Every staff account, with its role and whether it's on. Changes apply at once. */
export function StaffTable({ now }: { now: Date }) {
  const me = useSignedInUser();
  const { data: staff, error, isPending, refetch } = useStaff();
  const update = useUpdateStaff();
  const [turningOff, setTurningOff] = useState<StaffAccount | null>(null);
  const [result, setResult] = useState<string | null>(null);

  if (isPending) return <LoadingState label="Loading staff…" />;
  if (!staff) {
    return (
      <ErrorState
        title="Couldn't load staff"
        message={userFacingMessage(error)}
        onRetry={() => void refetch()}
      />
    );
  }

  const change = (
    account: StaffAccount,
    next: { role: StaffRole | null } | { disabled: boolean },
  ) => {
    setResult(null);
    update.mutate(
      { uid: account.uid, change: next },
      {
        onSuccess: (saved) =>
          setResult(
            'role' in next
              ? `${saved.displayName} is now: ${ROLE_CHOICES.find((r) => r.value === (saved.role ?? 'none'))?.label}. It applies at their next sign-in.`
              : `${saved.displayName}'s account is turned ${saved.disabled ? 'off' : 'on'}.`,
          ),
      },
    );
  };

  return (
    <div className="space-y-3">
      <p aria-live="polite" className="text-sm text-muted-foreground">
        {result}
      </p>
      {update.isError && (
        <ErrorState
          title="That change didn't go through"
          message={userFacingMessage(update.error)}
        />
      )}

      <div className="overflow-x-auto rounded-lg border">
        {/* On a phone each row is a small card, so nothing is squeezed; the column
            names are still there for screen readers. */}
        <Table>
          <TableHeader className="max-sm:sr-only">
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Last sign-in</TableHead>
              <TableHead>
                <span className="sr-only">Account</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {staff.map((account) => {
              const isMe = account.uid === me.uid;
              return (
                <TableRow
                  key={account.uid}
                  className={cn(
                    'max-sm:grid max-sm:grid-cols-[minmax(0,1fr)_auto] max-sm:items-center max-sm:gap-x-3 max-sm:gap-y-2 max-sm:p-3 max-sm:*:p-0',
                    account.disabled && 'bg-muted/50',
                  )}
                >
                  <TableCell className="max-sm:col-span-2 max-sm:whitespace-normal">
                    <span className="block font-medium">
                      {account.displayName}
                      {isMe && <span className="font-normal text-muted-foreground"> (you)</span>}
                    </span>
                    <span className="block text-sm text-muted-foreground">{account.email}</span>
                  </TableCell>
                  <TableCell>
                    <NativeSelect
                      size="sm"
                      aria-label={`Role for ${account.displayName}`}
                      value={account.role ?? 'none'}
                      // Admins can't change their own access: another admin has to.
                      disabled={isMe || account.disabled || update.isPending}
                      onChange={(event) => {
                        const value = event.target.value;
                        change(account, { role: value === 'none' ? null : (value as StaffRole) });
                      }}
                    >
                      {ROLE_CHOICES.map((choice) => (
                        <NativeSelectOption key={choice.value} value={choice.value}>
                          {choice.label}
                        </NativeSelectOption>
                      ))}
                    </NativeSelect>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {account.lastSignInAt ? (
                      <>
                        <span className="sm:hidden">Last signed in </span>
                        {formatTimeAgo(account.lastSignInAt, now)}
                      </>
                    ) : (
                      <>
                        Never<span className="sm:hidden"> signed in</span>
                      </>
                    )}
                  </TableCell>
                  <TableCell className="text-right max-sm:col-span-2 max-sm:text-left max-sm:empty:hidden">
                    {account.disabled ? (
                      <div className="flex items-center justify-start gap-2 sm:justify-end">
                        <Badge variant="secondary">Turned off</Badge>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={update.isPending}
                          onClick={() => change(account, { disabled: false })}
                        >
                          Turn on
                        </Button>
                      </div>
                    ) : (
                      !isMe && (
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={update.isPending}
                          onClick={() => setTurningOff(account)}
                        >
                          Turn off<span className="sr-only"> {account.displayName}'s account</span>
                        </Button>
                      )
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      <AlertDialog open={turningOff !== null} onOpenChange={(open) => !open && setTurningOff(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Turn off {turningOff?.displayName}&apos;s account?</AlertDialogTitle>
            <AlertDialogDescription>
              They can&apos;t sign in, and any open session stops working. Their records stay. You
              can turn it back on later.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it on</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => turningOff && change(turningOff, { disabled: true })}
            >
              Turn off
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
