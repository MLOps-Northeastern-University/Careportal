import { http, HttpResponse } from 'msw/http';
import type { ProposedSchemas } from '@/api/schemas';
import { requireAdmin } from '@/mocks/auth';
import { fakeAccountsDb, type FakeAccount } from '@/mocks/fakeAccounts';
import { fakeAudit } from '@/mocks/fakeAudit';
import { fakeClinic } from '@/mocks/fakeClinic';
import { apiError, apiUrl, fakeLatency } from '@/mocks/http';
import { IssueList, readJson, validationFailed } from '@/mocks/validation';
import { fakeModels } from './fakeModels';

/* The fake admin endpoints, as proposed in openapi/proposed.json. Admins only. */

const HOSPITAL_DOMAIN = '@mednova-hospital.org';
const ROLES = ['nurse', 'doctor', 'admin'] as const;
const THRESHOLD_RANGES = {
  off_hours_increase: { min: 0.25, max: 6 },
  dyskinesia_hours: { min: 0.25, max: 12 },
  missed_dose_share: { min: 0.05, max: 1 },
  low_wear_share: { min: 0.1, max: 1 },
} as const;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function toStaffAccount(account: FakeAccount): ProposedSchemas['StaffAccount'] {
  return {
    uid: account.uid,
    email: account.email,
    display_name: account.displayName,
    role: account.role,
    disabled: account.disabled,
    created_at: account.createdAt,
    last_sign_in_at: account.lastSignInAt,
  };
}

const activeAdmins = () =>
  fakeAccountsDb.all().filter((a) => a.role === 'admin' && !a.disabled).length;

const listStaff = http.get(apiUrl('/v1/admin/staff'), async ({ request }) => {
  await fakeLatency();
  const admin = requireAdmin(request);
  if (admin instanceof Response) return admin;
  const staff = [...fakeAccountsDb.all()]
    .sort((a, b) => a.displayName.localeCompare(b.displayName))
    .map(toStaffAccount);
  return HttpResponse.json({ staff } satisfies ProposedSchemas['StaffList']);
});

const inviteStaff = http.post(apiUrl('/v1/admin/staff'), async ({ request }) => {
  await fakeLatency();
  const admin = requireAdmin(request);
  if (admin instanceof Response) return admin;

  const body = (await readJson(request)) as Record<string, unknown> | undefined;
  const check = new IssueList();
  if (check.string(body?.email, ['email'], { min: 3, max: 254 })) {
    if (!String(body?.email).toLowerCase().endsWith(HOSPITAL_DOMAIN)) {
      return validationFailed([
        {
          type: 'value_error',
          loc: ['body', 'email'],
          msg: 'Value error, use a hospital email address',
        },
      ]);
    }
  }
  check.string(body?.display_name, ['display_name'], { min: 1, max: 100 });
  check.oneOf(body?.role, ['role'], ROLES);
  if (check.issues.length > 0) return validationFailed(check.issues);

  const invite = body as ProposedSchemas['StaffInvite'];
  const email = invite.email.toLowerCase();
  if (fakeAccountsDb.byEmail(email))
    return apiError(409, 'An account with this email already exists.');

  const account: FakeAccount = {
    uid: `fake-staff-${crypto.randomUUID().slice(0, 8)}`,
    email,
    displayName: invite.display_name,
    role: invite.role,
    disabled: false,
    createdAt: new Date().toISOString(),
    lastSignInAt: null,
  };
  fakeAccountsDb.add(account);
  fakeAudit.record(admin, 'staff.invited', { detail: `${email} as ${invite.role}` });
  return HttpResponse.json(toStaffAccount(account), { status: 201 });
});

