import { SidebarMenuBadge } from '@/components/ui/sidebar';
import { useInbox } from '../api/queries';
import { unreadTotal } from '../model/messages';

/**
 * The unread count beside Inbox, in red so it's seen. With the sidebar collapsed
 * to icons, a red dot on the icon instead. Text in the background colour reads on
 * the red in both themes.
 */
export function UnreadBadge() {
  const { data } = useInbox();
  const unread = data ? unreadTotal(data) : 0;
  if (unread === 0) return null;
  return (
    <>
      <SidebarMenuBadge className="rounded-full bg-destructive px-1.5 font-semibold text-background peer-hover/menu-button:text-background peer-data-active/menu-button:text-background">
        {unread}
        <span className="sr-only"> unread</span>
      </SidebarMenuBadge>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-1 right-1 hidden size-2 rounded-full bg-destructive ring-2 ring-sidebar group-data-[collapsible=icon]:block"
      />
    </>
  );
}
