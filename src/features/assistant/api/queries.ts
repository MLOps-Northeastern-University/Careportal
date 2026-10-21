import { useMutation } from '@tanstack/react-query';
import { askAssistant } from './assistantApi';

/** Asking isn't cached: each question is answered from the data as it is now. */
export function useAskAssistant(patientId: string) {
  return useMutation({ mutationFn: (question: string) => askAssistant(patientId, question) });
}
