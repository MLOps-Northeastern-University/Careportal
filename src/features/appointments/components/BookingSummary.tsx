import { CalendarCheckIcon, MapPinIcon, VideoIcon } from 'lucide-react';
import { KIND_LABELS, type AppointmentKind } from '../model/appointments';
import { dayIn, formatClockIn, formatDay } from '../model/clinicTime';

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
 * What the patient will see on the Care tab of the CareLoop app, as the app's green
 * "Next appointment" card shows it. Updates as the form is filled in.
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
  return (
    <section
      aria-label="What the patient sees"
      aria-live="polite"
      className="rounded-2xl bg-primary p-4 text-primary-foreground shadow-sm"
    >
      <p className="flex items-center gap-1.5 text-xs font-medium tracking-wide uppercase opacity-85">
        <CalendarCheckIcon aria-hidden="true" className="size-3.5" />
        {patientFirstName ? `What ${patientFirstName} sees in CareLoop` : 'What the patient sees'}
      </p>
      <p className="mt-1 text-lg font-semibold">
        {start && end
          ? `${formatDay(dayIn(start, zone))} · ${formatClockIn(start, zone)}–${formatClockIn(end, zone)}`
          : 'Choose a time'}
      </p>
      <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-sm opacity-90">
        {kind === 'video' ? (
          <VideoIcon aria-hidden="true" className="size-3.5" />
        ) : (
          <MapPinIcon aria-hidden="true" className="size-3.5" />
        )}
        <span>
          {KIND_LABELS[kind]}
          {doctor ? ` with ${doctor}` : ''} · {where}
        </span>
      </p>
    </section>
  );
}
