import { beforeEach, describe, expect, it } from 'vitest';
import { setAccessTokenSource } from '@/api/accessToken';
import { fakeIdToken } from '@/mocks/fakeAccounts';
import { fakeVisitsDb } from '../mocks/fakeVisits';
import { checkVisit, emptyVisit } from '../model/visitForm';
import {
  addAddendum,
  createNote,
  deleteNote,
  discardVisit,
  listNotes,
  listVisits,
  signVisit,
  startVisit,
  updateNote,
  updateVisit,
} from './visitsApi';

const MARIA = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e01';
const signInAs = (uid: string) => setAccessTokenSource(() => Promise.resolve(fakeIdToken(uid)));

beforeEach(() => {
  fakeVisitsDb.reset();
  signInAs('fake-staff-doctor');
});

async function noteWhere(match: (n: Awaited<ReturnType<typeof listNotes>>[number]) => boolean) {
  const note = (await listNotes(MARIA)).find(match);
  if (!note) throw new Error('No such seeded note');
  return note;
}

describe('the fake visits API', () => {
  it('lists visits newest first, mapped to the portal types', async () => {
    const visits = await listVisits(MARIA);
    expect(visits.map((v) => v.updrsPart3Total)).toEqual([32, 24]);
    expect(visits[0]).toMatchObject({
      medicationState: 'off',
      bpLying: { systolic: 128, diastolic: 78 },
      clinicianName: 'Dr Elena Ruiz',
    });
    expect(visits[0]?.visitedAt).toBeInstanceOf(Date);
  });

  it('keeps a draft to its author', async () => {
    const draft = await noteWhere((n) => n.signedAt === null);
    signInAs('fake-staff-nurse');
    expect((await listNotes(MARIA)).some((n) => n.id === draft.id)).toBe(false);
    await expect(updateNote(MARIA, draft.id, { body: 'Mine now' })).rejects.toMatchObject({
      status: 403,
    });
    await expect(deleteNote(MARIA, draft.id)).rejects.toMatchObject({ status: 403 });
  });

  it('never changes a signed note, and only adds to it', async () => {
    const signed = await noteWhere((n) => n.signedAt !== null);
    await expect(updateNote(MARIA, signed.id, { body: 'Changed' })).rejects.toMatchObject({
      status: 409,
      message: 'This note is signed. Add an addendum instead.',
    });
    await expect(deleteNote(MARIA, signed.id)).rejects.toMatchObject({ status: 409 });

    const added = await addAddendum(MARIA, signed.id, '  Seen again.  ');
    expect(added.addenda.at(-1)).toMatchObject({
      body: 'Seen again.',
      authorName: 'Dr Elena Ruiz',
    });
    expect(added.body).toBe(signed.body);
  });

  it("doesn't add to a draft: drafts are edited", async () => {
    const draft = await noteWhere((n) => n.signedAt === null);
    await expect(addAddendum(MARIA, draft.id, 'More')).rejects.toMatchObject({ status: 409 });
  });

  it('signs a draft once, then keeps it', async () => {
    const draft = await createNote(MARIA, { kind: 'general', body: 'First thoughts', sign: false });
    expect(draft).toMatchObject({ signedAt: null, authorRole: 'doctor' });

    const signed = await updateNote(MARIA, draft.id, { body: 'Final thoughts', sign: true });
    expect(signed.body).toBe('Final thoughts');
    expect(signed.signedAt).toBeInstanceOf(Date);
    await expect(updateNote(MARIA, draft.id, { body: 'Again' })).rejects.toMatchObject({
      status: 409,
    });
  });

  it('refuses an empty or overlong note as the Backend would', async () => {
    await expect(
      createNote(MARIA, { kind: 'phone', body: '   ', sign: true }),
    ).rejects.toMatchObject({
      status: 422,
    });
    await expect(
      createNote(MARIA, { kind: 'phone', body: 'x'.repeat(5001), sign: true }),
    ).rejects.toMatchObject({ status: 422 });
  });

  it('deletes your own draft', async () => {
    const draft = await noteWhere((n) => n.signedAt === null);
    await deleteNote(MARIA, draft.id);
    expect((await listNotes(MARIA)).some((n) => n.id === draft.id)).toBe(false);
  });
});

describe('the visit lifecycle', () => {
  const start = () => startVisit(MARIA, { visitedAt: new Date(), setting: 'clinic' });
  const fullVisit = () => {
    const check = checkVisit(
      { ...emptyVisit(new Date()), medicationState: 'on', note: 'Seen' },
      new Date(),
    );
    if (!check.ok) throw new Error('fixture');
    return check.visit;
  };

  it('starts one visit at a time, for anyone on the care team', async () => {
    signInAs('fake-staff-nurse');
    const visit = await start();
    expect(visit).toMatchObject({
      status: 'in_progress',
      startedByName: 'Nina Patel',
      medicationState: null,
    });
    await expect(start()).rejects.toMatchObject({
      status: 409,
      message: 'A visit is already in progress for this patient.',
    });
  });

  it("saves a nurse's intake, but not the doctor's part", async () => {
    signInAs('fake-staff-nurse');
    const visit = await start();
    const saved = await updateVisit(MARIA, visit.id, {
      medicationState: 'off',
      fallsSinceLastVisit: 2,
    });
    expect(saved).toMatchObject({ medicationState: 'off', fallsSinceLastVisit: 2 });
    await expect(updateVisit(MARIA, visit.id, { updrsPart3Total: 30 })).rejects.toMatchObject({
      status: 403,
      message: 'Only doctors can record clinical ratings.',
    });
    await expect(signVisit(MARIA, visit.id, fullVisit())).rejects.toMatchObject({
      status: 403,
      message: 'Only doctors can sign a visit.',
    });
  });

  it('is signed by a doctor, and never changes after', async () => {
    signInAs('fake-staff-nurse');
    const visit = await start();
    signInAs('fake-staff-doctor');
    const signed = await signVisit(MARIA, visit.id, fullVisit());
    expect(signed).toMatchObject({
      status: 'signed',
      startedByName: 'Nina Patel',
      clinicianName: 'Dr Elena Ruiz',
      note: 'Seen',
    });
    await expect(updateVisit(MARIA, visit.id, { note: 'Changed' })).rejects.toMatchObject({
      status: 409,
    });
    await expect(discardVisit(MARIA, visit.id)).rejects.toMatchObject({ status: 409 });
    // With this one signed, another can start.
    await expect(start()).resolves.toMatchObject({ status: 'in_progress' });
  });

  it('can be discarded while in progress', async () => {
    const visit = await start();
    await discardVisit(MARIA, visit.id);
    expect((await listVisits(MARIA)).some((v) => v.id === visit.id)).toBe(false);
  });

  it('refuses values out of range, as the Backend would', async () => {
    const visit = await start();
    await expect(updateVisit(MARIA, visit.id, { updrsPart3Total: 140 })).rejects.toMatchObject({
      status: 422,
    });
  });
});
