import {
  ActivityIcon,
  ClipboardListIcon,
  MessageSquareIcon,
  NotebookPenIcon,
  PillIcon,
  SendHorizontalIcon,
  SparklesIcon,
  TrendingUpIcon,
  XIcon,
  type LucideIcon,
} from 'lucide-react';
import { useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { flushSync } from 'react-dom';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { Textarea } from '@/components/ui/textarea';
import { usePatient } from '@/features/patients';
import { useMediaQuery } from '@/hooks/use-media-query';
import { userFacingMessage } from '@/lib/errors';
import { usePreference } from '@/lib/preferences';
import { cn } from '@/lib/utils';
import { useAskAssistant } from '../api/queries';
import {
  QUESTION_MAX_LENGTH,
  sourceHref,
  SUGGESTED_QUESTIONS,
  type AssistantSource,
  type SourceKind,
  type Turn,
} from '../model/assistant';
import { assistantPanel } from '../model/panel';

// Wide enough for the pane beside the page; narrower, it slides over it.
const BESIDE_THE_PAGE = '(min-width: 1280px)';

const SOURCE_ICONS: Record<SourceKind, LucideIcon> = {
  monitoring_summary: ActivityIcon,
  monitoring_trend: TrendingUpIcon,
  visit: ClipboardListIcon,
  medicines: PillIcon,
  messages: MessageSquareIcon,
  notes: NotebookPenIcon,
};

/**
 * The assistant, on the right: questions about the patient open on the left,
 * answered from their data with sources. Beside the page on wide screens, over it
 * on narrower ones. Open or closed is remembered; the conversation is kept in
 * memory only and starts again for each patient.
 */
export function AssistantPane({ patientId }: { patientId?: string }) {
  const open = usePreference(assistantPanel) === 'open';
  const beside = useMediaQuery(BESIDE_THE_PAGE);
  const close = () => assistantPanel.set('closed');

  if (!open) return null;
  if (beside) {
    return (
      <aside
        aria-label="Assistant"
        className="sticky top-14 flex h-[calc(100svh-3.5rem)] w-[24rem] shrink-0 flex-col border-l bg-card"
      >
        <AssistantBody patientId={patientId} onClose={close} />
      </aside>
    );
  }
  return (
    <Sheet open onOpenChange={(next) => !next && close()}>
      <SheetContent
        side="right"
        showCloseButton={false}
        aria-describedby={undefined}
        className="w-full gap-0 p-0 sm:max-w-md"
      >
        <AssistantBody patientId={patientId} onClose={close} inSheet />
      </SheetContent>
    </Sheet>
  );
}

function AssistantBody({
  patientId,
  onClose,
  inSheet = false,
}: {
  patientId?: string;
  onClose: () => void;
  inSheet?: boolean;
}) {
  const { data: patient } = usePatient(patientId ?? '', { enabled: Boolean(patientId) });
  const name = patient?.fullName;
  const Title = inSheet ? SheetTitle : 'h2';
  const Description = inSheet ? SheetDescription : 'p';

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-start gap-3 border-b px-4 py-3">
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary-wash text-primary">
          <SparklesIcon aria-hidden="true" className="size-4" />
        </span>
        <div className="min-w-0 flex-1 leading-tight">
          <Title className="text-sm font-semibold">Assistant</Title>
          <Description className="truncate text-xs text-muted-foreground">
            {name ? `About ${name}` : 'Answers about the open patient'}
          </Description>
        </div>
        <Button variant="ghost" size="icon-sm" aria-label="Close the assistant" onClick={onClose}>
          <XIcon aria-hidden="true" />
        </Button>
      </div>
      {patientId && name ? (
        // Keyed by patient: a new patient starts a new conversation.
        <Conversation key={patientId} patientId={patientId} name={name} />
      ) : (
        <div className="grid flex-1 place-items-center p-6 text-center">
          <div className="max-w-xs space-y-2">
            <SparklesIcon aria-hidden="true" className="mx-auto size-6 text-primary" />
            <p className="font-medium">Open a patient to ask about them</p>
            <p className="text-sm text-muted-foreground">
              It answers from their MedNova data, the watch, visits, medicines and messages, and
              shows where each answer came from.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

function Conversation({ patientId, name }: { patientId: string; name: string }) {
  const id = useId();
  const firstName = name.split(' ')[0] ?? name;
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState('');
  const ask = useAskAssistant(patientId);
  const end = useRef<HTMLDivElement>(null);

  // Each new turn goes on screen, then into view.
  const addTurn = (turn: Turn) => {
    flushSync(() => setTurns((t) => [...t, turn]));
    end.current?.scrollIntoView?.({ block: 'end' });
  };

  const send = (question: string) => {
    const text = question.trim();
    if (!text || ask.isPending) return;
    addTurn({ id: crypto.randomUUID(), role: 'clinician', text });
    setDraft('');
    ask.mutate(text, {
      onSuccess: (answer) => addTurn({ id: crypto.randomUUID(), role: 'assistant', answer }),
      onError: (error) =>
        addTurn({
          id: crypto.randomUUID(),
          role: 'failed',
          question: text,
          message: userFacingMessage(error),
        }),
    });
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    send(draft);
  };
  // Enter sends; Shift+Enter starts a new line.
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      send(draft);
    }
  };

  return (
    <>
      <div
        role="log"
        aria-label={`Conversation about ${name}`}
        className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4"
      >
        {turns.length === 0 && (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Ask about {firstName}&apos;s symptoms, doses, visits or messages. Answers come from
              their data, with sources to check.
            </p>
            <ul aria-label="Suggested questions" className="space-y-2">
              {SUGGESTED_QUESTIONS.map((question) => (
                <li key={question}>
                  <button
                    type="button"
                    className="w-full rounded-lg border px-3 py-2 text-left text-sm transition-colors hover:border-primary/40 hover:bg-primary-wash focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                    onClick={() => send(question)}
                  >
                    {question}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {turns.map((turn) =>
          turn.role === 'clinician' ? (
            <p
              key={turn.id}
              className="ml-8 rounded-2xl rounded-br-sm bg-primary px-3 py-2 text-sm text-primary-foreground"
            >
              <span className="sr-only">You asked: </span>
              {turn.text}
            </p>
          ) : turn.role === 'assistant' ? (
            <div key={turn.id} className="mr-4 space-y-2">
              <p className="text-sm whitespace-pre-line">
                <span className="sr-only">Assistant: </span>
                {turn.answer.answer}
              </p>
              {turn.answer.sources.length > 0 && (
                <Sources patientId={patientId} sources={turn.answer.sources} />
              )}
            </div>
          ) : (
            <div
              key={turn.id}
              className="mr-4 space-y-2 rounded-lg bg-destructive-wash px-3 py-2 text-sm"
            >
              <p className="text-destructive">Couldn&apos;t answer: {turn.message}</p>
              <Button size="sm" variant="outline" onClick={() => send(turn.question)}>
                Ask again
              </Button>
            </div>
          ),
        )}

        {ask.isPending && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <span aria-hidden="true" className="flex gap-1">
              {[0, 150, 300].map((delay) => (
                <span
                  key={delay}
                  className="size-1.5 animate-bounce rounded-full bg-primary motion-reduce:animate-none"
                  style={{ animationDelay: `${delay}ms` }}
                />
              ))}
            </span>
            Looking through {firstName}&apos;s data…
          </p>
        )}
        <div ref={end} />
      </div>

      <form onSubmit={submit} className="space-y-2 border-t p-3">
        <label htmlFor={`${id}-question`} className="sr-only">
          Ask about {name}
        </label>
        <div className="flex items-end gap-2">
          <Textarea
            id={`${id}-question`}
            rows={2}
            maxLength={QUESTION_MAX_LENGTH}
            value={draft}
            placeholder={`Ask about ${firstName}…`}
            className="min-h-0 resize-none"
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={onKeyDown}
          />
          <Button
            type="submit"
            size="icon"
            aria-label="Ask"
            disabled={!draft.trim() || ask.isPending}
          >
            <SendHorizontalIcon aria-hidden="true" />
          </Button>
        </div>
        <p className="text-[0.7rem] leading-snug text-muted-foreground">
          From this patient&apos;s data only, and it can be wrong. Check the sources before acting.
        </p>
      </form>
    </>
  );
}

function Sources({ patientId, sources }: { patientId: string; sources: AssistantSource[] }) {
  return (
    <div className="space-y-1">
      <p className="text-xs text-muted-foreground">Sources</p>
      <ul className="flex flex-wrap gap-1.5">
        {sources.map((source) => {
          const Icon = SOURCE_ICONS[source.kind];
          return (
            <li key={`${source.kind}-${source.visitId ?? ''}`}>
              <Link
                to={sourceHref(patientId, source)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors',
                  'hover:border-primary/40 hover:bg-primary-wash focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
                )}
              >
                <Icon aria-hidden="true" className="size-3.5 text-primary" />
                {source.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
