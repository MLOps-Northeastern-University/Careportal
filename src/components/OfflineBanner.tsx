import { Alert } from '@mantine/core';
import { useNetwork } from '@mantine/hooks';

export function OfflineBanner() {
  const { online } = useNetwork();
  if (online) return null;

  return (
    <Alert color="yellow" variant="light" title="You're offline" role="status">
      Changes can't be saved, and what you see may be out of date until the connection is back.
    </Alert>
  );
}
