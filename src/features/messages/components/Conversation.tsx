import { ClipboardCheckIcon, SendIcon } from 'lucide-react';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { ErrorState } from '@/components/states/ErrorState';
import { LoadingState } from '@/components/states/LoadingState';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Textarea } from '@/components/ui/textarea';
import { userFacingMessage } from '@/lib/errors';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useMarkRead, useRequestCheckIn, useSendMessage, useThread } from '../api/queries';
import { hasWaitingCheckIn, MESSAGE_MAX_LENGTH, type Message } from '../model/messages';

interface ConversationProps {
  patientId: string;
  /** First name or full name, for labels like "Message to Maria". */
  patientName: string;
  now: Date;
}

/** The conversation with one patient, a box to reply, and a way to ask for a check-in now. */
export function Conversation({ patientId, patientName, now }: ConversationProps) {
  const { data: thread, error, isPending, refetch } = useThread(patientId);
  const markRead = useMarkRead(patientId);
  const markedRead = useRef(false);

  // Opening the conversation counts as reading it. Once per visit.
  useEffect(() => {
    if (!thread || markedRead.current) return;
    markedRead.current = true;
    markRead.mutate();
  }, [thread, markRead]);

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

  return (
    <div className="space-y-6">
      {thread.messages.length === 0 ? (
        <p className="text-muted-foreground">No messages with {patientName} yet.</p>
      ) : (
        <ol aria-label={`Messages with ${patientName}`} className="space-y-3">
          {thread.messages.map((message) => (
            <MessageItem key={message.id} message={message} now={now} />
          ))}
        </ol>
      )}

      {thread.canMessage ? (
        <Reply
          patientId={patientId}
          patientName={patientName}
          checkInWaiting={hasWaitingCheckIn(thread)}
        />
      ) : (
        <p className="rounded-lg border bg-muted/50 px-4 py-3 text-sm text-muted-foreground">
          {patientName} can&apos;t get messages: the MedNova app only receives them while monitoring
          is running.
        </p>
      )}
    </div>
  );
}

function MessageItem({ message, now }: { message: Message; now: Date }) {
  const when = formatDateTime(message.sentAt, now);

  if (message.kind === 'check_in_request') {
    return (
      <li className="flex justify-center">
        <p className="flex items-center gap-2 rounded-full border px-3 py-1 text-sm text-muted-foreground">
          <ClipboardCheckIcon aria-hidden="true" className="size-4" />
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
      <div
        className={cn(
          'max-w-[85%] space-y-1 rounded-2xl px-4 py-2.5 sm:max-w-[70%]',
          fromPatient
            ? 'rounded-bl-sm bg-muted'
            : 'rounded-br-sm bg-primary text-primary-foreground',
        )}
      >
        <p className="text-xs opacity-80">
          {message.senderName} · {when}
        </p>
        <p className="whitespace-pre-wrap">{message.body}</p>
      </div>
    </li>
  );
}

interface ReplyProps {
  patientId: string;
  patientName: string;
  checkInWaiting: boolean;
}

function Reply({ patientId, patientName, checkInWaiting }: ReplyProps) {
  const id = useId();
  const [text, setText] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const send = useSendMessage(patientId);
  const checkIn = useRequestCheckIn(patientId);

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
  const failure = send.error ?? checkIn.error;

  return (
    <form noValidate onSubmit={submit} className="space-y-3">
      <Field data-invalid={Boolean(problem) || tooLong}>
        <FieldLabel htmlFor={`${id}-text`}>Message to {patientName}</FieldLabel>
        <Textarea
          id={`${id}-text`}
          value={text}
          rows={3}
          aria-invalid={Boolean(problem) || tooLong}
          aria-describedby={`${id}-count`}
          onChange={(event) => setText(event.target.value)}
        />
        <FieldDescription id={`${id}-count`} className={cn(tooLong && 'text-destructive')}>
          {text.length} of {MESSAGE_MAX_LENGTH} characters. They see it in the MedNova app.
        </FieldDescription>
        <FieldError>{problem}</FieldError>
      </Field>

      {failure && (
        <ErrorState title="That didn't go through" message={userFacingMessage(failure)} />
      )}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={send.isPending || tooLong}>
          <SendIcon aria-hidden="true" data-icon="inline-start" />
          {send.isPending ? 'Sending…' : 'Send'}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={checkIn.isPending || checkInWaiting}
          onClick={() => checkIn.mutate()}
        >
          <ClipboardCheckIcon aria-hidden="true" data-icon="inline-start" />
          Ask for a check-in now
        </Button>
      </div>
      {checkInWaiting && (
        <p className="text-sm text-muted-foreground">
          A check-in is waiting for {patientName}&apos;s answer.
        </p>
      )}
    </form>
  );
}
