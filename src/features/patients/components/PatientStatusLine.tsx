import { describeFlag, FLAG_GROUP_LABELS } from '../model/flags';
import { describeStatus, type PatientSummary } from '../model/patient';
import { FlagMark } from './FlagMark';

interface PatientStatusLineProps {
  patient: Pick<PatientSummary, 'flag' | 'status' | 'codeExpired'>;
}

/**
 * The patient's most important flag, with a mark for its group (see FlagMark).
 * Without a flag (today's Backend doesn't send them), it shows the enrollment status.
 */
export function PatientStatusLine({ patient }: PatientStatusLineProps) {
  const flag = patient.flag ? describeFlag(patient.flag) : undefined;
  const group = flag?.group ?? 'none';

  return (
    <span className="flex items-center gap-2 text-sm">
      <span className="flex w-3.5 justify-center">
        <FlagMark group={group} />
      </span>
      <span>
        {flag && <span className="sr-only">{FLAG_GROUP_LABELS[flag.group]}: </span>}
        {flag?.text ?? describeStatus(patient)}
      </span>
    </span>
  );
}
