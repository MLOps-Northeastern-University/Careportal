import { beforeEach, describe, expect, it } from 'vitest';
import { setAccessTokenSource } from '@/api/accessToken';
import { fakeIdToken } from '@/mocks/fakeAccounts';
import { fakeVisitsDb } from '../mocks/fakeVisits';
import {
  addAddendum,
  createNote,
  deleteNote,
  listNotes,
  listVisits,
  updateNote,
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
