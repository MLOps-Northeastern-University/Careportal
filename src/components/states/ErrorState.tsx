import { CircleAlertIcon, HourglassIcon } from 'lucide-react';
import { isNotAvailable } from '@/api/errors';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { userFacingMessage } from '@/lib/errors';

interface ErrorStateProps {
  title?: string;
  /** What went wrong. Pass `error` instead to word it from the error itself. */
  message?: string;
  /** The failure itself: its message is shown, and a feature not built yet is told apart. */
  error?: unknown;
  onRetry?: () => void;
}

export function ErrorState({
  title = 'Something went wrong',
  message,
  error,
  onRetry,
}: ErrorStateProps) {
  // The Backend hasn't built this yet: nothing is wrong and retrying can't help.
  if (isNotAvailable(error)) return <NotAvailableState />;

  const text =
    message ??
    (error === undefined
      ? 'Please try again. If it keeps happening, contact support.'
      : userFacingMessage(error));
  return (
    <Alert variant="destructive">
      <CircleAlertIcon aria-hidden="true" />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>
        <p>{text}</p>
        {onRetry && (
          <Button size="sm" variant="outline" className="mt-2" onClick={onRetry}>
            Try again
          </Button>
        )}
      </AlertDescription>
    </Alert>
  );
}

/** For a part of the portal whose Backend endpoint isn't built yet. */
export function NotAvailableState() {
  return (
    <Alert>
      <HourglassIcon aria-hidden="true" />
      <AlertTitle>Not available yet</AlertTitle>
      <AlertDescription>
        <p>This part of MedNova is still being built. Everything else works as usual.</p>
      </AlertDescription>
    </Alert>
  );
}
