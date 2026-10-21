import { SidebarMenuBadge } from '@/components/ui/sidebar';
import { useInbox } from '../api/queries';
import { unreadTotal } from '../model/messages';

/** The number of unread patient messages, beside "Inbox" in the navigation. */
export function UnreadBadge() {
  const { data } = useInbox();
  const unread = data ? unreadTotal(data) : 0;
  if (unread === 0) return null;
  return (
    <SidebarMenuBadge>
      {unread}
      <span className="sr-only"> unread</span>
    </SidebarMenuBadge>
  );
}
