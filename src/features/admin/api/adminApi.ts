import { proposedBackend, unwrap } from '@/api/client';
import type { ProposedSchemas } from '@/api/schemas';
import type {
  AuditPage,
  AuditQuery,
  ClinicSettings,
  ClinicSettingsUpdate,
  ModelStatus,
  StaffAccount,
  StaffChange,
  StaffInvite,
} from '../model/admin';
import { AUDIT_PAGE_SIZE } from '../model/admin';

/*
 * The admin endpoints, proposed to the Backend (openapi/proposed.json). The only
 * code that knows these paths and shapes.
 */

const toDate = (iso: string) => new Date(iso);

function toStaff(account: ProposedSchemas['StaffAccount']): StaffAccount {
  return {
    uid: account.uid,
    email: account.email,
    displayName: account.display_name,
    role: account.role,
    disabled: account.disabled,
    createdAt: toDate(account.created_at),
    lastSignInAt: account.last_sign_in_at === null ? null : toDate(account.last_sign_in_at),
  };
}

function toModel(model: ProposedSchemas['ModelStatus']): ModelStatus {
  return {
    id: model.id,
    name: model.name,
    purpose: model.purpose,
    liveVersion: model.live_version,
    previousVersion: model.previous_version,
    availableVersions: model.available_versions,
    rollout: model.rollout && {
      version: model.rollout.version,
      trafficShare: model.rollout.traffic_share,
      startedAt: toDate(model.rollout.started_at),
      errorRate: model.rollout.error_rate,
    },
    health: model.health,
    errorRate: model.error_rate,
    drift: model.drift,
    evaluatedAt: toDate(model.evaluated_at),
  };
}

function toSettings(settings: ProposedSchemas['ClinicSettings']): ClinicSettings {
  const t = settings.default_alert_thresholds;
  return {
    clinicName: settings.clinic_name,
    defaultMonitoringDays: settings.default_monitoring_days,
    defaultAlertThresholds: {
      offHoursIncrease: t.off_hours_increase,
      dyskinesiaHours: t.dyskinesia_hours,
      missedDoseShare: t.missed_dose_share,
      lowWearShare: t.low_wear_share,
    },
    updatedAt: toDate(settings.updated_at),
    updatedBy: settings.updated_by,
  };
}

export async function listStaff(signal?: AbortSignal): Promise<StaffAccount[]> {
  const data = await unwrap(proposedBackend.GET('/v1/admin/staff', { signal }));
  return data.staff.map(toStaff);
}

export async function inviteStaff(invite: StaffInvite): Promise<StaffAccount> {
  const data = await unwrap(
    proposedBackend.POST('/v1/admin/staff', {
      body: { email: invite.email, display_name: invite.displayName, role: invite.role },
    }),
  );
  return toStaff(data);
}

export async function updateStaff(uid: string, change: StaffChange): Promise<StaffAccount> {
  const data = await unwrap(
    proposedBackend.PATCH('/v1/admin/staff/{uid}', { params: { path: { uid } }, body: change }),
  );
  return toStaff(data);
}

export async function listAudit(query: AuditQuery, signal?: AbortSignal): Promise<AuditPage> {
  const actor = query.actor?.trim();
  const patientId = query.patientId?.trim();
  const data = await unwrap(
    proposedBackend.GET('/v1/admin/audit', {
      params: {
        query: {
          action: query.action,
          actor: actor || undefined,
          patient_id: patientId || undefined,
          limit: AUDIT_PAGE_SIZE,
          offset: query.offset ?? 0,
        },
      },
      signal,
    }),
  );
  return {
    total: data.total,
    entries: data.entries.map((e) => ({
      id: e.id,
      at: toDate(e.at),
      actorEmail: e.actor_email,
      actorName: e.actor_name,
      action: e.action,
      patientId: e.patient_id,
      detail: e.detail,
    })),
  };
}

export async function listModels(signal?: AbortSignal): Promise<ModelStatus[]> {
  const data = await unwrap(proposedBackend.GET('/v1/admin/models', { signal }));
  return data.models.map(toModel);
}

export async function rolloutModel(
  modelId: string,
  version: string,
  trafficShare: number,
): Promise<ModelStatus> {
  const data = await unwrap(
    proposedBackend.POST('/v1/admin/models/{model_id}/rollout', {
      params: { path: { model_id: modelId } },
      body: { version, traffic_share: trafficShare },
    }),
  );
  return toModel(data);
}

export async function rollbackModel(modelId: string): Promise<ModelStatus> {
  const data = await unwrap(
    proposedBackend.POST('/v1/admin/models/{model_id}/rollback', {
      params: { path: { model_id: modelId } },
    }),
  );
  return toModel(data);
}

export async function getSettings(signal?: AbortSignal): Promise<ClinicSettings> {
  return toSettings(await unwrap(proposedBackend.GET('/v1/admin/settings', { signal })));
}

export async function replaceSettings(update: ClinicSettingsUpdate): Promise<ClinicSettings> {
  const t = update.defaultAlertThresholds;
  const data = await unwrap(
    proposedBackend.PUT('/v1/admin/settings', {
      body: {
        clinic_name: update.clinicName,
        default_monitoring_days: update.defaultMonitoringDays,
        default_alert_thresholds: {
          off_hours_increase: t.offHoursIncrease,
          dyskinesia_hours: t.dyskinesiaHours,
          missed_dose_share: t.missedDoseShare,
          low_wear_share: t.lowWearShare,
        },
      },
    }),
  );
  return toSettings(data);
}
