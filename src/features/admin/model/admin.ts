import { isHospitalEmail, type StaffRole } from '@/features/auth';
import { checkThresholds, type AlertThresholds, type ThresholdsDraft } from '@/features/patients';

/*
 * The admin area's types and rules: staff accounts, the audit log, models and
 * the clinic's settings. Screens use these, never the Backend's shapes.
 */

// ---- Staff -------------------------------------------------------------------------

export interface StaffAccount {
  uid: string;
  email: string;
  displayName: string;
  role: StaffRole | null;
  disabled: boolean;
  createdAt: Date;
  lastSignInAt: Date | null;
}

export interface StaffInvite {
  email: string;
  displayName: string;
  role: StaffRole;
}

export type StaffChange = { role: StaffRole | null } | { disabled: boolean };

export const ROLE_CHOICES: { value: StaffRole | 'none'; label: string }[] = [
  { value: 'none', label: 'No access' },
  { value: 'nurse', label: 'Nurse' },
  { value: 'doctor', label: 'Doctor' },
  { value: 'admin', label: 'Admin' },
];

export interface InviteDraft {
  email: string;
  displayName: string;
  role: StaffRole | '';
}

export type InviteErrors = Partial<Record<keyof InviteDraft, string>>;

const NAME_MAX = 100;

export function checkInvite(
  draft: InviteDraft,
): { ok: true; invite: StaffInvite } | { ok: false; errors: InviteErrors } {
  const errors: InviteErrors = {};
  const email = draft.email.trim().toLowerCase();
  const displayName = draft.displayName.trim();

  if (!isHospitalEmail(email)) errors.email = 'Use their hospital email address.';
  if (!displayName) errors.displayName = 'Enter their name as colleagues know it.';
  else if (displayName.length > NAME_MAX)
    errors.displayName = `Use at most ${NAME_MAX} characters.`;
  if (draft.role === '') errors.role = 'Choose a role.';

  if (Object.keys(errors).length > 0 || draft.role === '') return { ok: false, errors };
  return { ok: true, invite: { email, displayName, role: draft.role } };
}

// ---- Audit log ---------------------------------------------------------------------

export type AuditAction =
  | 'signed_in'
  | 'patient.viewed'
  | 'patient.registered'
  | 'patient.updated'
  | 'patient.archived'
  | 'patient.restored'
  | 'patient.deleted'
  | 'prescription.replaced'
  | 'care_plan.replaced'
  | 'monitoring.ended'
  | 'message.sent'
  | 'check_in.requested'
  | 'staff.invited'
  | 'staff.updated'
  | 'model.rollout'
  | 'model.rollback'
  | 'settings.replaced'
  | 'visit.started'
  | 'visit.signed'
  | 'visit.discarded'
  | 'note.signed'
  | 'note.addendum'
  | 'assistant.asked'
  | 'alert.reviewed'
  | 'request.answered'
  | 'enrollment.code_reissued'
  | 'system_alert.acknowledged';

/** Every action, as admins read it. Unknown ones (added by the Backend later) show their id. */
export const AUDIT_ACTION_LABELS: Record<AuditAction, string> = {
  signed_in: 'Signed in',
  'patient.viewed': 'Opened a patient',
  'patient.registered': 'Registered a patient',
  'patient.updated': "Changed a patient's details",
  'patient.archived': 'Archived a patient',
  'patient.restored': 'Restored a patient',
  'patient.deleted': 'Deleted a patient for good',
  'prescription.replaced': 'Changed medicines',
  'care_plan.replaced': 'Changed a care plan',
  'monitoring.ended': 'Ended monitoring',
  'message.sent': 'Sent a message',
  'check_in.requested': 'Asked for a check-in',
  'staff.invited': 'Invited staff',
  'staff.updated': 'Changed staff access',
  'model.rollout': 'Rolled out a model',
  'model.rollback': 'Rolled back a model',
  'settings.replaced': 'Changed clinic settings',
  'visit.started': 'Started a visit',
  'visit.signed': 'Signed a visit',
  'visit.discarded': 'Discarded a visit',
  'note.signed': 'Signed a note',
  'note.addendum': 'Added to a note',
  'assistant.asked': 'Asked the assistant about a patient',
  'alert.reviewed': 'Reviewed an alert',
  'request.answered': "Answered a patient's request",
  'enrollment.code_reissued': 'Gave a patient a new code',
  'system_alert.acknowledged': 'Acknowledged a system alert',
};

