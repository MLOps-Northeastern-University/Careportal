import { LockIcon, PencilIcon, PlusIcon, Trash2Icon } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { ErrorState } from '@/components/states/ErrorState';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { ROLE_LABELS, useSignedInUser } from '@/features/auth';
import { userFacingMessage } from '@/lib/errors';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import {
  useAddAddendum,
  useCreateNote,
  useDeleteNote,
  useNotes,
  useUpdateNote,
} from '../api/queries';
import {
  ADDENDUM_MAX_LENGTH,
  checkNoteText,
  isDraft,
  NOTE_KIND_LABELS,
  NOTE_MAX_LENGTH,
  type Note,
  type NoteKind,
} from '../model/note';

interface NotesSectionProps {
  patientId: string;
  now: Date;
}

/** The care team's notes: write one, keep drafts, sign, and add to signed notes. */
export function NotesSection({ patientId, now }: NotesSectionProps) {
  const headingId = useId();
  const { data: notes, error, isPending, refetch } = useNotes(patientId);

  return (
    <section id="notes" aria-labelledby={headingId} className="scroll-mt-6 space-y-4">
      <div className="space-y-1">
        <h2 id={headingId} className="text-lg font-semibold tracking-tight">
          Notes
        </h2>
        <p className="text-sm text-muted-foreground">
          For the care team only: never shown to the patient, never used to train models. Signed
          notes can&apos;t be changed, only added to.
        </p>
      </div>

      <NoteComposer patientId={patientId} />

      {isPending && <Skeleton className="h-28 w-full" />}
      {!isPending && !notes && (
        <ErrorState
          title="Couldn't load notes"
          message={userFacingMessage(error)}
          onRetry={() => void refetch()}
        />
      )}
      {notes && notes.length === 0 && <p className="text-muted-foreground">No notes yet.</p>}
      {notes && notes.length > 0 && (
        <ol aria-label="Notes, newest first" className="space-y-3">
          {notes.map((note) => (
            <NoteCard key={note.id} patientId={patientId} note={note} now={now} />
          ))}
        </ol>
      )}
    </section>
  );
}

