import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { config } from '@/config';
import type { Booking } from '../model/appointments';
import {
  answerRequest,
  bookAppointment,
  cancelAppointment,
  getAvailability,
  listDoctors,
  listPatientAppointments,
  listPatientRequests,
  listSchedule,
  listWaitingRequests,
  moveAppointment,
  type Answer,
  type AvailabilityQuery,
} from './appointmentsApi';

/** Every appointment query sits under appointmentKeys.all, so one change refreshes them all. */
export const appointmentKeys = {
  all: ['appointments'] as const,
  waiting: () => [...appointmentKeys.all, 'waiting'] as const,
  schedule: (start: number, end: number) =>
    [...appointmentKeys.all, 'schedule', start, end] as const,
  patientRequests: (patientId: string) =>
    [...appointmentKeys.all, 'patient', patientId, 'requests'] as const,
  availability: (q: AvailabilityQuery) =>
    [...appointmentKeys.all, 'availability', q.day, q.withWhom, q.minutes, q.ignore ?? ''] as const,
  doctors: () => [...appointmentKeys.all, 'doctors'] as const,
  patientAppointments: (patientId: string) =>
    [...appointmentKeys.all, 'patient', patientId, 'appointments'] as const,
};

/** The queue of requests waiting for a booking. Checked while shown, as patients ask any time. */
export function useWaitingRequests() {
  return useQuery({
    queryKey: appointmentKeys.waiting(),
    queryFn: ({ signal }) => listWaitingRequests(signal),
    refetchInterval: config.liveRefreshMs,
  });
}

export function useSchedule(range: { start: Date; end: Date }) {
  return useQuery({
    queryKey: appointmentKeys.schedule(range.start.getTime(), range.end.getTime()),
    queryFn: ({ signal }) => listSchedule(range, signal),
  });
}

/** A day's free and taken slots. Off until there is a day to look at. */
export function useAvailability(query: AvailabilityQuery, { enabled = true } = {}) {
  return useQuery({
    queryKey: appointmentKeys.availability(query),
    queryFn: ({ signal }) => getAvailability(query, signal),
    enabled,
  });
}

export function useDoctors() {
  return useQuery({
    queryKey: appointmentKeys.doctors(),
    queryFn: ({ signal }) => listDoctors(signal),
  });
}

/** After a clash, the slots shown are out of date: fetch them again. */
export function useRefreshAvailability() {
  const queryClient = useQueryClient();
  return () =>
    queryClient.invalidateQueries({ queryKey: [...appointmentKeys.all, 'availability'] });
}

export function usePatientRequests(patientId: string) {
  return useQuery({
    queryKey: appointmentKeys.patientRequests(patientId),
    queryFn: ({ signal }) => listPatientRequests(patientId, signal),
  });
}

export function usePatientAppointments(patientId: string, { enabled = true } = {}) {
  return useQuery({
    queryKey: appointmentKeys.patientAppointments(patientId),
    queryFn: ({ signal }) => listPatientAppointments(patientId, signal),
    enabled,
  });
}

/** After any change, every list (the queue, the schedule, each patient's) refreshes. */
function useRefreshAll() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: appointmentKeys.all });
}

export function useAnswerRequest(patientId: string, requestId: string) {
  const refresh = useRefreshAll();
  return useMutation({
    mutationFn: (answer: Answer) => answerRequest(patientId, requestId, answer),
    onSuccess: refresh,
  });
}

export function useBookAppointment() {
  const refresh = useRefreshAll();
  return useMutation({
    mutationFn: ({ patientId, booking }: { patientId: string; booking: Booking }) =>
      bookAppointment(patientId, booking),
    onSuccess: refresh,
  });
}

export function useMoveAppointment(patientId: string, appointmentId: string) {
  const refresh = useRefreshAll();
  return useMutation({
    mutationFn: (booking: Booking) => moveAppointment(patientId, appointmentId, booking),
    onSuccess: refresh,
  });
}

export function useCancelAppointment(patientId: string, appointmentId: string) {
  const refresh = useRefreshAll();
  return useMutation({
    mutationFn: () => cancelAppointment(patientId, appointmentId),
    onSuccess: refresh,
  });
}
