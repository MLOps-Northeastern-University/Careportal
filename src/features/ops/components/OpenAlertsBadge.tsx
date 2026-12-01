import { SidebarMenuBadge } from '@/components/ui/sidebar';
import { useOpenAlertCount } from '../api/queries';

/** The open system alerts beside Monitoring, in red, as the Inbox's unread count. */
export function OpenAlertsBadge() {
  const open = useOpenAlertCount();
  if (open === 0) return null;
  return (
    <>
      <SidebarMenuBadge className="rounded-full bg-destructive px-1.5 font-semibold text-background peer-hover/menu-button:text-background peer-data-active/menu-button:text-background">
        {open}
        <span className="sr-only"> open alerts</span>
      </SidebarMenuBadge>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-1 right-1 hidden size-2 rounded-full bg-destructive ring-2 ring-sidebar group-data-[collapsible=icon]:block"
      />
    </>
  );
}
