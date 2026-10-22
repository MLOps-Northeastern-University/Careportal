import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { THRESHOLDS, type ThresholdErrors, type ThresholdsDraft } from '../model/carePlan';

interface ThresholdFieldsProps {
  /** Keeps ids unique when two forms are on one page. */
  idPrefix: string;
  draft: ThresholdsDraft;
  errors: ThresholdErrors;
  onChange: (draft: ThresholdsDraft) => void;
}

/** One input per alert threshold, from the THRESHOLDS registry. Used by care plans and clinic settings. */
export function ThresholdFields({ idPrefix, draft, errors, onChange }: ThresholdFieldsProps) {
  return (
    <div className="grid gap-6 sm:grid-cols-2">
      {THRESHOLDS.map((t) => {
        const id = `${idPrefix}-${t.key}`;
        return (
          <Field key={t.key} data-invalid={Boolean(errors[t.key])}>
            <FieldLabel htmlFor={id}>
              {t.label} ({t.unit === 'hours' ? 'hours' : '%'})
            </FieldLabel>
            <Input
              id={id}
              inputMode="decimal"
              autoComplete="off"
              value={draft[t.key]}
              aria-invalid={Boolean(errors[t.key])}
              aria-describedby={`${id}-hint`}
              onChange={(event) => onChange({ ...draft, [t.key]: event.target.value })}
            />
            <FieldDescription id={`${id}-hint`}>{t.hint}</FieldDescription>
            <FieldError>{errors[t.key]}</FieldError>
          </Field>
        );
      })}
    </div>
  );
}
