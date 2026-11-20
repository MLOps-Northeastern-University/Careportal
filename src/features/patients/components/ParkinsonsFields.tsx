import { Field, FieldLabel, FieldLegend, FieldSet, FieldTitle } from '@/components/ui/field';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { DBS_OPTIONS, SIDE_OPTIONS, type DbsChoice, type SideChoice } from '../model/parkinsons';

interface ParkinsonsFieldsProps {
  /** Starts every input's id, so two forms on one page don't clash. */
  idPrefix: string;
  affectedSide: SideChoice;
  dbs: DbsChoice;
  onChange: (change: { affectedSide?: SideChoice; dbs?: DbsChoice }) => void;
}

/** The side Parkinson's affects more, and DBS. Each can stay "Not known yet". */
export function ParkinsonsFields({ idPrefix, affectedSide, dbs, onChange }: ParkinsonsFieldsProps) {
  return (
    <>
      <Choices
        id={`${idPrefix}-affectedSide`}
        legend="Side Parkinson's affects more"
        options={SIDE_OPTIONS}
        value={affectedSide}
        onChange={(value) => onChange({ affectedSide: value })}
      />
      <Choices
        id={`${idPrefix}-dbs`}
        legend="Deep brain stimulation (DBS)"
        options={DBS_OPTIONS}
        value={dbs}
        onChange={(value) => onChange({ dbs: value })}
      />
    </>
  );
}

function Choices<T extends string>({
  id,
  legend,
  options,
  value,
  onChange,
}: {
  id: string;
  legend: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <FieldSet>
      <FieldLegend variant="label">{legend}</FieldLegend>
      <RadioGroup
        className="grid grid-cols-3 gap-2"
        value={value}
        onValueChange={(chosen) => onChange(chosen as T)}
      >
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
