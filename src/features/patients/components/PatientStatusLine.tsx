import { cn } from '@/lib/utils';
import { describeFlag, FLAG_GROUP_LABELS, type FlagGroup } from '../model/flags';
import { describeStatus, type PatientSummary } from '../model/patient';

const DOT_COLOURS: Record<FlagGroup | 'none', string> = {
  needs_review: 'bg-destructive',
  data_issue: 'bg-amber-500',
  stable: 'bg-emerald-500',
  none: 'bg-muted-foreground/40',
};

interface PatientStatusLineProps {
  patient: Pick<PatientSummary, 'flag' | 'status' | 'codeExpired'>;
}

/**
 * The patient's most important flag, with a coloured dot for its group.
 * Without a flag (today's Backend doesn't send them), it shows the enrollment status.
 */
export function PatientStatusLine({ patient }: PatientStatusLineProps) {
  const flag = patient.flag ? describeFlag(patient.flag) : undefined;
  const group = flag?.group ?? 'none';

  return (
    <span className="flex items-center gap-2 text-sm">
      <span aria-hidden="true" className={cn('size-2 shrink-0 rounded-full', DOT_COLOURS[group])} />
      <span>
        {flag && <span className="sr-only">{FLAG_GROUP_LABELS[flag.group]}: </span>}
        {flag?.text ?? describeStatus(patient)}
      </span>
    </span>
  );
}
