import { BellIcon, TriangleAlertIcon, XIcon } from 'lucide-react';
import { useEffect } from 'react';
import { Link } from 'react-router';
import { RingSpinner } from '@/components/states/rings';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { useMediaQuery } from '@/hooks/use-media-query';
import { useNow } from '@/hooks/use-now';
import { userFacingMessage } from '@/lib/errors';
import { formatTimeAgo } from '@/lib/format';
import { usePreference } from '@/lib/preferences';
import { cn } from '@/lib/utils';
import { useRecentCheckIns } from '../api/queries';
import {
  checkInHref,
  checkInsSeen,
  describeCheckIn,
  notificationsPanel,
  reportedFall,
  unseen,
} from '../model/checkIn';

// Wide enough for the pane beside the page; narrower, it slides over it.
const BESIDE_THE_PAGE = '(min-width: 1280px)';

/**
 * The notifications, on the right: the check-ins patients have answered, newest first. Each
 * opens that check-in on the patient's page. Opening the pane marks them seen.
 */
export function NotificationsPane() {
  const open = usePreference(notificationsPanel) === 'open';
  const beside = useMediaQuery(BESIDE_THE_PAGE);
  const close = () => notificationsPanel.set('closed');

  if (!open) return null;
  if (beside) {
    return (
      <aside
        aria-label="Notifications"
        className="sticky top-14 flex h-[calc(100svh-3.5rem)] w-[22rem] shrink-0 flex-col border-l bg-card"
      >
        <NotificationsBody onClose={close} />
      </aside>
    );
  }
  return (
    <Sheet open onOpenChange={(next) => !next && close()}>
      <SheetContent
        side="right"
        showCloseButton={false}
        aria-describedby={undefined}
        className="gap-0 p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-md"
      >
        <NotificationsBody onClose={close} inSheet />
      </SheetContent>
    </Sheet>
  );
}

function NotificationsBody({
  onClose,
  inSheet = false,
}: {
  onClose: () => void;
  inSheet?: boolean;
}) {
  const now = useNow();
  const seen = usePreference(checkInsSeen);
  const { data, error, isPending, refetch } = useRecentCheckIns();
  const Title = inSheet ? SheetTitle : 'h2';
  const Description = inSheet ? SheetDescription : 'p';
  const fresh = new Set(data ? unseen(data, seen).map((c) => c.id) : []);

  // Seen once shown: the newest one's time is remembered, so only later ones count as new.
  const newest = data?.[0]?.answeredAt.toISOString();
  useEffect(() => {
    if (newest && newest > seen) {
      const timer = setTimeout(() => checkInsSeen.set(newest), 1500);
      return () => clearTimeout(timer);
    }
  }, [newest, seen]);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-start gap-3 border-b px-4 py-3">
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary-wash text-primary">
          <BellIcon aria-hidden="true" className="size-4" />
        </span>
        <div className="min-w-0 flex-1 leading-tight">
          <Title className="text-sm font-semibold">Notifications</Title>
          <Description className="text-xs text-muted-foreground">
            Check-ins your patients answered
          </Description>
        </div>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Close the notifications"
          onClick={onClose}
        >
          <XIcon aria-hidden="true" />
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {isPending ? (
          <div
            role="status"
            aria-label="Loading notifications"
            className="grid place-items-center p-8"
          >
            <RingSpinner />
          </div>
        ) : error ? (
          <div className="space-y-2 p-4 text-sm">
            <p role="alert" className="text-destructive">
              {userFacingMessage(error)}
            </p>
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              Try again
            </Button>
          </div>
        ) : data.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted-foreground">
            No check-ins yet. They show here as patients answer them.
          </p>
        ) : (
          <ul aria-label="Check-ins" className="divide-y">
            {data.map((checkIn) => {
              const isNew = fresh.has(checkIn.id);
              const fall = reportedFall(checkIn);
              return (
                <li key={checkIn.id}>
                  <Link
                    to={checkInHref(checkIn)}
                    onClick={() => inSheet && onClose()}
                    className="flex gap-3 px-4 py-3 hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none"
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        'mt-1.5 size-2 shrink-0 rounded-full',
                        isNew ? 'bg-primary' : 'bg-transparent',
                      )}
                    />
                    <span className="min-w-0 flex-1 space-y-0.5">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-sm font-semibold">
                          {checkIn.patientName}
                        </span>
                        <time
                          dateTime={checkIn.answeredAt.toISOString()}
                          className="shrink-0 text-xs text-muted-foreground"
                        >
                          {formatTimeAgo(checkIn.answeredAt, now)}
                        </time>
                      </span>
                      <span className="flex items-start gap-1.5 text-sm text-muted-foreground">
                        {fall && (
                          <TriangleAlertIcon
                            aria-label="Reported a fall"
                            className="mt-0.5 size-3.5 shrink-0 text-destructive"
                          />
                        )}
                        <span>{describeCheckIn(checkIn)}</span>
                      </span>
                      {isNew && <span className="sr-only">New.</span>}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
