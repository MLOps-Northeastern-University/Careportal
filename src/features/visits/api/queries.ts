import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Note, NoteInput } from '../model/note';
import type { VisitInput } from '../model/visit';
import {
  addAddendum,
  createNote,
  deleteNote,
  listNotes,
  listVisits,
  recordVisit,
  updateNote,
} from './visitsApi';

export const visitKeys = {
  all: ['visits'] as const,
  visits: (patientId: string) => [...visitKeys.all, patientId, 'visits'] as const,
  notes: (patientId: string) => [...visitKeys.all, patientId, 'notes'] as const,
};

export function useVisits(patientId: string, enabled = true) {
  return useQuery({
    queryKey: visitKeys.visits(patientId),
    queryFn: ({ signal }) => listVisits(patientId, signal),
    enabled,
  });
}

export function useRecordVisit(patientId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (visit: VisitInput) => recordVisit(patientId, visit),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: visitKeys.visits(patientId) }),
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
