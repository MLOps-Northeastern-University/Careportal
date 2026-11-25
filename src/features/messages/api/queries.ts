import { config } from '@/config';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Conversation, Message, MessageThread } from '../model/messages';
import { getInbox, getThread, markRead, requestCheckIn, sendMessage } from './messagesApi';

// Until the Backend can push new messages, check for them while a screen shows them
// (every minute unless VITE_LIVE_REFRESH_MS says otherwise).
const POLL_MS = config.liveRefreshMs;

export const messageKeys = {
  all: ['messages'] as const,
  inbox: () => [...messageKeys.all, 'inbox'] as const,
  thread: (patientId: string) => [...messageKeys.all, 'thread', patientId] as const,
};

export function useInbox() {
  return useQuery({
    queryKey: messageKeys.inbox(),
    queryFn: ({ signal }) => getInbox(signal),
    refetchInterval: POLL_MS,
  });
}

export function useThread(patientId: string) {
  return useQuery({
    queryKey: messageKeys.thread(patientId),
    queryFn: ({ signal }) => getThread(patientId, signal),
    refetchInterval: POLL_MS,
  });
}

/** Adds what was just sent to the conversation on screen, then refreshes the inbox. */
function useAddToThread(patientId: string) {
  const queryClient = useQueryClient();
  return async (message: Message) => {
    queryClient.setQueryData<MessageThread>(messageKeys.thread(patientId), (thread) =>
      thread ? { ...thread, messages: [...thread.messages, message] } : thread,
    );
    await queryClient.invalidateQueries({ queryKey: messageKeys.inbox() });
  };
}

export function useSendMessage(patientId: string) {
  const addToThread = useAddToThread(patientId);
  return useMutation({
    mutationFn: (body: string) => sendMessage(patientId, body),
    onSuccess: addToThread,
  });
}

export function useRequestCheckIn(patientId: string) {
  const addToThread = useAddToThread(patientId);
  return useMutation({
    mutationFn: () => requestCheckIn(patientId),
    onSuccess: addToThread,
  });
}

/** Marks the conversation read, and clears its count in the inbox straight away. */
export function useMarkRead(patientId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => markRead(patientId),
    onSuccess: () => {
      queryClient.setQueryData<Conversation[]>(messageKeys.inbox(), (inbox) =>
        inbox?.map((c) => (c.patientId === patientId ? { ...c, unreadCount: 0 } : c)),
      );
    },
  });
}
