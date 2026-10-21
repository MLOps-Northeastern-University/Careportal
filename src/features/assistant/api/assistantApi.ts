import { proposedBackend, unwrap } from '@/api/client';
import type { AssistantAnswer } from '../model/assistant';

/*
 * The assistant endpoint, proposed to the Backend (openapi/proposed.json). The
 * model runs behind the Backend: the portal sends the question, never patient data.
 */

export async function askAssistant(patientId: string, question: string): Promise<AssistantAnswer> {
  const data = await unwrap(
    proposedBackend.POST('/v1/staff/patients/{patient_id}/assistant/questions', {
      params: { path: { patient_id: patientId } },
      body: { question: question.trim() },
    }),
  );
  return {
    answer: data.answer,
    sources: data.sources.map((s) => ({ kind: s.kind, label: s.label, visitId: s.visit_id })),
  };
}
