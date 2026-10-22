import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldLegend,
  FieldSet,
  FieldTitle,
} from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { cn } from '@/lib/utils';

/** The props every text field gets from the form: its id and whether it has an error. */
export interface FieldProps {
  id: string;
  'aria-invalid': boolean;
}

export interface CardOption {
  value: string;
  label: string;
  description?: string;
  icon?: LucideIcon;
}

interface ChoiceCardsProps {
  legend: string;
  name: string;
  value: string;
  options: readonly CardOption[];
  error?: string;
  className?: string;
  onChange: (value: string) => void;
}

/** A choice of one, as cards big enough to hit first time, each with a line of help. */
export function ChoiceCards({
  legend,
  name,
  value,
  options,
  error,
  className,
  onChange,
}: ChoiceCardsProps) {
  return (
    <FieldSet data-invalid={Boolean(error)}>
      <FieldLegend variant="label">{legend}</FieldLegend>
      <RadioGroup
        value={value}
        aria-invalid={Boolean(error)}
        onValueChange={onChange}
        className={cn('grid gap-2 sm:grid-cols-2', className)}
      >
        {options.map(({ value: v, label, description, icon: Icon }) => (
          <FieldLabel key={v} htmlFor={`${name}-${v}`}>
            <Field orientation="horizontal">
              <FieldContent>
                <FieldTitle id={`${name}-${v}-label`}>
                  {Icon && <Icon aria-hidden="true" className="size-4 text-muted-foreground" />}
                  {label}
                </FieldTitle>
                {description && (
                  <FieldDescription id={`${name}-${v}-description`}>{description}</FieldDescription>
                )}
              </FieldContent>
              {/* Named by its title, not the whole card: a label around a button isn't read by every screen reader. */}
              <RadioGroupItem
                id={`${name}-${v}`}
                value={v}
                aria-labelledby={`${name}-${v}-label`}
                aria-describedby={description ? `${name}-${v}-description` : undefined}
                aria-invalid={Boolean(error)}
              />
            </Field>
          </FieldLabel>
        ))}
      </RadioGroup>
      <FieldError>{error}</FieldError>
    </FieldSet>
  );
}

interface SegmentedProps {
  legend: string;
  description?: ReactNode;
  value: string;
  options: readonly { value: string; label: string }[];
  size?: 'sm' | 'default';
  onChange: (value: string) => void;
}

/** A short choice of one, as joined buttons. Choosing the selected one again clears it. */
export function Segmented({
  legend,
  description,
  value,
  options,
  size = 'default',
  onChange,
}: SegmentedProps) {
  return (
    <FieldSet className="gap-2">
      <FieldLegend variant="label" className="mb-0">
        {legend}
      </FieldLegend>
      {description && <FieldDescription>{description}</FieldDescription>}
      <ToggleGroup
        type="single"
        variant="outline"
        size={size}
        aria-label={legend}
        className="flex-wrap"
        value={value}
        onValueChange={onChange}
      >
        {options.map((o) => (
          <ToggleGroupItem key={o.value} value={o.value} className="px-3">
            {o.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </FieldSet>
  );
}

interface NumberFieldProps {
  label: string;
  /** Shown inside the box after the number: "of 132", "h a day". */
  unit?: string;
  hint?: string;
  decimal?: boolean;
  field: FieldProps;
  value: string;
  error?: string;
  className?: string;
  onChange: (value: string) => void;
}

export function NumberField({
  label,
  unit,
  hint,
  decimal,
  field,
  value,
  error,
  className,
  onChange,
}: NumberFieldProps) {
  return (
    <Field data-invalid={Boolean(error)} className={className}>
      <FieldLabel htmlFor={field.id}>{label}</FieldLabel>
      <div className="relative">
        <Input
          {...field}
          inputMode={decimal ? 'decimal' : 'numeric'}
          autoComplete="off"
          value={value}
          className={cn('tabular-nums', unit && 'pr-20')}
          onChange={(e) => onChange(e.target.value)}
        />
        {unit && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground"
          >
            {unit}
          </span>
        )}
      </div>
      {hint && <FieldDescription>{hint}</FieldDescription>}
      <FieldError>{error}</FieldError>
    </Field>
  );
}

interface BloodPressureCardProps {
  legend: string;
  idBase: string;
  systolic: string;
  diastolic: string;
  error?: string;
  onChange: (systolic: string, diastolic: string) => void;
}

/** One reading, as "128 / 78 mmHg". */
export function BloodPressureCard({
  legend,
  idBase,
  systolic,
  diastolic,
  error,
  onChange,
}: BloodPressureCardProps) {
  const box = (id: string, label: string, value: string, set: (v: string) => void) => (
    <Field className="gap-1">
      <FieldLabel htmlFor={id} className="text-xs font-normal text-muted-foreground">
        {label}
      </FieldLabel>
      <Input
        id={id}
        inputMode="numeric"
        autoComplete="off"
        aria-invalid={Boolean(error)}
        value={value}
        className="h-10 text-center text-lg tabular-nums"
        onChange={(e) => set(e.target.value)}
      />
    </Field>
  );

  return (
    <FieldSet
      data-invalid={Boolean(error)}
      className="gap-3 rounded-lg border bg-background/60 p-4"
    >
      {/* Floated, so it sits inside the box rather than in its border. */}
      <FieldLegend variant="label" className="float-left mb-0 w-full">
        {legend}
      </FieldLegend>
      <div className="clear-both flex items-end gap-2">
        {box(`${idBase}-sys`, 'Systolic', systolic, (v) => onChange(v, diastolic))}
        <span aria-hidden="true" className="pb-2 text-lg text-muted-foreground">
          /
        </span>
        {box(`${idBase}-dia`, 'Diastolic', diastolic, (v) => onChange(systolic, v))}
        <span className="shrink-0 pb-2.5 text-sm text-muted-foreground">mmHg</span>
      </div>
      <FieldError>{error}</FieldError>
    </FieldSet>
  );
}