export function describeAction(action: string): string {
  return Object.hasOwn(AUDIT_ACTION_LABELS, action)
    ? AUDIT_ACTION_LABELS[action as AuditAction]
    : action;
}

export interface AuditEntry {
  id: string;
  at: Date;
  actorEmail: string;
  actorName: string;
  action: string;
  patientId: string | null;
  detail: string | null;
}

export interface AuditQuery {
  action?: AuditAction;
  /** Part of an email. */
  actor?: string;
  patientId?: string;
  offset?: number;
}

export interface AuditPage {
  total: number;
  entries: AuditEntry[];
}

export const AUDIT_PAGE_SIZE = 25;

// ---- Models ------------------------------------------------------------------------

export type ModelHealth = 'healthy' | 'degraded' | 'failing';
export type ModelDrift = 'none' | 'watch' | 'drifting';

export interface ModelRollout {
  version: string;
  /** 0–1, below 1. */
  trafficShare: number;
  startedAt: Date;
  errorRate: number | null;
}

export interface ModelStatus {
  id: string;
  name: string;
  purpose: string;
  liveVersion: string;
  previousVersion: string | null;
  availableVersions: string[];
  rollout: ModelRollout | null;
  health: ModelHealth;
  errorRate: number;
  drift: ModelDrift;
  evaluatedAt: Date;
}

export const HEALTH_LABELS: Record<ModelHealth, string> = {
  healthy: 'Healthy',
  degraded: 'Degraded',
  failing: 'Failing',
};

export const DRIFT_LABELS: Record<ModelDrift, string> = {
  none: 'Inputs look like training data',
  watch: 'Inputs shifting: watch',
  drifting: 'Inputs have drifted: retrain',
};

/** A rollout widens in these steps: a little traffic, half, then all of it (live). */
export const ROLLOUT_STEPS = [0.1, 0.5, 1] as const;

/** The next share of traffic for a rollout, or 1 to make it live. */
export function nextRolloutStep(share: number): number {
  return ROLLOUT_STEPS.find((step) => step > share + 1e-9) ?? 1;
}

/**
 * Versions that can be rolled out: those registered after the live one (the list
 * is newest first). Going back to an older one is a rollback, not a rollout.
 */
export function rolloutCandidates(model: Pick<ModelStatus, 'availableVersions' | 'liveVersion'>) {
  const live = model.availableVersions.indexOf(model.liveVersion);
  return live === -1 ? [] : model.availableVersions.slice(0, live);
}

// ---- Clinic settings ---------------------------------------------------------------

export interface ClinicSettings {
  clinicName: string;
  defaultMonitoringDays: number;
  defaultAlertThresholds: AlertThresholds;
  updatedAt: Date;
  updatedBy: string;
}

export type ClinicSettingsUpdate = Pick<
  ClinicSettings,
  'clinicName' | 'defaultMonitoringDays' | 'defaultAlertThresholds'
>;

export interface SettingsDraft {
  clinicName: string;
  defaultMonitoringDays: string;
  thresholds: ThresholdsDraft;
}

export type SettingsErrors = Partial<
  Record<'clinicName' | 'defaultMonitoringDays' | keyof AlertThresholds, string>
>;

const CLINIC_NAME_MAX = 100;

export function checkSettings(
  draft: SettingsDraft,
): { ok: true; update: ClinicSettingsUpdate } | { ok: false; errors: SettingsErrors } {
  const thresholds = checkThresholds(draft.thresholds);
  const errors: SettingsErrors = thresholds.ok ? {} : { ...thresholds.errors };
  const clinicName = draft.clinicName.trim();
  if (!clinicName) errors.clinicName = "Enter the clinic's name.";
  else if (clinicName.length > CLINIC_NAME_MAX)
    errors.clinicName = `Use at most ${CLINIC_NAME_MAX} characters.`;

  const days = Number(draft.defaultMonitoringDays.trim());
  const daysOk = /^\d+$/.test(draft.defaultMonitoringDays.trim()) && days >= 1 && days <= 90;
  if (!daysOk) errors.defaultMonitoringDays = 'Enter 1 to 90 days.';

  if (!thresholds.ok || Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    update: {
      clinicName,
      defaultMonitoringDays: days,
      defaultAlertThresholds: thresholds.thresholds,
    },
  };
}
