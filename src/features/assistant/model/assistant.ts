/**
 * The assistant: answers a clinician's questions about one patient, from that
 * patient's MedNova data only, and says where each part of the answer came from.
 * Read-only: it changes nothing, and its answers are for checking, not acting on.
 */

export const SOURCE_KINDS = [
  'monitoring_summary',
  'monitoring_trend',
  'visit',
  'medicines',
  'messages',
  'notes',
] as const;

export type SourceKind = (typeof SOURCE_KINDS)[number];

export function isSourceKind(kind: unknown): kind is SourceKind {
  return SOURCE_KINDS.includes(kind as SourceKind);
}

export interface AssistantSource {
  kind: SourceKind;
  /** What it is, in a few words: "Visit, 19 Oct". */
  label: string;
  visitId: string | null;
}

export interface AssistantAnswer {
  answer: string;
  sources: AssistantSource[];
}

/** One turn in the conversation on screen. Kept in memory only, like all patient data. */
export type Turn =
  | { id: string; role: 'clinician'; text: string }
  | { id: string; role: 'assistant'; answer: AssistantAnswer }
  | { id: string; role: 'failed'; question: string; message: string };

export const QUESTION_MAX_LENGTH = 500;

/** Where to start, for someone who hasn't asked yet. */
export const SUGGESTED_QUESTIONS = [
  'What changed since the last visit?',
  'How is their OFF time trending?',
  'Are they taking their doses on time?',
  'Any falls or blood pressure problems?',
];

/** Where in the portal a source is, to check it. */
export function sourceHref(patientId: string, source: AssistantSource): string {
  const patient = `/patients/${patientId}`;
  switch (source.kind) {
    case 'monitoring_summary':
      return `${patient}#overview`;
    case 'monitoring_trend':
      return `${patient}#monitoring`;
    case 'visit':
      return `${patient}#visits`;
    case 'medicines':
      return `${patient}#medicines`;
    case 'notes':
      return `${patient}#notes`;
    case 'messages':
      return `${patient}/messages`;
  }
}
