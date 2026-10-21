import { CircleUserIcon, UsersIcon, type LucideIcon } from 'lucide-react';
import { Link, Outlet, useLocation } from 'react-router';
import { OfflineBanner } from '@/components/OfflineBanner';
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
  useSidebar,
} from '@/components/ui/sidebar';
import { BrandMark } from './BrandMark';

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/patients', label: 'Patients', icon: UsersIcon },
  { to: '/account', label: 'Account', icon: CircleUserIcon },
];

function isCurrent(pathname: string, to: string) {
  return pathname === to || pathname.startsWith(`${to}/`);
}

function MainNav() {
  const { pathname } = useLocation();
  const { isMobile, setOpenMobile } = useSidebar();

  return (
    <nav aria-label="Main">
      <SidebarMenu>
        {NAV_ITEMS.map(({ to, label, icon: Icon }) => {
          const current = isCurrent(pathname, to);
          return (
            <SidebarMenuItem key={to}>
              <SidebarMenuButton asChild isActive={current} tooltip={label}>
                <Link
                  to={to}
                  aria-current={current ? 'page' : undefined}
                  // On phones the sidebar is a panel over the page, so close it after choosing.
                  onClick={() => isMobile && setOpenMobile(false)}
                >
                  <Icon aria-hidden="true" />
                  <span>{label}</span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          );
        })}
      </SidebarMenu>
    </nav>
  );
}

export function AppLayout() {
  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:shadow-md"
      >
        Skip to main content
      </a>
      <SidebarProvider>
        <Sidebar collapsible="icon">
          <SidebarHeader>
            <div className="flex items-center gap-2 px-1 py-1.5">
              <BrandMark size={28} />
              <div className="grid leading-tight group-data-[collapsible=icon]:hidden">
                <span className="font-semibold">MedNova</span>
                <span className="text-xs text-muted-foreground">Parkinson&apos;s Monitoring</span>
              </div>
            </div>
          </SidebarHeader>
          <SidebarContent>
            <SidebarGroup>
              <MainNav />
            </SidebarGroup>
          </SidebarContent>
          <SidebarRail />
        </Sidebar>

        <SidebarInset id="main" tabIndex={-1} className="focus:outline-none">
          <header className="flex h-14 shrink-0 items-center gap-2 border-b px-4">
            <SidebarTrigger className="-ml-1" />
            <span className="text-sm font-medium">Careportal</span>
          </header>
          <div className="flex flex-1 flex-col gap-4 p-4 md:p-6">
            <OfflineBanner />
            <Outlet />
          </div>
        </SidebarInset>
      </SidebarProvider>
    </>
  );
}
