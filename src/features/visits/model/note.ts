/**
 * Clinician notes. Care team only: never shown to the patient, never used to
 * train models. A draft belongs to its author and can change; once signed a note
 * is part of the record and never changes. Corrections go in an addendum.
 */

/** Notes outside a visit. What happened at a visit is the visit's own note. */
export type NoteKind = 'phone' | 'general';

export interface Addendum {
  id: string;
  body: string;
  authorName: string;
  createdAt: Date;
}

export interface Note {
  id: string;
  kind: NoteKind;
  body: string;
  authorUid: string;
  authorName: string;
  authorRole: 'nurse' | 'doctor';
  createdAt: Date;
  updatedAt: Date;
  /** Null while it's a draft. */
  signedAt: Date | null;
  addenda: Addendum[];
}

export interface NoteInput {
  kind: NoteKind;
  body: string;
  sign: boolean;
}

export const NOTE_KIND_LABELS: Record<NoteKind, string> = {
  phone: 'Phone call',
  general: 'General',
};

/** The Backend's limits (NoteInput, AddendumInput). */
export const NOTE_MAX_LENGTH = 5000;
export const ADDENDUM_MAX_LENGTH = 2000;

export function isDraft(note: Pick<Note, 'signedAt'>): boolean {
  return note.signedAt === null;
}

/** The problem with a note's text, or null if it can be saved. */
export function checkNoteText(text: string, max: number): string | null {
  if (!text.trim()) return 'Write the note first.';
  if (text.length > max) return `Use at most ${max} characters.`;
  return null;
}
