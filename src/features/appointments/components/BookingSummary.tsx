import { CalendarCheckIcon } from 'lucide-react';
import { KIND_LABELS, type AppointmentKind } from '../model/appointments';
import { dayIn, formatDay, formatRange } from '../model/clinicTime';

interface BookingSummaryProps {
  start: Date | null;
  minutes: number;
  kind: AppointmentKind;
  doctor: string;
  location: string;
  videoUrl: string;
  zone: string;
  /** "Maria": whose app it shows in. */
  patientFirstName: string | null;
}

/**
 * What the patient will see on the Care tab of the CareLoop app, in the app's green, as
 * one line beside the Book button. Updates as the form is filled in.
 */
export function BookingSummary({
  start,
  minutes,
  kind,
  doctor,
  location,
  videoUrl,
  zone,
  patientFirstName,
}: BookingSummaryProps) {
  const end = start ? new Date(start.getTime() + minutes * 60_000) : null;
  const where =
    kind === 'video'
      ? videoUrl.trim()
        ? 'They join from the Care tab'
        : 'Add the video link'
      : location.trim() || 'At the clinic';
  const when =
    start && end
      ? `${formatDay(dayIn(start, zone))} · ${formatRange(start, end, zone)}`
      : 'Choose a time';
  return (
    <section
      aria-label="What the patient sees"
      aria-live="polite"
      className="min-w-0 flex-1 rounded-xl bg-primary px-3.5 py-2 text-primary-foreground"
    >
      <p className="flex items-center gap-1.5 text-[0.7rem] font-medium tracking-wide uppercase opacity-85">
        <CalendarCheckIcon aria-hidden="true" className="size-3" />
        {patientFirstName ? `What ${patientFirstName} sees in CareLoop` : 'What the patient sees'}
      </p>
      <p className="truncate text-sm font-medium">
        {when} · {KIND_LABELS[kind]}
        {doctor ? ` with ${doctor}` : ''} · {where}
      </p>
    </section>
  );
}
