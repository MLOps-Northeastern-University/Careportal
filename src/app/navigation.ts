import { CircleUserIcon, UsersIcon, type LucideIcon } from 'lucide-react';
import type { PortalArea } from '@/features/auth';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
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
    items: [{ to: '/patients', label: 'Patients', icon: UsersIcon }],
  },
  {
    items: [{ to: '/account', label: 'Account', icon: CircleUserIcon }],
  },
];
