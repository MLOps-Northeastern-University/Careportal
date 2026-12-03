import { ChevronRightIcon, TriangleAlertIcon } from 'lucide-react';
import { useEffect, useId, useRef } from 'react';
import { useSearchParams } from 'react-router';
import { ErrorState } from '@/components/states/ErrorState';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { formatDateTime, formatPercent } from '@/lib/format';
import { cn } from '@/lib/utils';
import { usePatientCheckIns } from '../api/queries';
import {
  CHECK_IN_PARAM,
  describeCheckIn,
  describeTrigger,
  reportedFall,
  type AnsweredCheckIn,
} from '../model/checkIn';

/** How many are listed before "Show all". */
const SHOWN_FIRST = 8;

const TREMOR_WORDS = ['none', 'slight', 'severe'];

/**
 * The patient's check-ins, newest first. Opening one shows every question and answer beside
 * what the watch estimated for that hour, and moves the timeline above to it (the check-in is
 * in the address, ?checkIn=, so a notification can open it).
 */
export function CheckInsPanel({ patientId, now }: { patientId: string; now: Date }) {
  const headingId = useId();
  const [params, setParams] = useSearchParams();
  const openId = params.get(CHECK_IN_PARAM);
  const showAll = params.get('checkIns') === 'all';
  const { data, error, isPending, refetch } = usePatientCheckIns(patientId);

  const select = (id: string | null) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (id) next.set(CHECK_IN_PARAM, id);
        else next.delete(CHECK_IN_PARAM);
        return next;
      },
      { replace: true, preventScrollReset: true },
    );

  const openIndex = data?.findIndex((c) => c.id === openId) ?? -1;
  const shown = data
    ? showAll || openIndex >= SHOWN_FIRST
      ? data
      : data.slice(0, SHOWN_FIRST)
    : [];

  return (
    <section id="check-ins" aria-labelledby={headingId} className="scroll-mt-6 space-y-3">
      <div>
        <h2 id={headingId} className="text-lg font-semibold tracking-tight">
          Check-ins
        </h2>
        <p className="text-sm text-muted-foreground">
          What they answered, beside what the watch estimated for the same hour. Open one to see it
          on the timeline.
        </p>
      </div>
      {isPending ? (
        <div role="status" aria-label="Loading check-ins" className="space-y-2">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ) : error ? (
        <ErrorState title="Couldn't load check-ins" error={error} onRetry={() => void refetch()} />
      ) : data.length === 0 ? (
        <p className="rounded-lg border p-4 text-sm text-muted-foreground">
          No check-ins answered yet.
        </p>
      ) : (
        <>
          <ul className="divide-y rounded-lg border">
            {shown.map((checkIn) => (
              <CheckInRow
                key={checkIn.id}
                checkIn={checkIn}
                now={now}
                open={checkIn.id === openId}
                onToggle={() => select(checkIn.id === openId ? null : checkIn.id)}
              />
            ))}
          </ul>
          {shown.length < data.length && (
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                setParams(
                  (current) => {
                    const next = new URLSearchParams(current);
                    next.set('checkIns', 'all');
                    return next;
                  },
                  { replace: true, preventScrollReset: true },
                )
              }
            >
              Show all {data.length}
            </Button>
          )}
        </>
      )}
    </section>
  );
}

function CheckInRow({
  checkIn,
  now,
  open,
  onToggle,
}: {
  checkIn: AnsweredCheckIn;
  now: Date;
  open: boolean;
  onToggle: () => void;
}) {
  const detailId = useId();
  const row = useRef<HTMLLIElement>(null);
  // Opened from elsewhere (a notification): brought into view.
  useEffect(() => {
    if (open) row.current?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  }, [open]);
  const fall = reportedFall(checkIn);
  const hour = checkIn.periodStart
    ? `${formatDateTime(checkIn.periodStart, now)} to ${formatDateTime(
        new Date(checkIn.periodStart.getTime() + 60 * 60_000),
        now,
      ).replace(/^.*, /, '')}`
    : null;

  return (
    <li ref={row} className={cn(open && 'bg-primary-wash/60')}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={detailId}
        onClick={onToggle}
        className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none"
      >
        <ChevronRightIcon
          aria-hidden="true"
          className={cn(
            'size-4 shrink-0 text-muted-foreground transition-transform',
            open && 'rotate-90',
          )}
        />
        <time
          dateTime={checkIn.answeredAt.toISOString()}
          className="w-40 shrink-0 text-sm text-muted-foreground"
        >
          {formatDateTime(checkIn.answeredAt, now)}
        </time>
        <span className="flex min-w-0 flex-1 items-center gap-1.5 text-sm">
          {fall && (
            <TriangleAlertIcon
              aria-label="Reported a fall"
              className="size-4 shrink-0 text-destructive"
            />
          )}
          <span className="truncate">{describeCheckIn(checkIn)}</span>
        </span>
      </button>
      {open && (
        <div id={detailId} className="grid gap-4 px-4 pt-1 pb-4 pl-11 md:grid-cols-2">
          <div className="space-y-2">
            <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              They answered{hour ? `, about ${hour}` : ''}
            </p>
            <dl className="space-y-2 text-sm">
              {checkIn.answers.map((a) => (
                <div key={a.id}>
                  <dt className="text-muted-foreground">{a.question}</dt>
                  <dd
                    className={cn(
                      'font-medium',
                      (a.id === 'fall' || a.id === 'freezing') &&
                        a.answer === 'Yes' &&
                        'text-destructive',
                    )}
                  >
                    {a.answer}
                  </dd>
                </div>
              ))}
            </dl>
            <p className="text-xs text-muted-foreground">{describeTrigger(checkIn.trigger)}</p>
          </div>
          <div className="space-y-2">
            <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              The watch, that hour
            </p>
            {checkIn.model ? (
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                {checkIn.model.tremor !== null && (
                  <>
                    <dt className="text-muted-foreground">Tremor</dt>
                    <dd className="font-medium">
                      {checkIn.model.tremor.toFixed(1)} of 2 (
                      {TREMOR_WORDS[Math.round(checkIn.model.tremor)] ?? 'none'})
                    </dd>
                  </>
                )}
                {checkIn.model.off !== null && (
                  <>
                    <dt className="text-muted-foreground">Chance of being OFF</dt>
                    <dd className="font-medium">{formatPercent(checkIn.model.off)}</dd>
                  </>
                )}
                {checkIn.model.dyskinesia !== null && (
                  <>
                    <dt className="text-muted-foreground">Chance of dyskinesia</dt>
                    <dd className="font-medium">{formatPercent(checkIn.model.dyskinesia)}</dd>
                  </>
                )}
              </dl>
            ) : (
              <p className="text-sm text-muted-foreground">
                No watch estimate for that hour (the watch wasn&apos;t worn, or it isn&apos;t scored
                yet).
              </p>
            )}
          </div>
        </div>
      )}
    </li>
  );
}
