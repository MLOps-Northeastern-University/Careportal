import { ClipboardCheckIcon, SendIcon } from 'lucide-react';
import { Fragment, useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { EmptyState } from '@/components/states/EmptyState';
import { ErrorState } from '@/components/states/ErrorState';
import { LoadingState } from '@/components/states/LoadingState';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { userFacingMessage } from '@/lib/errors';
import { formatClock, formatDate, formatDateTime, initialsOf } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useMarkRead, useRequestCheckIn, useSendMessage, useThread } from '../api/queries';
import { hasWaitingCheckIn, MESSAGE_MAX_LENGTH, type Message } from '../model/messages';

interface ConversationProps {
  patientId: string;
  /** First name or full name, for labels like "Message to Maria". */
  patientName: string;
  now: Date;
}

/**
 * The conversation with one patient, as one panel: who it's with and the way to
 * ask for a check-in at the top, the thread filling the middle (newest at the
 * bottom, a line between days), and the reply box docked at the foot.
 */
export function Conversation({ patientId, patientName, now }: ConversationProps) {
  const { data: thread, error, isPending, refetch } = useThread(patientId);
  const markRead = useMarkRead(patientId);
  // One check-in request, shared by the button up top and the error by the reply box.
  const checkIn = useRequestCheckIn(patientId);
  const markedRead = useRef(false);
  const scroller = useRef<HTMLDivElement>(null);
  const count = thread?.messages.length;

  // Opening the conversation counts as reading it. Once per visit.
  useEffect(() => {
    if (!thread || markedRead.current) return;
    markedRead.current = true;
    markRead.mutate();
  }, [thread, markRead]);

  // Open at the newest message, and follow new ones as they arrive.
  useEffect(() => {
    const el = scroller.current;
    if (el && count !== undefined) el.scrollTop = el.scrollHeight;
  }, [count]);

  if (isPending) return <LoadingState label="Loading messages…" />;
  if (!thread) {
    return (
      <ErrorState
        title="Couldn't load messages"
        message={userFacingMessage(error)}
        onRetry={() => void refetch()}
      />
    );
  }

  const checkInWaiting = hasWaitingCheckIn(thread);

  return (
    <section
      aria-label={`Conversation with ${patientName}`}
      className="flex h-[calc(100svh-13rem)] min-h-[28rem] flex-col overflow-hidden rounded-xl border bg-card"
    >
      <header className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <span
            aria-hidden="true"
            className="grid size-9 shrink-0 place-items-center rounded-full bg-muted text-xs font-semibold text-ink-2"
          >
            {initialsOf(patientName)}
          </span>
          <div className="min-w-0 leading-tight">
            <p className="truncate font-medium">{patientName}</p>
            <p className="truncate text-xs text-muted-foreground">
              {thread.canMessage
                ? 'Replies go to their MedNova app.'
                : "Their app isn't receiving messages."}
            </p>
          </div>
        </div>
        {thread.canMessage && <CheckInButton checkIn={checkIn} waiting={checkInWaiting} />}
      </header>

      {/* Focusable, so the thread can be scrolled from the keyboard (WCAG 2.1.1). */}
      <div
        ref={scroller}
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        tabIndex={0}
        role="region"
        aria-label="Message history"
        className="min-h-0 flex-1 overflow-y-auto px-4 py-5 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none focus-visible:ring-inset sm:px-6"
      >
        {thread.messages.length === 0 ? (
          <EmptyState
            nothingYet
            title={`No messages with ${patientName} yet`}
            description="Messages they send from the MedNova app show here."
          />
        ) : (
          <ol aria-label={`Messages with ${patientName}`} className="space-y-4">
            {thread.messages.map((message, i) => {
              const previous = thread.messages[i - 1];
              const newDay =
                !previous || previous.sentAt.toDateString() !== message.sentAt.toDateString();
              return (
                <Fragment key={message.id}>
                  {newDay && <DayLine date={message.sentAt} now={now} />}
                  <MessageItem message={message} now={now} />
                </Fragment>
              );
            })}
          </ol>
        )}
      </div>

      {thread.canMessage ? (
        <Reply
          patientId={patientId}
          patientName={patientName}
          checkInWaiting={checkInWaiting}
          checkInError={checkIn.error}
        />
      ) : (
        <p className="border-t bg-muted/50 px-4 py-3 text-sm text-muted-foreground">
          {patientName} can&apos;t get messages: the MedNova app only receives them while monitoring
          is running.
        </p>
      )}
    </section>
  );
}

