import { WifiOffIcon } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { useOnlineStatus } from '@/hooks/use-online-status';

export function OfflineBanner() {
  const online = useOnlineStatus();
  if (online) return null;

  return (
    // "status" rather than the Alert's default "alert": announced politely, without interrupting.
    <Alert role="status">
      <WifiOffIcon aria-hidden="true" />
      <AlertTitle>You&apos;re offline</AlertTitle>
      <AlertDescription>
        Changes can&apos;t be saved, and what you see may be out of date until the connection is
        back.
      </AlertDescription>
    </Alert>
  );
}
