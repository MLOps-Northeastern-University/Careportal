import { useEffect, useRef, useState } from 'react';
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
import { useAuth } from '../useAuth';
import { IDLE_SIGN_OUT_MS, IDLE_WARNING_MS, type StaffRole } from '../model/session';

const ACTIVITY_EVENTS = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const;
const CHECK_EVERY_MS = 1000;

/** "1:45" */
function formatCountdown(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/**
 * Signs out after a while without activity, so an unattended screen doesn't
 * leave patient data open. Warns first, with a way to stay.
 */
export function IdleSignOut({ role }: { role: StaffRole }) {
  const { signOut } = useAuth();
  const timeout = IDLE_SIGN_OUT_MS[role];
  // Set when the timer starts; reading the clock during render would be impure.
  const lastActivity = useRef<number | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);
  const warning = remaining !== null;

  useEffect(() => {
    lastActivity.current ??= Date.now();
    // Activity counts only before the warning: then staying needs a deliberate click.
    const onActivity = () => {
      if (!warning) lastActivity.current = Date.now();
    };
    for (const event of ACTIVITY_EVENTS) {
      window.addEventListener(event, onActivity, { passive: true, capture: true });
    }
    const timer = setInterval(() => {
      const left = timeout - (Date.now() - (lastActivity.current ?? Date.now()));
      if (left <= 0) void signOut('idle');
      else setRemaining(left <= IDLE_WARNING_MS ? left : null);
    }, CHECK_EVERY_MS);
    return () => {
      for (const event of ACTIVITY_EVENTS) {
        window.removeEventListener(event, onActivity, { capture: true });
      }
      clearInterval(timer);
    };
  }, [signOut, timeout, warning]);

  const stay = () => {
    lastActivity.current = Date.now();
    setRemaining(null);
  };

  return (
    // Closing it any other way (Escape) is a deliberate act too, so it counts as staying.
    <AlertDialog open={warning} onOpenChange={(open) => !open && stay()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Still there?</AlertDialogTitle>
          <AlertDialogDescription>
            To keep patient data private, you'll be signed out in{' '}
            <span className="font-medium tabular-nums">{formatCountdown(remaining ?? 0)}</span>.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={() => void signOut('signed_out')}>
            Sign out now
          </AlertDialogCancel>
          <AlertDialogAction onClick={stay}>Stay signed in</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
