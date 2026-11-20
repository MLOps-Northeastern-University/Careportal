import { LinkIcon, VideoIcon } from 'lucide-react';
import { useId, useState, type FormEvent, type ReactElement, type ReactNode } from 'react';
import { ApiError } from '@/api/errors';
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
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { useSignedInUser } from '@/features/auth';
import { useNow } from '@/hooks/use-now';
import { usePatientList } from '@/features/patients';
import { showErrorsAndFocus } from '@/lib/forms';
import { cn } from '@/lib/utils';
import {
  useAvailability,
  useDoctors,
  usePatientAppointments,
  useRefreshAvailability,
} from '../api/queries';
import {
  KIND_LABELS,
  NOTE_MAX_LENGTH,
  type Appointment,
  type AppointmentKind,
  type Booking,
} from '../model/appointments';
import {
  checkDraft,
  doctorOf,
  firstName,
  MINUTE_CHOICES,
  newVideoLink,
  SOMEONE_ELSE,
  startingDraft,
  startOf,
  type BookingDraft,
  type BookingErrors,
} from '../model/booking';
import {
  browserIsElsewhere,
  dayIn,
  DEFAULT_CLINIC_ZONE,
  formatClockIn,
  formatDay,
  isWeekend,
  zoneCity,
} from '../model/clinicTime';
import { BookingSummary } from './BookingSummary';
import { DayPicker } from './DayPicker';
import { SlotGrid } from './SlotGrid';

export interface BookingDialogProps {
  /** The button that opens it. */
  trigger: ReactElement;
  title: string;
  description: string;
  submitLabel: string;
  /** Whose appointment. Without one, the form asks (a new appointment from the tab). */
  patient?: { id: string; name: string };
  /** Moving: the appointment as it is now. */
  appointment?: Appointment;
  /** Answering a request: the times the patient would like. */
  preferred?: readonly Date[];
  /** A note to the patient, for answering their request. */
  withNote?: boolean;
  /** Saves it. The dialog closes once this resolves. */
  save: (patientId: string, booking: Booking, note: string | null) => Promise<unknown>;
}

/**
 * Book, or move, an appointment in one calm form: who it's with, the day and a free time,
 * in person or by video, and a card showing what the patient will see in CareLoop.
 */
export function BookingDialog(props: BookingDialogProps) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{props.trigger}</DialogTrigger>
      <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{props.title}</DialogTitle>
          <DialogDescription>{props.description}</DialogDescription>
        </DialogHeader>
        {/* Mounted only while open, so each time starts afresh. */}
        {open && <BookingForm {...props} onDone={() => setOpen(false)} />}
      </DialogContent>
    </Dialog>
  );
}

const NO_NAMES: string[] = [];

/** One part of the form, with its heading. */
function Part({
  title,
  children,
  className,
}: {
  title: string;
  children: ReactNode;
  className?: string;
}) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className={cn('space-y-3 rounded-xl border bg-card p-4', className)}
    >
      <h3 id={id} className="text-sm font-semibold">
        {title}
      </h3>
      {children}
    </section>
  );
}

