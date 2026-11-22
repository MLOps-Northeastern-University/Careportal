import {
  Field,
  FieldDescription,
  FieldLabel,
  FieldLegend,
  FieldSet,
  FieldTitle,
} from '@/components/ui/field';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import {
  DBS_OPTIONS,
  SIDE_OPTIONS,
  type DbsChoice,
  type ParkinsonsDraft,
  type SideChoice,
} from '../model/parkinsonsDetails';

interface ParkinsonsFieldsProps {
  /** Keeps ids unique when the fields appear in more than one form. */
  idPrefix: string;
  value: ParkinsonsDraft;
  onChange: (change: Partial<ParkinsonsDraft>) => void;
}

/** The more affected side and deep brain stimulation, each with "Not known yet". */
export function ParkinsonsFields({ idPrefix, value, onChange }: ParkinsonsFieldsProps) {
  return (
    <>
      <Choice
        id={`${idPrefix}-affectedSide`}
        legend="More affected side"
        description="The watch goes on this wrist."
        options={SIDE_OPTIONS}
        value={value.affectedSide}
        onChange={(affectedSide) => onChange({ affectedSide: affectedSide as SideChoice })}
      />
      <Choice
        id={`${idPrefix}-dbs`}
        legend="Deep brain stimulation"
        options={DBS_OPTIONS}
        value={value.dbs}
        onChange={(dbs) => onChange({ dbs: dbs as DbsChoice })}
      />
    </>
  );
}

function Choice({
  id,
  legend,
  description,
  options,
  value,
  onChange,
}: {
  id: string;
  legend: string;
  description?: string;
  options: { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <FieldSet>
      <FieldLegend variant="label">{legend}</FieldLegend>
      {description && <FieldDescription>{description}</FieldDescription>}
      <RadioGroup className="grid gap-2 sm:grid-cols-3" value={value} onValueChange={onChange}>
        {options.map((option) => (
          <FieldLabel key={option.value} htmlFor={`${id}-${option.value}`}>
            <Field orientation="horizontal">
              <FieldTitle id={`${id}-${option.value}-label`} className="flex-1 font-normal">
                {option.label}
              </FieldTitle>
              <RadioGroupItem
                id={`${id}-${option.value}`}
                value={option.value}
                aria-labelledby={`${id}-${option.value}-label`}
              />
            </Field>
          </FieldLabel>
        ))}
      </RadioGroup>
    </FieldSet>
  );
}
