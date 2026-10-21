import type { ReactNode } from 'react';
import { formatDate, formatDateTime, formatHours } from '@/lib/format';
import {
  CONCERN_LABELS,
  DYSKINESIA_LABELS,
  HOEHN_YAHR_STAGES,
  MEDICATION_STATE_LABELS,
  orthostaticDrop,
  RATING_WORDS,
  REFERRAL_LABELS,
  SCREENING_TOPICS,
  SETTING_LABELS,
  type BloodPressure,
  type SignedVisit,
} from '../model/visit';
import { WatchComparison } from './WatchComparison';

const bp = (reading: BloodPressure | null) =>
  reading ? `${reading.systolic}/${reading.diastolic}` : 'Not measured';
const orNot = <T,>(value: T | null, show: (v: T) => ReactNode, empty = 'Not recorded') =>
  value === null ? <span className="text-muted-foreground">{empty}</span> : show(value);

/** Everything recorded at one signed visit, grouped as on the form, with its note. */
export function VisitDetails({
  patientId,
  visit,
  now,
}: {
  patientId: string;
  visit: SignedVisit;
  now: Date;
}) {
  const drop = orthostaticDrop(visit.bpLying, visit.bpStanding);

  return (
    <div className="space-y-5">
      <WatchComparison patientId={patientId} visit={visit} />

      {visit.note && (
        <section className="space-y-1.5">
          <h4 className="text-sm font-semibold">Visit note</h4>
          <p className="text-sm whitespace-pre-line">{visit.note}</p>
        </section>
      )}

      <Group title="When and how">
        <Row label="Seen">{`${formatDateTime(visit.visitedAt, now)}, ${SETTING_LABELS[visit.setting].toLowerCase()}`}</Row>
        <Row label="During the exam">{MEDICATION_STATE_LABELS[visit.medicationState]}</Row>
        <Row label="Last dose">{orNot(visit.lastDoseAt, (d) => formatDateTime(d, now))}</Row>
      </Group>

      <Group title="Motor exam">
        <Row label="MDS-UPDRS Part III">{orNot(visit.updrsPart3Total, (v) => `${v} of 132`)}</Row>
        <Row label="Rest tremor (3.17)">
          {orNot(visit.restTremorScore, (v) => `${v} · ${RATING_WORDS[v]}`)}
        </Row>
        <Row label="Dyskinesia during the exam">
          {orNot(visit.dyskinesiaDuringExam, (v) => DYSKINESIA_LABELS[v])}
        </Row>
        <Row label="Hoehn and Yahr">
          {orNot(visit.hoehnYahr, (v) => HOEHN_YAHR_STAGES.find((s) => s.value === v)?.label ?? v)}
        </Row>
      </Group>

      <Group title="Motor complications">
        <Row label="OFF time">{orNot(visit.offHoursPerDay, (v) => `${formatHours(v)} a day`)}</Row>
        <Row label="Dyskinesia">
          {orNot(visit.dyskinesiaHoursPerDay, (v) => `${formatHours(v)} a day`)}
        </Row>
      </Group>

      <Group title="Falls and blood pressure">
        <Row label="Falls since last visit">
          {orNot(visit.fallsSinceLastVisit, (v) => v, 'Not asked')}
        </Row>
        <Row label="Freezing of gait">
          {orNot(visit.freezingOfGait, (v) => (v ? 'Yes' : 'No'), 'Not asked')}
        </Row>
        <Row label="Lying">{bp(visit.bpLying)}</Row>
        <Row label="Standing, 3 min">{bp(visit.bpStanding)}</Row>
        {drop && (
          <Row label="Drop on standing">
            <span className={drop.orthostatic ? 'text-warning' : undefined}>
              {drop.systolicDrop}/{drop.diastolicDrop}
              {drop.orthostatic && ' · orthostatic hypotension'}
            </span>
          </Row>
        )}
      </Group>

      <Group title="Asked about">
        {SCREENING_TOPICS.map((t) => (
          <Row key={t.key} label={t.label}>
            <span
              className={
                visit.screening[t.key] === 'concern' ? 'font-medium text-warning' : undefined
              }
            >
              {CONCERN_LABELS[visit.screening[t.key]]}
            </span>
          </Row>
        ))}
        <Row label="MoCA">{orNot(visit.mocaScore, (v) => `${v} of 30`, 'Not done')}</Row>
        <Row label="Exercise advice">{visit.exerciseAdvised ? 'Given' : 'Not given'}</Row>
        <Row label="Referrals">
          {visit.referrals.length
            ? visit.referrals.map((r) => REFERRAL_LABELS[r]).join(', ')
            : 'None'}
        </Row>
      </Group>

      <Group
        title="Plan"
        lead={
          <p className="whitespace-pre-wrap">
            {visit.plan || <span className="text-muted-foreground">No plan written.</span>}
          </p>
        }
      >
        <Row label="Next visit">
          {visit.nextVisitOn
            ? formatDate(new Date(`${visit.nextVisitOn}T12:00:00`), now)
            : 'Not booked'}
        </Row>
      </Group>

      <p className="text-xs text-muted-foreground">
        Started by {visit.startedByName}, {formatDateTime(visit.startedAt, now)} · signed by{' '}
        {visit.clinicianName}, {formatDateTime(visit.signedAt, now)}. Signed visits don&apos;t
        change: corrections go in a note.
      </p>
    </div>
  );
}

/** A titled group of label and value rows, with optional text above them. */
function Group({
  title,
  lead,
  children,
}: {
  title: string;
  lead?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="space-y-2">
      <h4 className="text-sm font-semibold">{title}</h4>
      {lead}
      <dl className="grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]">
        {children}
      </dl>
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd>{children}</dd>
    </>
  );
}