function NoteComposer({ patientId }: { patientId: string }) {
  const id = useId();
  const [kind, setKind] = useState<NoteKind>('general');
  const [text, setText] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const create = useCreateNote(patientId);

  const save = (sign: boolean) => {
    const issue = checkNoteText(text, NOTE_MAX_LENGTH);
    if (issue) {
      setProblem(issue);
      return;
    }
    setProblem(null);
    create.mutate(
      { kind, body: text, sign },
      {
        onSuccess: () => {
          setText('');
          setKind('general');
        },
      },
    );
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    save(true);
  };

  return (
    <form noValidate onSubmit={submit} className="space-y-3 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span id={`${id}-kind`} className="text-sm font-medium">
          New note
        </span>
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          aria-labelledby={`${id}-kind`}
          value={kind}
          onValueChange={(value) => value && setKind(value as NoteKind)}
        >
          {(Object.keys(NOTE_KIND_LABELS) as NoteKind[]).map((k) => (
            <ToggleGroupItem key={k} value={k}>
              {NOTE_KIND_LABELS[k]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
      <Field data-invalid={Boolean(problem)}>
        <FieldLabel htmlFor={`${id}-text`} className="sr-only">
          Note
        </FieldLabel>
        <Textarea
          id={`${id}-text`}
          rows={4}
          value={text}
          placeholder="What happened, what you found, what's next."
          aria-invalid={Boolean(problem)}
          aria-describedby={`${id}-count`}
          onChange={(event) => setText(event.target.value)}
        />
        <FieldDescription id={`${id}-count`}>
          {text.length} of {NOTE_MAX_LENGTH} characters
        </FieldDescription>
        <FieldError>{problem}</FieldError>
      </Field>
      {create.isError && (
        <ErrorState title="Couldn't save the note" message={userFacingMessage(create.error)} />
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={create.isPending}>
          <LockIcon aria-hidden="true" data-icon="inline-start" />
          Sign note
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={create.isPending}
          onClick={() => save(false)}
        >
          Save draft
        </Button>
      </div>
    </form>
  );
}

function NoteCard({ patientId, note, now }: { patientId: string; note: Note; now: Date }) {
  const user = useSignedInUser();
  const mine = note.authorUid === user.uid;
  const draft = isDraft(note);
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(false);

  return (
    <li
      className={cn(
        'space-y-3 rounded-xl border bg-card p-4',
        draft && 'border-dashed border-input',
      )}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <Badge variant="secondary">{NOTE_KIND_LABELS[note.kind]}</Badge>
        <span className="font-medium">{note.authorName}</span>
        <span className="text-muted-foreground">{ROLE_LABELS[note.authorRole]}</span>
        <span className="text-muted-foreground">{formatDateTime(note.createdAt, now)}</span>
        {draft ? (
          <Badge variant="outline">Draft, only you can see it</Badge>
        ) : (
          <span className="flex items-center gap-1 text-muted-foreground">
            <LockIcon aria-hidden="true" className="size-3.5" />
            Signed {note.signedAt && formatDateTime(note.signedAt, now)}
          </span>
        )}
      </div>

      {editing ? (
        <DraftEditor patientId={patientId} note={note} onDone={() => setEditing(false)} />
      ) : (
        <p className="whitespace-pre-wrap">{note.body}</p>
      )}

      {note.addenda.length > 0 && (
        <ol aria-label="Addenda" className="space-y-2">
          {note.addenda.map((a) => (
            <li key={a.id} className="space-y-1 border-l-2 border-primary/40 pl-3">
              <p className="text-xs text-muted-foreground">
                Addendum · {a.authorName} · {formatDateTime(a.createdAt, now)}
              </p>
              <p className="text-sm whitespace-pre-wrap">{a.body}</p>
            </li>
          ))}
        </ol>
      )}

      {adding && <AddendumForm patientId={patientId} note={note} onDone={() => setAdding(false)} />}

      {!editing && !adding && (
        <div className="flex flex-wrap gap-2">
          {draft && mine && (
            <>
              <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
                <PencilIcon aria-hidden="true" data-icon="inline-start" />
                Edit
              </Button>
              <SignDraft patientId={patientId} note={note} />
              <DeleteDraft patientId={patientId} note={note} />
            </>
          )}
          {!draft && (
            <Button size="sm" variant="outline" onClick={() => setAdding(true)}>
              <PlusIcon aria-hidden="true" data-icon="inline-start" />
              Add addendum
            </Button>
          )}
        </div>
      )}
    </li>
  );
}

function DraftEditor({
  patientId,
  note,
  onDone,
}: {
  patientId: string;
  note: Note;
  onDone: () => void;
}) {
  const id = useId();
  const [text, setText] = useState(note.body);
  const [problem, setProblem] = useState<string | null>(null);
  const update = useUpdateNote(patientId);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const issue = checkNoteText(text, NOTE_MAX_LENGTH);
    if (issue) {
      setProblem(issue);
      return;
    }
    update.mutate({ noteId: note.id, change: { body: text } }, { onSuccess: onDone });
  };

  return (
    <form noValidate onSubmit={submit} className="space-y-2">
      <Field data-invalid={Boolean(problem)}>
        <FieldLabel htmlFor={`${id}-edit`}>Edit draft</FieldLabel>
        <Textarea
          id={`${id}-edit`}
          rows={4}
          value={text}
          aria-invalid={Boolean(problem)}
          onChange={(event) => setText(event.target.value)}
        />
        <FieldError>{problem}</FieldError>
      </Field>
      {update.isError && (
        <ErrorState title="Couldn't save the draft" message={userFacingMessage(update.error)} />
      )}
      <div className="flex gap-2">
        <Button size="sm" type="submit" disabled={update.isPending}>
          Save draft
        </Button>
        <Button size="sm" type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

function SignDraft({ patientId, note }: { patientId: string; note: Note }) {
  const update = useUpdateNote(patientId);
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button size="sm">
          <LockIcon aria-hidden="true" data-icon="inline-start" />
          Sign
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Sign this note?</AlertDialogTitle>
          <AlertDialogDescription>
            The care team will see it, and it can&apos;t be changed after. You can add an addendum
            later.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep as draft</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => update.mutate({ noteId: note.id, change: { sign: true } })}
          >
            Sign note
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function DeleteDraft({ patientId, note }: { patientId: string; note: Note }) {
  const remove = useDeleteNote(patientId);
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button size="sm" variant="ghost">
          <Trash2Icon aria-hidden="true" data-icon="inline-start" />
          Delete
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this draft?</AlertDialogTitle>
          <AlertDialogDescription>
            Nobody else has seen it. This can&apos;t be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep it</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={() => remove.mutate(note.id)}>
            Delete draft
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function AddendumForm({
  patientId,
  note,
  onDone,
}: {
  patientId: string;
  note: Note;
  onDone: () => void;
}) {
  const id = useId();
  const [text, setText] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const add = useAddAddendum(patientId);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const issue = checkNoteText(text, ADDENDUM_MAX_LENGTH);
    if (issue) {
      setProblem(issue);
      return;
    }
    add.mutate({ noteId: note.id, body: text }, { onSuccess: onDone });
  };

  return (
    <form noValidate onSubmit={submit} className="space-y-2">
      <Field data-invalid={Boolean(problem)}>
        <FieldLabel htmlFor={`${id}-addendum`}>Addendum</FieldLabel>
        <Textarea
          id={`${id}-addendum`}
          rows={3}
          value={text}
          aria-invalid={Boolean(problem)}
          onChange={(event) => setText(event.target.value)}
        />
        <FieldDescription>Signed under your name when you save it.</FieldDescription>
        <FieldError>{problem}</FieldError>
      </Field>
      {add.isError && (
        <ErrorState title="Couldn't add the addendum" message={userFacingMessage(add.error)} />
      )}
      <div className="flex gap-2">
        <Button size="sm" type="submit" disabled={add.isPending}>
          Save addendum
        </Button>
        <Button size="sm" type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
