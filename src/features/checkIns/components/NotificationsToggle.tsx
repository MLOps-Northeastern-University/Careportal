import { BellIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { usePreference } from '@/lib/preferences';
import { cn } from '@/lib/utils';
import { useRecentCheckIns } from '../api/queries';
import { checkInsSeen, notificationsPanel, unseen } from '../model/checkIn';

/** Opens and closes the notifications, from the top bar, with how many check-ins are new. */
export function NotificationsToggle() {
  const open = usePreference(notificationsPanel) === 'open';
  const seen = usePreference(checkInsSeen);
  const { data } = useRecentCheckIns();
  const fresh = data ? unseen(data, seen).length : 0;
  return (
    <Button
      variant="outline"
      size="sm"
      aria-pressed={open}
      aria-label={fresh ? `Notifications, ${fresh} new` : 'Notifications'}
      className={cn(open && 'border-primary/50 bg-primary-wash hover:bg-primary-wash')}
      onClick={() => notificationsPanel.set(open ? 'closed' : 'open')}
    >
      <BellIcon aria-hidden="true" data-icon="inline-start" className="text-primary" />
      Notifications
      {fresh > 0 && (
        <span
          aria-hidden="true"
          className="ml-0.5 grid min-w-5 place-items-center rounded-full bg-primary px-1.5 text-xs font-semibold text-primary-foreground"
        >
          {fresh > 9 ? '9+' : fresh}
        </span>
      )}
    </Button>
  );
}