const updateStaff = http.patch<{ uid: string }>(
  apiUrl('/v1/admin/staff/:uid'),
  async ({ params, request }) => {
    await fakeLatency();
    const admin = requireAdmin(request);
    if (admin instanceof Response) return admin;

    const body = await readJson(request);
    const check = new IssueList();
    if (!check.object(body, []) || Object.keys(body).length === 0) {
      return validationFailed([
        {
          type: 'too_short',
          loc: ['body'],
          msg: 'Dictionary should have at least 1 item after validation, not 0',
        },
      ]);
    }
    if ('role' in body && body.role !== null) check.oneOf(body.role, ['role'], ROLES);
    if ('disabled' in body && typeof body.disabled !== 'boolean') {
      return validationFailed([
        { type: 'bool_type', loc: ['body', 'disabled'], msg: 'Input should be a valid boolean' },
      ]);
    }
    if (check.issues.length > 0) return validationFailed(check.issues);

    const account = fakeAccountsDb.byUid(params.uid);
    if (!account) return apiError(404, 'No such account.');
    if (account.uid === admin.uid) {
      return apiError(409, "You can't change your own access. Ask another admin.");
    }
    const change = body as ProposedSchemas['StaffUpdate'];
    const losesAdmin =
      account.role === 'admin' &&
      !account.disabled &&
      (('role' in change && change.role !== 'admin') || change.disabled === true);
    if (losesAdmin && activeAdmins() <= 1) return apiError(409, 'Keep at least one active admin.');

    const updated = fakeAccountsDb.update(account.uid, {
      ...('role' in change ? { role: change.role ?? null } : {}),
      ...(change.disabled === undefined ? {} : { disabled: change.disabled }),
    });
    const detail =
      'role' in change
        ? `${account.email}: role ${account.role ?? 'none'} → ${change.role ?? 'none'}`
        : `${account.email}: turned ${change.disabled ? 'off' : 'on'}`;
    fakeAudit.record(admin, 'staff.updated', { detail });
    return HttpResponse.json(toStaffAccount(updated ?? account));
  },
);

const listAudit = http.get(apiUrl('/v1/admin/audit'), async ({ request }) => {
  await fakeLatency();
  const admin = requireAdmin(request);
  if (admin instanceof Response) return admin;

  const params = new URL(request.url).searchParams;
  const limit = Number(params.get('limit') ?? 25);
  const offset = Number(params.get('offset') ?? 0);
  const patientId = params.get('patient_id');
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    return validationFailed([
      { type: 'value_error', loc: ['query', 'limit'], msg: 'Input should be between 1 and 100' },
    ]);
  }
  if (!Number.isInteger(offset) || offset < 0) {
    return validationFailed([
      { type: 'value_error', loc: ['query', 'offset'], msg: 'Input should be 0 or more' },
    ]);
  }
  if (patientId !== null && !UUID_PATTERN.test(patientId)) {
    return validationFailed([
      { type: 'uuid_parsing', loc: ['query', 'patient_id'], msg: 'Input should be a valid UUID' },
    ]);
  }
  const action = params.get('action');
  const actor = params.get('actor')?.toLowerCase();

  const matching = fakeAudit
    .all()
    .filter(
      (e) =>
        (!action || e.action === action) &&
        (!actor || e.actor_email.includes(actor)) &&
        (!patientId || e.patient_id === patientId),
    );
  const page: ProposedSchemas['AuditPage'] = {
    total: matching.length,
    entries: matching.slice(offset, offset + limit),
  };
  return HttpResponse.json(page);
});

const listModels = http.get(apiUrl('/v1/admin/models'), async ({ request }) => {
  await fakeLatency();
  const admin = requireAdmin(request);
  if (admin instanceof Response) return admin;
  return HttpResponse.json({
    models: [...fakeModels.all()],
  } satisfies ProposedSchemas['ModelList']);
});

