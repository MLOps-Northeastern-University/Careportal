import {
  ActivityIcon,
  CalendarDaysIcon,
  InboxIcon,
  ScrollTextIcon,
  SettingsIcon,
  UserCogIcon,
  UsersIcon,
  type LucideIcon,
} from 'lucide-react';
import type { ComponentType } from 'react';
import { WaitingBadge } from '@/features/appointments';
import type { PortalArea } from '@/features/auth';
import { OpenAlertsBadge } from '@/features/ops';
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
      { to: '/appointments', label: 'Appointments', icon: CalendarDaysIcon, badge: WaitingBadge },
    ],
  },
  {
    label: 'Admin',
    area: 'admin',
    items: [
      { to: '/admin/staff', label: 'Staff', icon: UserCogIcon },
      { to: '/admin/audit', label: 'Audit log', icon: ScrollTextIcon },
      { to: '/admin/monitoring', label: 'Monitoring', icon: ActivityIcon, badge: OpenAlertsBadge },
      { to: '/admin/settings', label: 'Settings', icon: SettingsIcon },
    ],
  },
];

/** The account page, reached from the signed-in user at the foot of the sidebar. */
export const ACCOUNT_PATH = '/account';