function BookingForm({
  patient,
  appointment,
  preferred = [],
  withNote,
  submitLabel,
  save,
  onDone,
}: BookingDialogProps & { onDone: () => void }) {
  const id = useId();
  const user = useSignedInUser();
  const now = useNow();
  const needsPatient = !patient && !appointment;
  const [form, setForm] = useState<BookingDraft>(() =>
    startingDraft({ appointment, preferred, patientId: patient?.id }, now, DEFAULT_CLINIC_ZONE),
  );
  const [errors, setErrors] = useState<BookingErrors>({});
  const [clash, setClash] = useState<string | null>(null);
  const [failure, setFailure] = useState<unknown>(null);
  const [saving, setSaving] = useState(false);
  const set = (change: Partial<BookingDraft>) => setForm((d) => ({ ...d, ...change }));

  // Who it's with, until someone is chosen: their usual doctor, else the signed-in doctor,
  // else the first in the list.
  const doctors = useDoctors();
  const theirs = usePatientAppointments(form.patientId, { enabled: Boolean(form.patientId) });
  const names = doctors.data ?? NO_NAMES;
  const usual = [...(theirs.data ?? [])]
    .filter((a) => a.withWhom && a.status === 'confirmed')
    .sort((a, b) => b.start.getTime() - a.start.getTime())[0]?.withWhom;
  const mine = user.role === 'doctor' ? user.displayName : undefined;
  const settling = !doctors.data || (Boolean(form.patientId) && theirs.isPending);
  const fallback = settling
    ? ''
    : (usual ?? (mine && names.includes(mine) ? mine : names[0]) ?? SOMEONE_ELSE);
  const doctor = form.doctor || fallback;
  const options =
    doctor && doctor !== SOMEONE_ELSE && !names.includes(doctor) ? [doctor, ...names] : names;

  const withWhom = doctorOf({ doctor, otherDoctor: form.otherDoctor });
  const query = { day: form.day, withWhom, minutes: form.minutes, ignore: appointment?.id };
  const slots = useAvailability(query, { enabled: Boolean(form.day) && !isWeekend(form.day) });
  const refreshSlots = useRefreshAvailability();
  const zone = slots.data?.zone ?? DEFAULT_CLINIC_ZONE;
  const today = dayIn(now, zone);
  // The chosen time counts while it's free on the day shown (a new length or doctor may take it).
  const shown = slots.data?.day === form.day ? slots.data : undefined;
  const stillFree =
    !form.slot || !shown || shown.slots.some((s) => s.free && s.start.toISOString() === form.slot);
  const draft: BookingDraft = { ...form, doctor, slot: stillFree ? form.slot : null };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formElement = event.currentTarget;
    const check = checkDraft(draft, zone, now, { needsPatient });
    if (!check.ok) {
      showErrorsAndFocus(formElement, () => setErrors(check.errors));
      return;
    }
    setErrors({});
    setClash(null);
    setFailure(null);
    setSaving(true);
    try {
      await save(draft.patientId, check.booking, withNote ? check.note : null);
      onDone();
    } catch (error) {
      // Someone else booked that time with them: say so by the times, and show the day again.
      if (error instanceof ApiError && error.status === 409) {
        setClash(error.message);
        void refreshSlots();
      } else {
        setFailure(error);
      }
    } finally {
      setSaving(false);
    }
  };

  const start = startOf(draft, zone);
  const upcoming = preferred.filter((t) => t.getTime() > now.getTime());
  const preferredDays = new Set(upcoming.map((t) => dayIn(t, zone)));
  const patientName = patient?.name ?? appointment?.patientName ?? null;
  const elsewhere = browserIsElsewhere(zone);

  return (
    <form noValidate onSubmit={(event) => void submit(event)} className="space-y-4">
      {needsPatient && (
        <Part title="Patient">
          <PatientPicker
            id={`${id}-patient`}
            value={draft.patientId}
            invalid={Boolean(errors.patient)}
            onChange={(patientId) => set({ patientId, doctor: '' })}
          />
          <FieldError>{errors.patient}</FieldError>
        </Part>
      )}

      <Part title="With">
        <Field data-invalid={Boolean(errors.doctor)}>
          <FieldLabel htmlFor={`${id}-doctor`} className="sr-only">
            Doctor
          </FieldLabel>
          <NativeSelect
            id={`${id}-doctor`}
            className="w-full"
            value={draft.doctor}
            disabled={doctors.isPending}
            aria-invalid={Boolean(errors.doctor) && draft.doctor !== SOMEONE_ELSE}
            onChange={(e) => set({ doctor: e.target.value, slot: null })}
          >
            {doctors.isPending && <NativeSelectOption value="">Loading…</NativeSelectOption>}
            {options.map((name) => (
              <NativeSelectOption key={name} value={name}>
                {name}
              </NativeSelectOption>
            ))}
            <NativeSelectOption value={SOMEONE_ELSE}>Someone else…</NativeSelectOption>
          </NativeSelect>
          {draft.doctor === SOMEONE_ELSE && (
            <Input
              id={`${id}-other-doctor`}
              aria-label="Their name"
              autoComplete="off"
              placeholder="Their name, as the patient will see it"
              value={draft.otherDoctor}
              aria-invalid={Boolean(errors.doctor)}
              onChange={(e) => set({ otherDoctor: e.target.value })}
            />
          )}
          <FieldError>{errors.doctor}</FieldError>
        </Field>
      </Part>

      <Part title="When">
        {upcoming.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-muted-foreground">They&apos;d like:</span>
            {upcoming.map((t) => (
              <Button
                key={t.toISOString()}
                type="button"
                size="sm"
                variant="outline"
                className="rounded-full border-warning"
                onClick={() => set({ day: dayIn(t, zone), slot: t.toISOString(), exact: false })}
              >
                {formatDay(dayIn(t, zone))} · {formatClockIn(t, zone)}
              </Button>
            ))}
          </div>
        )}
        <div className="grid gap-4 md:grid-cols-[minmax(0,17rem)_minmax(0,1fr)]">
          <DayPicker
            value={draft.day}
            today={today}
            preferredDays={preferredDays}
            onChange={(day) => set({ day, slot: null })}
          />
          <div className="space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <p className="text-sm font-medium">
                {draft.day ? formatDay(draft.day) : 'Choose a day'}
              </p>
              <Field className="w-auto">
                <FieldLabel htmlFor={`${id}-minutes`} className="text-xs">
                  Length
                </FieldLabel>
                <NativeSelect
                  id={`${id}-minutes`}
                  size="sm"
                  value={String(draft.minutes)}
                  onChange={(e) => set({ minutes: Number(e.target.value) })}
                >
                  {MINUTE_CHOICES.map((m) => (
                    <NativeSelectOption key={m} value={String(m)}>
                      {m} min
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </Field>
            </div>
            {draft.exact ? (
              <Field data-invalid={Boolean(errors.when)}>
                <FieldLabel htmlFor={`${id}-exact`}>Exact time</FieldLabel>
                <Input
                  id={`${id}-exact`}
                  type="time"
                  value={draft.exactTime}
                  aria-invalid={Boolean(errors.when)}
                  aria-describedby={`${id}-when`}
                  onChange={(e) => set({ exactTime: e.target.value })}
                />
                <FieldDescription>
                  For an exception. It still can&apos;t overlap another appointment with them.
                </FieldDescription>
              </Field>
            ) : (
              <SlotGrid
                day={draft.day}
                availability={slots.data?.day === draft.day ? slots.data : undefined}
                isPending={slots.isPending}
                error={slots.error}
                onRetry={() => void slots.refetch()}
                value={draft.slot}
                onChange={(slot) => set({ slot })}
                zone={zone}
                preferred={upcoming}
                invalid={Boolean(errors.when)}
                describedBy={`${id}-when`}
              />
            )}
            <Button
              type="button"
              variant="link"
              size="sm"
              className="h-auto px-0"
              onClick={() => set({ exact: !draft.exact })}
            >
              {draft.exact ? 'Back to the free times' : 'Other time'}
            </Button>
            <div id={`${id}-when`} className="space-y-1">
              {errors.when && <p className="text-sm text-destructive">{errors.when}</p>}
              {clash && (
                <p
                  role="alert"
                  className="rounded-lg bg-warning-wash px-3 py-2 text-sm text-warning"
                >
                  {clash} Choose another time.
                </p>
              )}
              {elsewhere && (
                <p className="text-xs text-muted-foreground">
                  Times are the clinic&apos;s, in {zoneCity(zone)}.
                </p>
              )}
            </div>
          </div>
        </div>
      </Part>

      <Part title="How">
        <ToggleGroup
          type="single"
          variant="outline"
          aria-label="How"
          value={draft.kind}
          onValueChange={(value) => value && set({ kind: value as AppointmentKind })}
          className="w-full"
        >
          {(Object.keys(KIND_LABELS) as AppointmentKind[]).map((k) => (
            <ToggleGroupItem key={k} value={k} className="h-11 flex-1">
              {k === 'video' && <VideoIcon aria-hidden="true" />}
              {KIND_LABELS[k]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        {draft.kind === 'in_person' ? (
          <Field data-invalid={Boolean(errors.location)}>
            <FieldLabel htmlFor={`${id}-location`}>Where</FieldLabel>
            <Input
              id={`${id}-location`}
              autoComplete="off"
              placeholder="At the clinic (default)"
              value={draft.location}
              aria-invalid={Boolean(errors.location)}
              onChange={(e) => set({ location: e.target.value })}
            />
            <FieldError>{errors.location}</FieldError>
          </Field>
        ) : (
          <Field data-invalid={Boolean(errors.videoUrl)}>
            <FieldLabel htmlFor={`${id}-video`}>Video link</FieldLabel>
            <div className="flex gap-2">
              <Input
                id={`${id}-video`}
                type="url"
                autoComplete="off"
                placeholder="https://"
                value={draft.videoUrl}
                aria-invalid={Boolean(errors.videoUrl)}
                onChange={(e) => set({ videoUrl: e.target.value })}
              />
              <Button
                type="button"
                variant="outline"
                onClick={() => set({ videoUrl: newVideoLink() })}
              >
                <LinkIcon aria-hidden="true" data-icon="inline-start" />
                Create a link
              </Button>
            </div>
            <FieldDescription>
              Free video room; the patient joins from the Care tab in CareLoop.
            </FieldDescription>
            <FieldError>{errors.videoUrl}</FieldError>
          </Field>
        )}
      </Part>

      {withNote && (
        <Part title="Note to the patient (optional)">
          <Field data-invalid={Boolean(errors.note)}>
            <FieldLabel htmlFor={`${id}-note`} className="sr-only">
              Note to the patient
            </FieldLabel>
            <Textarea
              id={`${id}-note`}
              rows={2}
              value={draft.note}
              placeholder="Bring your medicine list."
              aria-invalid={Boolean(errors.note)}
              onChange={(e) => set({ note: e.target.value })}
            />
            <FieldDescription>
              They see it in the CareLoop app, up to {NOTE_MAX_LENGTH} characters.
            </FieldDescription>
            <FieldError>{errors.note}</FieldError>
          </Field>
        </Part>
      )}

      <BookingSummary
        start={start}
        minutes={draft.minutes}
        kind={draft.kind}
        doctor={withWhom}
        location={draft.location}
        videoUrl={draft.videoUrl}
        zone={zone}
        patientFirstName={patientName ? firstName(patientName) : null}
      />
      {failure !== null && <ErrorState title="That didn't go through" error={failure} />}
      <DialogFooter>
        <Button type="submit" size="lg" className="w-full sm:w-auto" disabled={saving}>
          {saving ? 'Saving…' : submitLabel}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** Patients still being followed: waiting to enroll or monitoring now. */
function PatientPicker({
  id,
  value,
  invalid,
  onChange,
}: {
  id: string;
  value: string;
  invalid: boolean;
  onChange: (patientId: string) => void;
}) {
  const { data, isPending } = usePatientList({});
  const patients = (data?.patients ?? []).filter((p) => p.status !== 'ended');
  return (
    <Field data-invalid={invalid}>
      <FieldLabel htmlFor={id} className="sr-only">
        Patient
      </FieldLabel>
      <NativeSelect
        id={id}
        className="w-full"
        value={value}
        disabled={isPending}
        aria-invalid={invalid}
        onChange={(event) => onChange(event.target.value)}
      >
        <NativeSelectOption value="">{isPending ? 'Loading…' : 'Choose…'}</NativeSelectOption>
        {patients.map((p) => (
          <NativeSelectOption key={p.id} value={p.id}>
            {p.fullName}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </Field>
  );
}
