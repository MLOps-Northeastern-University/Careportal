import { useId, useState, type FormEvent, type ReactElement } from 'react';
import { ApiError } from '@/api/errors';
import { ErrorState } from '@/components/states/ErrorState';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { useSignedInUser } from '@/features/auth';
import { usePatientList } from '@/features/patients';
import { useNow } from '@/hooks/use-now';
import { showErrorsAndFocus } from '@/lib/forms';
import {
  useAvailability,
  useDoctors,
  usePatientAppointments,
  useRefreshAvailability,
} from '../api/queries';
import {
  KIND_LABELS,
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
  nextOpenDay,
  zoneCity,
} from '../model/clinicTime';
import { BookingSummary } from './BookingSummary';
import { DayPicker } from './DayPicker';
import { SlotGrid } from './SlotGrid';

export interface BookingDialogProps {
  /** The button that opens it. */
  trigger: ReactElement;
  title: string;
  /** One short line under the title. */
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
 * Book, or move, an appointment in one screen: who and how on the left, the day and a
 * free time on the right, and what the patient will see beside the Book button, always
 * in view at the foot. Narrow screens get one column that scrolls above the footer.
 */
export function BookingDialog(props: BookingDialogProps) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{props.trigger}</DialogTrigger>
      <DialogContent className="flex max-h-[94svh] flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl">
        <DialogHeader className="gap-0.5 px-5 pt-4 pb-3">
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
  // The day is the form's own guess until someone picks one (or it's the appointment's, or
  // one the patient asked for): then it's never moved for them.
  const [dayPicked, setDayPicked] = useState(
    () => Boolean(appointment) || form.day !== dayIn(now, DEFAULT_CLINIC_ZONE),
  );
  const pickDay = (change: Partial<BookingDraft>) => {
    setDayPicked(true);
    set(change);
  };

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
  // Opened late in the day with nothing left today: start on the next open day instead.
  if (!dayPicked && shown && form.day === today && !shown.slots.some((s) => s.free)) {
    setDayPicked(true);
    set({ day: nextOpenDay(today), slot: null });
  }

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