/** "17 Oct" between days. Each message also carries its full date for screen readers. */
function DayLine({ date, now }: { date: Date; now: Date }) {
  return (
    <li aria-hidden="true" className="flex items-center gap-3 py-1 text-xs text-muted-foreground">
      <span className="h-px flex-1 bg-border" />
      {formatDate(date, now)}
      <span className="h-px flex-1 bg-border" />
    </li>
  );
}

function MessageItem({ message, now }: { message: Message; now: Date }) {
  const when = formatDateTime(message.sentAt, now);

  if (message.kind === 'check_in_request') {
    return (
      <li className="flex justify-center">
        <p className="flex items-center gap-2 rounded-full border bg-background px-3 py-1 text-xs text-muted-foreground">
          <ClipboardCheckIcon aria-hidden="true" className="size-3.5" />
          {message.senderName} asked for a check-in, {when}.{' '}
          {message.answeredAt
            ? `Answered ${formatDateTime(message.answeredAt, now)}.`
            : 'Waiting for an answer.'}
        </p>
      </li>
    );
  }

  const fromPatient = message.sender === 'patient';
  return (
    <li className={cn('flex', fromPatient ? 'justify-start' : 'justify-end')}>
      <div className={cn('max-w-[85%] space-y-1 sm:max-w-[34rem]', !fromPatient && 'text-right')}>
        <p className="px-1 text-xs text-muted-foreground">
          {message.senderName} · <span aria-hidden="true">{formatClock(message.sentAt)}</span>
          <span className="sr-only">{when}</span>
        </p>
        <p
          className={cn(
            'rounded-2xl px-4 py-2.5 text-left whitespace-pre-wrap',
            fromPatient
              ? 'rounded-tl-sm bg-muted'
              : 'rounded-tr-sm bg-primary text-primary-foreground',
          )}
        >
          {message.body}
        </p>
      </div>
    </li>
  );
}

function CheckInButton({
  checkIn,
  waiting,
}: {
  checkIn: ReturnType<typeof useRequestCheckIn>;
  waiting: boolean;
}) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={checkIn.isPending || waiting}
      onClick={() => checkIn.mutate()}
    >
      <ClipboardCheckIcon aria-hidden="true" data-icon="inline-start" />
      Ask for a check-in now
    </Button>
  );
}

interface ReplyProps {
  patientId: string;
  patientName: string;
  checkInWaiting: boolean;
  checkInError: Error | null;
}

function Reply({ patientId, patientName, checkInWaiting, checkInError }: ReplyProps) {
  const id = useId();
  const [text, setText] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const send = useSendMessage(patientId);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!text.trim()) {
      setProblem('Write a message first.');
      return;
    }
    setProblem(null);
    send.mutate(text, { onSuccess: () => setText('') });
  };

  const tooLong = text.length > MESSAGE_MAX_LENGTH;
  const failure = send.error ?? checkInError;

  return (
    <form noValidate onSubmit={submit} className="space-y-2 border-t bg-background/40 p-3">
      {checkInWaiting && (
        <p className="px-1 text-xs text-muted-foreground">
          A check-in is waiting for {patientName}&apos;s answer.
        </p>
      )}
      {failure && (
        <ErrorState title="That didn't go through" message={userFacingMessage(failure)} />
      )}
      <label htmlFor={`${id}-text`} className="sr-only">
        Message to {patientName}
      </label>
      <div className="flex items-end gap-2">
        <Textarea
          id={`${id}-text`}
          value={text}
          rows={2}
          placeholder={`Message ${patientName.split(' ')[0] ?? patientName}…`}
          aria-invalid={Boolean(problem) || tooLong}
          aria-describedby={`${id}-count${problem ? ` ${id}-problem` : ''}`}
          className="min-h-0 resize-none bg-card"
          onChange={(event) => setText(event.target.value)}
        />
        <Button type="submit" disabled={send.isPending || tooLong}>
          <SendIcon aria-hidden="true" data-icon="inline-start" />
          {send.isPending ? 'Sending…' : 'Send'}
        </Button>
      </div>
      <div className="flex flex-wrap justify-between gap-x-3 px-1 text-xs">
        {problem ? (
          <p id={`${id}-problem`} className="text-destructive">
            {problem}
          </p>
        ) : (
          <span />
        )}
        <p
          id={`${id}-count`}
          className={cn('text-muted-foreground', tooLong && 'text-destructive')}
        >
          {text.length} of {MESSAGE_MAX_LENGTH} characters. They see it in the MedNova app.
        </p>
      </div>
    </form>
  );
}
