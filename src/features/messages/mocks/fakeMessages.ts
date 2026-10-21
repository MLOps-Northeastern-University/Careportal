import type { ProposedSchemas } from '@/api/schemas';

/*
 * The fake Backend's messages, by patient. In memory: what staff send lasts until
 * the page reloads. Synthetic conversations, matching each patient's story in
 * the patient list (Maria's mornings, Helen's missed doses, Thomas's watch).
 */

type FakeMessage = ProposedSchemas['Message'] & {
  /** For patient messages: has the care team read it? */
  read: boolean;
};

const HOUR_MS = 60 * 60 * 1000;

function seed(now: Date): Map<string, FakeMessage[]> {
  const hoursAgo = (hours: number) => new Date(now.getTime() - hours * HOUR_MS).toISOString();
  let n = 0;
  const message = (
    fields: Omit<FakeMessage, 'id' | 'kind' | 'answered_at' | 'read'> &
      Partial<Pick<FakeMessage, 'kind' | 'answered_at' | 'read'>>,
  ): FakeMessage => ({
    id: `b2000000-0000-4000-8000-${String(++n).padStart(12, '0')}`,
    kind: 'text',
    answered_at: null,
    read: true,
    ...fields,
  });
  const NURSE = 'Nina Patel';

  return new Map([
    [
      '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e01',
      [
        message({
          sender: 'patient',
          sender_name: 'Maria Alvarez',
          body: "Mornings are harder this week. I'm stiff for a while before the 11 o'clock tablet works.",
          sent_at: hoursAgo(50),
        }),
        message({
          sender: 'staff',
          sender_name: NURSE,
          body: 'Thanks, Maria. We can see that in your watch data too. Dr Ruiz will look at your dose times this week.',
          sent_at: hoursAgo(48),
        }),
        message({
          sender: 'patient',
          sender_name: 'Maria Alvarez',
          body: "Is it all right to take the 11 am tablet a bit earlier when I'm stiff?",
          sent_at: hoursAgo(3),
          read: false,
        }),
      ],
    ],
    [
      '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e02',
      [
        message({
          sender: 'patient',
          sender_name: 'Daniel Okafor',
          body: 'The jerky movements are worse about an hour after my tablets.',
          sent_at: hoursAgo(5),
          read: false,
        }),
      ],
    ],
    [
      '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e03',
      [
        message({
          sender: 'staff',
          sender_name: NURSE,
          kind: 'check_in_request',
          body: null,
          sent_at: hoursAgo(24),
          answered_at: hoursAgo(23.6),
        }),
        message({
          sender: 'patient',
          sender_name: 'Helen Brooks',
          body: "Sorry, I keep missing the 2 pm one when I'm out. Can the app remind me louder?",
          sent_at: hoursAgo(23.5),
          read: false,
        }),
      ],
    ],
    [
      '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e04',
      [
        message({
          sender: 'patient',
          sender_name: 'Thomas Weber',
          body: 'The watch strap broke. A new one arrives on Friday.',
          sent_at: hoursAgo(96),
        }),
        message({
          sender: 'staff',
          sender_name: NURSE,
          body: 'Thanks for letting us know, Thomas. Wear it again as soon as it arrives.',
          sent_at: hoursAgo(95),
        }),
      ],
    ],
  ]);
}

let threads = seed(new Date());

/** The Backend's shape, without the fake's read flag. */
export function toWire({ read: _read, ...message }: FakeMessage): ProposedSchemas['Message'] {
  return message;
}

export const fakeMessagesDb = {
  thread(patientId: string): readonly FakeMessage[] {
    return threads.get(patientId) ?? [];
  },

  patientsWithMessages(): string[] {
    return [...threads.keys()];
  },

  add(patientId: string, message: Omit<FakeMessage, 'id' | 'read'>): FakeMessage {
    const saved: FakeMessage = { ...message, id: crypto.randomUUID(), read: true };
    threads.set(patientId, [...fakeMessagesDb.thread(patientId), saved]);
    return saved;
  },

  markRead(patientId: string): void {
    threads.set(
      patientId,
      fakeMessagesDb.thread(patientId).map((m) => ({ ...m, read: true })),
    );
  },

  reset(): void {
    threads = seed(new Date());
  },
};
