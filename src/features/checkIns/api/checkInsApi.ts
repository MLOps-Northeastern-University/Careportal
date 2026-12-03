import { backend, unwrap } from '@/api/client';
import type { BackendSchemas } from '@/api/schemas';
import type { AnsweredCheckIn } from '../model/checkIn';

/* The answered check-ins (GET /v1/staff/check-ins, openapi/backend.json). */

export function toAnsweredCheckIn(dto: BackendSchemas['AnsweredCheckIn']): AnsweredCheckIn {
  const scored =
    dto.model_p_off != null || dto.model_tremor_score != null || dto.model_p_dyskinetic != null;
  return {
    id: dto.id,
    patientId: dto.patient_id,
    patientName: dto.patient_name,
    answeredAt: new Date(dto.answered_at),
    periodStart: dto.period_start ? new Date(dto.period_start) : null,
    trigger: dto.trigger ?? null,
    kinesia: dto.kinesia ?? null,
    tremor: dto.tremor ?? null,
    asleep: dto.asleep ?? null,
    answers: dto.answers.map((a) => ({ id: a.id, question: a.question, answer: a.answer })),
    model: scored
      ? {
          tremor: dto.model_tremor_score ?? null,
          off: dto.model_p_off ?? null,
          dyskinesia: dto.model_p_dyskinetic ?? null,
        }
      : null,
  };
}

/** The newest answered check-ins: every patient's, or one patient's. */
export async function getAnsweredCheckIns(
  options: { patientId?: string; limit?: number },
  signal?: AbortSignal,
): Promise<AnsweredCheckIn[]> {
  const data = await unwrap(
    backend.GET('/v1/staff/check-ins', {
      params: { query: { patient_id: options.patientId, limit: options.limit } },
      signal,
    }),
  );
  return data.map(toAnsweredCheckIn);
}
