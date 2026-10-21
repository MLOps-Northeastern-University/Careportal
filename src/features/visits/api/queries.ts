import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Note, NoteInput } from '../model/note';
import type { Visit, VisitChanges, VisitInput, VisitSetting } from '../model/visit';
import {
  addAddendum,
  createNote,
  deleteNote,
  discardVisit,
  listDueVisits,
  listNotes,
  listVisits,
  signVisit,
  startVisit,
  updateNote,
  updateVisit,
} from './visitsApi';

export const visitKeys = {
  all: ['visits'] as const,
  visits: (patientId: string) => [...visitKeys.all, patientId, 'visits'] as const,
  notes: (patientId: string) => [...visitKeys.all, patientId, 'notes'] as const,
  due: (on?: string) =>
    on === undefined
      ? ([...visitKeys.all, 'due'] as const)
      : ([...visitKeys.all, 'due', on] as const),
};

export function useDueVisits(on: string) {
  return useQuery({
    queryKey: visitKeys.due(on),
    queryFn: ({ signal }) => listDueVisits(on, signal),
  });
}

export function useVisits(patientId: string, enabled = true) {
  return useQuery({
    queryKey: visitKeys.visits(patientId),
    queryFn: ({ signal }) => listVisits(patientId, signal),
    enabled,
  });
}

/** Puts a saved visit into the list on screen, newest first, without a refetch. */
function usePutVisit(patientId: string) {
  const queryClient = useQueryClient();
  return (visit: Visit) => {
    queryClient.setQueryData<Visit[]>(visitKeys.visits(patientId), (visits = []) =>
      [visit, ...visits.filter((v) => v.id !== visit.id)].sort(
        (a, b) => b.visitedAt.getTime() - a.visitedAt.getTime(),
      ),
    );
    // Who's due today shows how far each visit has got.
    void queryClient.invalidateQueries({ queryKey: visitKeys.due() });
  };
}

export function useStartVisit(patientId: string) {
  const put = usePutVisit(patientId);
  return useMutation({
    mutationFn: (start: { visitedAt: Date; setting: VisitSetting }) => startVisit(patientId, start),
    onSuccess: put,
  });
}

/** Saves a visit in progress as it's filled in. */
export function useSaveVisit(patientId: string, visitId: string) {
  const put = usePutVisit(patientId);
  return useMutation({
    mutationFn: (changes: VisitChanges) => updateVisit(patientId, visitId, changes),
    onSuccess: put,
  });
}

export function useSignVisit(patientId: string, visitId: string) {
  const put = usePutVisit(patientId);
  return useMutation({
    mutationFn: (visit: VisitInput) => signVisit(patientId, visitId, visit),
    onSuccess: put,
  });
}

export function useDiscardVisit(patientId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (visitId: string) => discardVisit(patientId, visitId),
    onSuccess: (_, visitId) => {
      queryClient.setQueryData<Visit[]>(visitKeys.visits(patientId), (visits) =>
        visits?.filter((v) => v.id !== visitId),
      );
      void queryClient.invalidateQueries({ queryKey: visitKeys.due() });
    },
  });
}

export function useNotes(patientId: string) {
  return useQuery({
    queryKey: visitKeys.notes(patientId),
    queryFn: ({ signal }) => listNotes(patientId, signal),
  });
}

/** Puts a saved note into the list on screen, newest first, without waiting for a refetch. */
function usePutNote(patientId: string) {
  const queryClient = useQueryClient();
  return (note: Note) =>
    queryClient.setQueryData<Note[]>(visitKeys.notes(patientId), (notes = []) => {
      const others = notes.filter((n) => n.id !== note.id);
      return [note, ...others].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    });
}

export function useCreateNote(patientId: string) {
  const put = usePutNote(patientId);
  return useMutation({
    mutationFn: (note: NoteInput) => createNote(patientId, note),
    onSuccess: put,
  });
}

export function useUpdateNote(patientId: string) {
  const put = usePutNote(patientId);
  return useMutation({
    mutationFn: ({ noteId, change }: { noteId: string; change: { body?: string; sign?: true } }) =>
      updateNote(patientId, noteId, change),
    onSuccess: put,
  });
}

export function useDeleteNote(patientId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (noteId: string) => deleteNote(patientId, noteId),
    onSuccess: (_, noteId) =>
      queryClient.setQueryData<Note[]>(visitKeys.notes(patientId), (notes) =>
        notes?.filter((n) => n.id !== noteId),
      ),
  });
}

export function useAddAddendum(patientId: string) {
  const put = usePutNote(patientId);
  return useMutation({
    mutationFn: ({ noteId, body }: { noteId: string; body: string }) =>
      addAddendum(patientId, noteId, body),
    onSuccess: put,
  });
}
