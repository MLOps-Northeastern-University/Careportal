import { useId, useState, type FormEvent, type ReactElement, type ReactNode } from 'react';
import { ErrorState } from '@/components/states/ErrorState';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { showErrorsAndFocus } from '@/lib/forms';
import {
  checkBooking,
  KIND_LABELS,
  MINUTE_CHOICES,
  NOTE_MAX_LENGTH,
  type AppointmentKind,
  type Booking,
  type BookingDraft,
  type BookingErrors,
} from '../model/appointments';

interface BookingDialogProps {
  /** The button that opens it. */
  trigger: ReactElement;
  title: string;
  description: string;
  submitLabel: string;
  /** The form's starting values, made each time it opens. */
  initial: () => BookingDraft;
  /** A note to the patient, for answering their request. */
  withNote?: boolean;
  /** More fields above the time, such as which patient. Checked by `extraError`. */
  extra?: ReactNode;
  /** What's wrong with the extra fields, if anything. */
  extraError?: () => string | null;
  /** Saves it. The dialog closes once this resolves. */
  save: (booking: Booking, note: string | null) => Promise<unknown>;
}

/** Book, or move, an appointment: when, how long, in person or by video, where, and with whom. */
export function BookingDialog(props: BookingDialogProps) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{props.trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{props.title}</DialogTitle>
          <DialogDescription>{props.description}</DialogDescription>
        </DialogHeader>
        {/* Mounted only while open, so each time starts from `initial`. */}
        {open && <BookingForm {...props} onDone={() => setOpen(false)} />}
      </DialogContent>
    </Dialog>
  );
}

function BookingForm({
  initial,
  withNote,
  extra,
  extraError,
  submitLabel,
  save,
  onDone,
}: BookingDialogProps & { onDone: () => void }) {
  const id = useId();
  const [draft, setDraft] = useState<BookingDraft>(initial);
  const [errors, setErrors] = useState<BookingErrors>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<unknown>(null);
  const set = (change: Partial<BookingDraft>) => setDraft((d) => ({ ...d, ...change }));

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const check = checkBooking(draft, new Date());
    const other = extraError?.() ?? null;
    if (!check.ok || other) {
      showErrorsAndFocus(form, () => {
        setErrors(check.ok ? {} : check.errors);
        setProblem(other);
      });
      return;
    }
    setErrors({});
    setProblem(null);
    setFailure(null);
    setSaving(true);
    try {
      await save(check.booking, withNote ? check.note : null);
      onDone();
    } catch (error) {
      setFailure(error);
    } finally {
      setSaving(false);
    }
  };

  const field = (name: keyof BookingDraft) => ({
    id: `${id}-${name}`,
    'aria-invalid': Boolean(errors[name]),
  });

  return (
    <form noValidate onSubmit={(event) => void submit(event)}>
      <FieldGroup className="gap-4">
        {extra}
        {problem && <p className="text-sm text-destructive">{problem}</p>}
        <div className="grid gap-4 sm:grid-cols-[1fr_1fr_8rem]">
          <Field data-invalid={Boolean(errors.date)}>
            <FieldLabel htmlFor={`${id}-date`}>Date</FieldLabel>
            <Input
              {...field('date')}
              type="date"
              value={draft.date}
              onChange={(e) => set({ date: e.target.value })}
            />
            <FieldError>{errors.date}</FieldError>
          </Field>
          <Field data-invalid={Boolean(errors.time)}>
            <FieldLabel htmlFor={`${id}-time`}>Time</FieldLabel>
            <Input
              {...field('time')}
              type="time"
              value={draft.time}
              onChange={(e) => set({ time: e.target.value })}
            />
            <FieldError>{errors.time}</FieldError>
          </Field>
          <Field data-invalid={Boolean(errors.minutes)}>
            <FieldLabel htmlFor={`${id}-minutes`}>Length</FieldLabel>
            <NativeSelect
              {...field('minutes')}
              className="w-full"
              value={draft.minutes}
              onChange={(e) => set({ minutes: e.target.value })}
            >
              {MINUTE_CHOICES.map((m) => (
                <NativeSelectOption key={m} value={String(m)}>
                  {m} min
                </NativeSelectOption>
              ))}
            </NativeSelect>
            <FieldError>{errors.minutes}</FieldError>
          </Field>
        </div>

        <Field>
          <span id={`${id}-kind`} className="text-sm font-medium">
            How
          </span>
          <ToggleGroup
            type="single"
            variant="outline"
            aria-labelledby={`${id}-kind`}
            value={draft.kind}
            onValueChange={(value) => value && set({ kind: value as AppointmentKind })}
          >
            {(Object.keys(KIND_LABELS) as AppointmentKind[]).map((k) => (
              <ToggleGroupItem key={k} value={k}>
                {KIND_LABELS[k]}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </Field>

        {draft.kind === 'in_person' ? (
          <Field data-invalid={Boolean(errors.location)}>
            <FieldLabel htmlFor={`${id}-location`}>Where</FieldLabel>
            <Input
              {...field('location')}
              autoComplete="off"
              placeholder="The clinic"
              value={draft.location}
              onChange={(e) => set({ location: e.target.value })}
            />
            <FieldDescription>
              Leave empty for the clinic. A room helps the patient.
            </FieldDescription>
            <FieldError>{errors.location}</FieldError>
          </Field>
        ) : (
          <Field data-invalid={Boolean(errors.videoUrl)}>
            <FieldLabel htmlFor={`${id}-videoUrl`}>Video link</FieldLabel>
            <Input
              {...field('videoUrl')}
              type="url"
              autoComplete="off"
              placeholder="https://"
              value={draft.videoUrl}
              onChange={(e) => set({ videoUrl: e.target.value })}
            />
            <FieldDescription>
              The patient joins from the Care tab in the CareLoop app.
            </FieldDescription>
            <FieldError>{errors.videoUrl}</FieldError>
          </Field>
        )}

        <Field data-invalid={Boolean(errors.withWhom)}>
          <FieldLabel htmlFor={`${id}-withWhom`}>With</FieldLabel>
          <Input
            {...field('withWhom')}
            autoComplete="off"
            placeholder="Their doctor"
            value={draft.withWhom}
            onChange={(e) => set({ withWhom: e.target.value })}
          />
          <FieldDescription>Leave empty for the patient&apos;s doctor.</FieldDescription>
          <FieldError>{errors.withWhom}</FieldError>
        </Field>

        {withNote && (
          <Field data-invalid={Boolean(errors.note)}>
            <FieldLabel htmlFor={`${id}-note`}>Note to the patient (optional)</FieldLabel>
            <Textarea
              {...field('note')}
              rows={2}
              value={draft.note}
              placeholder="Bring your medicine list."
              onChange={(e) => set({ note: e.target.value })}
            />
            <FieldDescription>
              They see it in the CareLoop app, up to {NOTE_MAX_LENGTH} characters.
            </FieldDescription>
            <FieldError>{errors.note}</FieldError>
          </Field>
        )}

        {failure !== null && <ErrorState title="That didn't go through" error={failure} />}
        <DialogFooter>
          <Button type="submit" disabled={saving}>
            {saving ? 'Saving…' : submitLabel}
          </Button>
        </DialogFooter>
      </FieldGroup>
    </form>
  );
}