const rolloutModel = http.post<{ modelId: string }>(
  apiUrl('/v1/admin/models/:modelId/rollout'),
  async ({ params, request }) => {
    await fakeLatency();
    const admin = requireAdmin(request);
    if (admin instanceof Response) return admin;

    const body = (await readJson(request)) as Record<string, unknown> | undefined;
    const check = new IssueList();
    check.string(body?.version, ['version'], { min: 1, max: 50 });
    check.number(body?.traffic_share, ['traffic_share'], { min: 0.01, max: 1 });
    if (check.issues.length > 0) return validationFailed(check.issues);
    const { version, traffic_share: share } = body as ProposedSchemas['RolloutRequest'];

    const model = fakeModels.find(params.modelId);
    if (!model) return apiError(404, 'No such model.');
    if (!model.available_versions.includes(version) || version === model.live_version) {
      return apiError(404, `No version ${version} to roll out.`);
    }
    if (model.rollout && model.rollout.version !== version) {
      return apiError(409, `Version ${model.rollout.version} is already rolling out.`);
    }

    const saved = fakeModels.save(
      share >= 1
        ? { ...model, live_version: version, previous_version: model.live_version, rollout: null }
        : {
            ...model,
            rollout: {
              version,
              traffic_share: share,
              started_at: model.rollout?.started_at ?? new Date().toISOString(),
              error_rate: model.rollout?.error_rate ?? null,
            },
          },
    );
    fakeAudit.record(admin, 'model.rollout', {
      detail:
        share >= 1
          ? `${model.id} ${version} made live`
          : `${model.id} ${version} at ${Math.round(share * 100)}%`,
    });
    return HttpResponse.json(saved);
  },
);

const rollbackModel = http.post<{ modelId: string }>(
  apiUrl('/v1/admin/models/:modelId/rollback'),
  async ({ params, request }) => {
    await fakeLatency();
    const admin = requireAdmin(request);
    if (admin instanceof Response) return admin;

    const model = fakeModels.find(params.modelId);
    if (!model) return apiError(404, 'No such model.');
    let saved: ProposedSchemas['ModelStatus'];
    let detail: string;
    if (model.rollout) {
      saved = fakeModels.save({ ...model, rollout: null });
      detail = `${model.id} ${model.rollout.version} rollout stopped`;
    } else if (model.previous_version) {
      saved = fakeModels.save({
        ...model,
        live_version: model.previous_version,
        previous_version: null,
      });
      detail = `${model.id} back to ${model.previous_version}`;
    } else {
      return apiError(409, 'Nothing to roll back to.');
    }
    fakeAudit.record(admin, 'model.rollback', { detail });
    return HttpResponse.json(saved);
  },
);

const getSettings = http.get(apiUrl('/v1/admin/settings'), async ({ request }) => {
  await fakeLatency();
  const admin = requireAdmin(request);
  if (admin instanceof Response) return admin;
  return HttpResponse.json(fakeClinic.get());
});

const replaceSettings = http.put(apiUrl('/v1/admin/settings'), async ({ request }) => {
  await fakeLatency();
  const admin = requireAdmin(request);
  if (admin instanceof Response) return admin;

  const body = (await readJson(request)) as Record<string, unknown> | undefined;
  const check = new IssueList();
  check.string(body?.clinic_name, ['clinic_name'], { min: 1, max: 100 });
  check.integer(body?.default_monitoring_days, ['default_monitoring_days'], { min: 1, max: 90 });
  if (check.object(body?.default_alert_thresholds, ['default_alert_thresholds'])) {
    const thresholds = body.default_alert_thresholds as Record<string, unknown>;
    for (const [key, range] of Object.entries(THRESHOLD_RANGES)) {
      check.number(thresholds[key], ['default_alert_thresholds', key], range);
    }
  }
  if (check.issues.length > 0) return validationFailed(check.issues);

  const update = body as ProposedSchemas['ClinicSettingsUpdate'];
  const saved = fakeClinic.replace({
    ...update,
    updated_at: new Date().toISOString(),
    updated_by: admin.displayName,
  });
  fakeAudit.record(admin, 'settings.replaced', {
    detail: `Default monitoring days: ${update.default_monitoring_days}`,
  });
  return HttpResponse.json(saved);
});

export const adminHandlers = [
  listStaff,
  inviteStaff,
  updateStaff,
  listAudit,
  listModels,
  rolloutModel,
  rollbackModel,
  getSettings,
  replaceSettings,
];
export const resetAdminData = () => fakeModels.reset();
