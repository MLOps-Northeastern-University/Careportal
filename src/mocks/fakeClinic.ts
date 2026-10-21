import type { ProposedSchemas } from '@/api/schemas';

/*
 * The clinic's settings, faked: name, monitoring defaults and the alert
 * thresholds every patient starts with. Admins change them in the admin area.
 */

export interface FakeClinicSettings {
  clinic_name: string;
  default_monitoring_days: number;
  default_alert_thresholds: ProposedSchemas['AlertThresholds'];
  updated_at: string;
  updated_by: string;
}

function seed(): FakeClinicSettings {
  return {
    clinic_name: 'Movement Disorders Clinic',
    default_monitoring_days: 30,
    default_alert_thresholds: {
      off_hours_increase: 1,
      dyskinesia_hours: 2,
      missed_dose_share: 0.2,
      low_wear_share: 0.6,
    },
    updated_at: '2026-08-01T10:30:00Z',
    updated_by: 'Alex Morgan',
  };
}

let settings = seed();

export const fakeClinic = {
  get: (): FakeClinicSettings => settings,
  replace(next: FakeClinicSettings): FakeClinicSettings {
    settings = next;
    return settings;
  },
  reset(): void {
    settings = seed();
  },
};
