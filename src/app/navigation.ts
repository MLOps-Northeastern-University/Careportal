import { CircleUserIcon, InboxIcon, UsersIcon, type LucideIcon } from 'lucide-react';
import type { ComponentType } from 'react';
import type { PortalArea } from '@/features/auth';
import { UnreadBadge } from '@/features/messages';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Shown beside the label, e.g. an unread count. Fetches its own data. */
  badge?: ComponentType;
}

export interface NavGroup {
  /** Shown above the group; none for the main one. */
  label?: string;
  /** Who sees the group. None means everyone signed in. */
  area?: PortalArea;
  items: NavItem[];
}

/** The sidebar, in order. A new page adds an entry here. */
export const NAV_GROUPS: NavGroup[] = [
  {
    area: 'patients',
    items: [
      { to: '/patients', label: 'Patients', icon: UsersIcon },
      { to: '/inbox', label: 'Inbox', icon: InboxIcon, badge: UnreadBadge },
    ],
  },
  {
    items: [{ to: '/account', label: 'Account', icon: CircleUserIcon }],
  },
];
