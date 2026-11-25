import { describe, expect, it } from 'vitest';
import { ApiError } from '@/api/errors';
import type { NewPatient } from '../model/enrollment';
import {
  getPatient,
  listPatients,
  registerPatient,
  replacePrescription,
  updatePatient,
} from './patientsApi';

const MARIA = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e01';
const DANIEL = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e02';
const WALTER = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e09';
const UNKNOWN = '00000000-0000-4000-8000-000000000000';
const CODE_FORMAT = /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/;

const newPatient: NewPatient = {
  fullName: 'Bahadur Washington',
  phone: '+1 555 0199',
  age: 67,
  sex: 'male',
  conditions: ['parkinsons'],
  monitoringDays: 30,
  affectedSide: null,
  dbs: null,
};

describe('getPatient', () => {
  it('returns the patient with their medicines, by name', async () => {
    const patient = await getPatient(DANIEL);

    expect(patient).toMatchObject({ fullName: 'Daniel Okafor', age: 61, sex: 'male' });
    expect(patient.prescription.map((m) => m.name)).toEqual(['Amantadine', 'Levodopa/Carbidopa']);
  });

  it('works out when monitoring ends from the enrollment date', async () => {
    const patient = await getPatient(MARIA);
    const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
    expect(patient.monitoringEndsAt?.getTime()).toBe(
      (patient.enrolledAt?.getTime() ?? 0) + thirtyDaysMs,
    );
  });

  it("gives the Backend's 404 for an unknown patient", async () => {
    const error = await getPatient(UNKNOWN).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 404, message: 'No patient with this ID.' });
  });

  it('rejects an id that is not a UUID, as FastAPI does', async () => {
    await expect(getPatient('not-an-id')).rejects.toMatchObject({ status: 422 });
  });
});

describe('registerPatient', () => {
  it('returns a one-time code valid for 72 hours', async () => {
    const before = Date.now();
    const code = await registerPatient(newPatient);

    expect(code.code).toMatch(CODE_FORMAT);
    expect(code.monitoringDays).toBe(30);
    const hoursValid = (code.expiresAt.getTime() - before) / 3_600_000;
    expect(hoursValid).toBeGreaterThan(71.9);
    expect(hoursValid).toBeLessThan(72.1);
  });

  it('adds them to the list as waiting to enroll, newest first', async () => {
    const { patientId } = await registerPatient(newPatient);

    const page = await listPatients();
    expect(page.patients[0]).toMatchObject({
      id: patientId,
      fullName: 'Bahadur Washington',
      status: 'pending',
      codeExpired: false,
    });
    await expect(getPatient(patientId)).resolves.toMatchObject({ prescription: [] });
  });

  it("refuses invalid details with the Backend's validation message", async () => {
    await expect(registerPatient({ ...newPatient, age: 130 })).rejects.toMatchObject({
      status: 422,
      message: 'Input should be less than or equal to 120',
    });
    await expect(registerPatient({ ...newPatient, phone: 'call me' })).rejects.toMatchObject({
      status: 422,
    });
    await expect(registerPatient({ ...newPatient, conditions: [] })).rejects.toMatchObject({
      status: 422,
    });
  });

  it('keeps the side and DBS when known, and not known otherwise', async () => {
    const known = await registerPatient({ ...newPatient, affectedSide: 'left', dbs: false });
    await expect(getPatient(known.patientId)).resolves.toMatchObject({
      affectedSide: 'left',
      dbs: false,
    });
    const unknown = await registerPatient(newPatient);
    await expect(getPatient(unknown.patientId)).resolves.toMatchObject({
      affectedSide: null,
      dbs: null,
    });
  });

  it('keeps each condition once, as the Backend does', async () => {
    const code = await registerPatient({ ...newPatient, conditions: ['parkinsons', 'parkinsons'] });
    expect(code.conditions).toEqual(['parkinsons']);
  });
});

describe('replacePrescription', () => {
  it('replaces the medicines, sorted by name with times in order', async () => {
    const medicines = await replacePrescription(MARIA, [
      { name: 'Rasagiline', dose: '1 mg', times: ['08:00'] },
      { name: 'Levodopa/Carbidopa', dose: '100/25 mg', times: ['16:00', '08:00', '08:00'] },
    ]);

    expect(medicines.map((m) => [m.name, m.times])).toEqual([
      ['Levodopa/Carbidopa', ['08:00', '16:00']],
      ['Rasagiline', ['08:00']],
    ]);
    expect(medicines.every((m) => typeof m.id === 'string' && m.id.length > 0)).toBe(true);
  });

  it('is saved, so the patient page shows the new list', async () => {
    await replacePrescription(MARIA, [{ name: 'Rasagiline', dose: '1 mg', times: ['08:00'] }]);

    const patient = await getPatient(MARIA);
    expect(patient.prescription.map((m) => m.name)).toEqual(['Rasagiline']);
  });

  it('stops every medicine with an empty list', async () => {
    await expect(replacePrescription(MARIA, [])).resolves.toEqual([]);
  });

  it('refuses a time that is not HH:MM, and an unknown patient', async () => {
    await expect(
      replacePrescription(MARIA, [{ name: 'Levodopa', dose: '100 mg', times: ['8am'] }]),
    ).rejects.toMatchObject({ status: 422 });
    await expect(replacePrescription(UNKNOWN, [])).rejects.toMatchObject({ status: 404 });
  });
});

describe('updatePatient', () => {
  it('changes only the fields given and returns the patient as they are now', async () => {
    const updated = await updatePatient(MARIA, { dbs: true, phone: '+1 555 0111' });

    expect(updated).toMatchObject({
      fullName: 'Maria Alvarez',
      phone: '+1 555 0111',
      affectedSide: 'right',
      dbs: true,
    });
    await expect(getPatient(MARIA)).resolves.toMatchObject({ dbs: true });
  });

  it('sets a side back to not known', async () => {
    await expect(updatePatient(MARIA, { affectedSide: null })).resolves.toMatchObject({
      affectedSide: null,
    });
  });

  it("won't change monitoring's length once ended, or end it before today", async () => {
    await expect(updatePatient(WALTER, { monitoringDays: 60 })).rejects.toMatchObject({
      status: 409,
    });
    await expect(updatePatient(MARIA, { monitoringDays: 1 })).rejects.toMatchObject({
      status: 422,
      message: expect.stringMatching(/^They're on day \d+ already/),
    });
  });

  it("gives the Backend's 404 for an unknown patient", async () => {
    await expect(updatePatient(UNKNOWN, { dbs: true })).rejects.toMatchObject({ status: 404 });
  });
});
