import { useState, type FormEvent } from 'react';
import { ErrorState } from '@/components/states/ErrorState';
import { LoadingState } from '@/components/states/LoadingState';
import { Button } from '@/components/ui/button';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { ThresholdFields, thresholdsDraft } from '@/features/patients';
import { userFacingMessage } from '@/lib/errors';
import { formatDate } from '@/lib/format';
import { showErrorsAndFocus } from '@/lib/forms';
import { useReplaceSettings, useSettings } from '../api/queries';
import {
  checkSettings,
  type ClinicSettings,
  type SettingsDraft,
  type SettingsErrors,
} from '../model/admin';

/** The clinic's name and the defaults new patients start with. */
export function SettingsForm({ now }: { now: Date }) {
  const { data: settings, error, isPending, refetch } = useSettings();

  if (isPending) return <LoadingState label="Loading settings…" />;
  if (!settings) {
    return (
      <ErrorState
        title="Couldn't load settings"
        message={userFacingMessage(error)}
        onRetry={() => void refetch()}
      />
    );
  }
  // Keyed by save time, so the form restarts from what was saved.
  return <Form key={settings.updatedAt.getTime()} settings={settings} now={now} />;
}

function Form({ settings, now }: { settings: ClinicSettings; now: Date }) {
  const [draft, setDraft] = useState<SettingsDraft>(() => ({
    clinicName: settings.clinicName,
    defaultMonitoringDays: String(settings.defaultMonitoringDays),
    thresholds: thresholdsDraft(settings.defaultAlertThresholds),
  }));
  const [errors, setErrors] = useState<SettingsErrors>({});
  const replace = useReplaceSettings();

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const check = checkSettings(draft);
    if (!check.ok) {
      showErrorsAndFocus(event.currentTarget, () => setErrors(check.errors));
      return;
    }
    setErrors({});
    replace.mutate(check.update);
  };

  return (
    <form noValidate onSubmit={submit} className="max-w-2xl">
      <FieldGroup>
        <div className="grid gap-6 sm:grid-cols-2">
          <Field data-invalid={Boolean(errors.clinicName)}>
            <FieldLabel htmlFor="settings-name">Clinic name</FieldLabel>
            <Input
              id="settings-name"
              autoComplete="off"
              value={draft.clinicName}
              aria-invalid={Boolean(errors.clinicName)}
              onChange={(event) => setDraft((d) => ({ ...d, clinicName: event.target.value }))}
            />
            <FieldError>{errors.clinicName}</FieldError>
          </Field>
          <Field data-invalid={Boolean(errors.defaultMonitoringDays)}>
            <FieldLabel htmlFor="settings-days">Default monitoring days</FieldLabel>
            <Input
              id="settings-days"
              inputMode="numeric"
              autoComplete="off"
              value={draft.defaultMonitoringDays}
              aria-invalid={Boolean(errors.defaultMonitoringDays)}
              aria-describedby="settings-days-hint"
              onChange={(event) =>
                setDraft((d) => ({ ...d, defaultMonitoringDays: event.target.value }))
              }
            />
            <FieldDescription id="settings-days-hint">
              For new patients. Staff can change it for each one.
            </FieldDescription>
            <FieldError>{errors.defaultMonitoringDays}</FieldError>
          </Field>
        </div>

        <FieldSet>
          <FieldLegend variant="label">Default alerts: flag for review when</FieldLegend>
          <FieldDescription>
            Apply to every patient whose care plan uses the clinic&apos;s defaults.
          </FieldDescription>
          <ThresholdFields
            idPrefix="settings-threshold"
            draft={draft.thresholds}
            errors={errors}
            onChange={(thresholds) => setDraft((d) => ({ ...d, thresholds }))}
          />
        </FieldSet>

        {replace.isError && (
          <ErrorState title="Couldn't save settings" message={userFacingMessage(replace.error)} />
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={replace.isPending}>
            {replace.isPending ? 'Saving…' : 'Save settings'}
          </Button>
          <p aria-live="polite" className="text-sm text-muted-foreground">
            Last changed by {settings.updatedBy}, {formatDate(settings.updatedAt, now)}.
          </p>
        </div>
      </FieldGroup>
    </form>
  );
}
