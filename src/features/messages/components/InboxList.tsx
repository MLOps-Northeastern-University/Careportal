import { Link } from 'react-router';
import { EmptyState } from '@/components/states/EmptyState';
import { ErrorState } from '@/components/states/ErrorState';
import { LoadingState } from '@/components/states/LoadingState';
import { Badge } from '@/components/ui/badge';
import { userFacingMessage } from '@/lib/errors';
import { formatTimeAgo } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useInbox } from '../api/queries';
import { describeMessage } from '../model/messages';

/** Every conversation with a patient, those waiting for an answer first. */
export function InboxList({ now }: { now: Date }) {
  const { data, error, isPending, refetch } = useInbox();

  if (isPending) return <LoadingState label="Loading messages…" />;
  if (!data) {
    return (
      <ErrorState
        title="Couldn't load messages"
        message={userFacingMessage(error)}
        onRetry={() => void refetch()}
      />
    );
  }
  if (data.length === 0) {
    return (
      <EmptyState
        nothingYet
        title="No messages yet"
        description="Messages patients send from the app appear here."
      />
    );
  }

  return (
    <ul aria-label="Conversations" className="divide-y rounded-lg border">
      {data.map((conversation) => {
        const unread = conversation.unreadCount > 0;
        const fromStaff = conversation.lastMessage.sender === 'staff';
        return (
          <li key={conversation.patientId}>
            <Link
              to={`/patients/${conversation.patientId}/messages`}
              className="flex items-start gap-3 px-4 py-3 transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              <span className="min-w-0 flex-1 space-y-0.5">
                <span className={cn('block', unread && 'font-semibold')}>
                  {conversation.patientName}
                </span>
                <span className="block truncate text-sm text-muted-foreground">
                  {fromStaff && conversation.lastMessage.kind === 'text' && 'You: '}
                  {describeMessage(conversation.lastMessage)}
                </span>
              </span>
              <span className="flex shrink-0 flex-col items-end gap-1">
                <span className="text-xs text-muted-foreground">
                  {formatTimeAgo(conversation.lastMessage.sentAt, now)}
                </span>
                {unread && <Badge>{conversation.unreadCount} new</Badge>}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