  return (
    <form
      noValidate
      onSubmit={(event) => void submit(event)}
      className="flex min-h-0 flex-1 flex-col"
    >
      <div className="grid min-h-0 flex-1 gap-x-6 gap-y-5 overflow-y-auto px-5 pb-4 md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)]">
        {/* Who and how */}
        <div className="space-y-3">
          {needsPatient && (
            <Field data-invalid={Boolean(errors.patient)} className="gap-1.5">
              <FieldLabel htmlFor={`${id}-patient`}>Patient</FieldLabel>
              <PatientPicker
                id={`${id}-patient`}
                value={draft.patientId}
                invalid={Boolean(errors.patient)}
                onChange={(patientId) => set({ patientId, doctor: '' })}
              />
              <FieldError>{errors.patient}</FieldError>
            </Field>
          )}

          <Field data-invalid={Boolean(errors.doctor)} className="gap-1.5">
            <FieldLabel htmlFor={`${id}-doctor`}>With</FieldLabel>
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
                placeholder="Their name, as the patient sees it"
                value={draft.otherDoctor}
                aria-invalid={Boolean(errors.doctor)}
                onChange={(e) => set({ otherDoctor: e.target.value })}
              />
            )}
            <FieldError>{errors.doctor}</FieldError>
          </Field>

          <div className="space-y-1.5 border-t pt-3">
            <p id={`${id}-how`} className="text-sm font-medium">
              How
            </p>
            <ToggleGroup
              type="single"
              variant="outline"
              size="sm"
              aria-labelledby={`${id}-how`}
              value={draft.kind}
              onValueChange={(value) => value && set({ kind: value as AppointmentKind })}
              className="w-full"
            >
              {(Object.keys(KIND_LABELS) as AppointmentKind[]).map((k) => (
                <ToggleGroupItem key={k} value={k} className="flex-1">
                  {KIND_LABELS[k]}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
          {draft.kind === 'in_person' ? (
            <Field data-invalid={Boolean(errors.location)} className="gap-1.5">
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
            <Field data-invalid={Boolean(errors.videoUrl)} className="gap-1.5">
              <div className="flex items-baseline justify-between gap-2">
                <FieldLabel htmlFor={`${id}-video`}>Video link</FieldLabel>
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  className="h-auto px-0"
                  onClick={() => set({ videoUrl: newVideoLink() })}
                >
                  Create a link
                </Button>
              </div>
              <Input
                id={`${id}-video`}
                type="url"
                autoComplete="off"
                placeholder="https://"
                value={draft.videoUrl}
                aria-invalid={Boolean(errors.videoUrl)}
                aria-describedby={`${id}-video-note`}
                onChange={(e) => set({ videoUrl: e.target.value })}
              />
              <p id={`${id}-video-note`} className="text-xs text-muted-foreground">
                Free video room; the patient joins from the Care tab in CareLoop.
              </p>
              <FieldError>{errors.videoUrl}</FieldError>
            </Field>
          )}

          {withNote && (
            <Field data-invalid={Boolean(errors.note)} className="gap-1.5">
              <FieldLabel htmlFor={`${id}-note`}>
                Note to the patient
                <span className="font-normal text-muted-foreground">(optional)</span>
              </FieldLabel>
              <Textarea
                id={`${id}-note`}
                rows={2}
                className="min-h-0 resize-none"
                value={draft.note}
                placeholder="Bring your medicine list."
                aria-invalid={Boolean(errors.note)}
                onChange={(e) => set({ note: e.target.value })}
              />
              <FieldError>{errors.note}</FieldError>
            </Field>
          )}
        </div>

        {/* When */}
        <div className="grid content-start gap-x-5 gap-y-3 md:border-l md:pl-6 lg:grid-cols-[14.5rem_minmax(0,1fr)]">
          <div className="space-y-2">
            <DayPicker
              value={draft.day}
              today={today}
              preferredDays={preferredDays}
              onChange={(day) => pickDay({ day, slot: null })}
            />
            {upcoming.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-muted-foreground">They&apos;d like:</span>
                {upcoming.map((t) => (
                  <button
                    key={t.toISOString()}
                    type="button"
                    className="rounded-full border border-warning px-2 py-0.5 text-xs hover:bg-warning-wash focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                    onClick={() =>
                      pickDay({ day: dayIn(t, zone), slot: t.toISOString(), exact: false })
                    }
                  >
                    {formatDay(dayIn(t, zone))} · {formatClockIn(t, zone)}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="min-w-0 space-y-2">
            <div className="flex items-center gap-2">
              <p className="text-sm font-medium">
                {draft.day ? formatDay(draft.day) : 'Choose a day'}
              </p>
              <span aria-hidden="true" className="text-muted-foreground">
                ·
              </span>
              <NativeSelect
                id={`${id}-minutes`}
                size="sm"
                aria-label="Length"
                value={String(draft.minutes)}
                onChange={(e) => set({ minutes: Number(e.target.value) })}
              >
                {MINUTE_CHOICES.map((m) => (
                  <NativeSelectOption key={m} value={String(m)}>
                    {m} min
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </div>
            {draft.exact ? (
              <Field data-invalid={Boolean(errors.when)} className="gap-1.5">
                <FieldLabel htmlFor={`${id}-exact`}>Exact time</FieldLabel>
                <Input
                  id={`${id}-exact`}
                  type="time"
                  className="w-36"
                  value={draft.exactTime}
                  aria-invalid={Boolean(errors.when)}
                  aria-describedby={`${id}-when`}
                  onChange={(e) => set({ exactTime: e.target.value })}
                />
                <p className="text-xs text-muted-foreground">
                  For an exception. It still can&apos;t overlap another appointment with them.
                </p>
              </Field>
            ) : (
              <SlotGrid
                day={draft.day}
                availability={shown}
                isPending={slots.isPending}
                error={slots.error}
                onRetry={() => void slots.refetch()}
                value={draft.slot}
                onChange={(slot) => set({ slot })}
                zone={zone}
                preferred={upcoming}
                invalid={Boolean(errors.when)}
                describedBy={`${id}-when`}
                onNextDay={() => pickDay({ day: nextOpenDay(draft.day), slot: null })}
              />
            )}
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <Button
                type="button"
                variant="link"
                size="sm"
                className="h-auto px-0"
                onClick={() => set({ exact: !draft.exact })}
              >
                {draft.exact ? 'Back to the free times' : 'Other time'}
              </Button>
              {browserIsElsewhere(zone) && (
                <p className="text-xs text-muted-foreground">
                  Times are the clinic&apos;s, in {zoneCity(zone)}.
                </p>
              )}
            </div>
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
            </div>
          </div>
        </div>

        {failure !== null && (
          <div className="md:col-span-2">
            <ErrorState title="That didn't go through" error={failure} />
          </div>
        )}
      </div>

      {/* Always in view: what they'll see, and the button that books it. */}
      <div className="flex flex-col gap-3 border-t bg-popover px-5 py-3 sm:flex-row sm:items-center">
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
        <Button type="submit" size="lg" className="shrink-0" disabled={saving}>
          {saving ? 'Saving…' : submitLabel}
        </Button>
      </div>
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
  );
}
