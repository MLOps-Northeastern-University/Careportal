import { SidebarMenuBadge } from '@/components/ui/sidebar';
import { useWaitingRequests } from '../api/queries';

/**
 * Beside Appointments: how many patients are waiting for a booking, as Inbox shows
 * unread messages. With the sidebar collapsed to icons, a dot on the icon instead.
 */
export function WaitingBadge() {
  const { data } = useWaitingRequests();
  const waiting = data?.length ?? 0;
  if (waiting === 0) return null;
  return (
    <>
      <SidebarMenuBadge className="rounded-full bg-destructive px-1.5 font-semibold text-background peer-hover/menu-button:text-background peer-data-active/menu-button:text-background">
        {waiting}
        <span className="sr-only"> waiting</span>
      </SidebarMenuBadge>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-1 right-1 hidden size-2 rounded-full bg-destructive ring-2 ring-sidebar group-data-[collapsible=icon]:block"
      />
    </>
  );
}
