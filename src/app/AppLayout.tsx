import { LogOutIcon, PanelLeftCloseIcon, PanelLeftOpenIcon } from 'lucide-react';
import { Link, Outlet, useLocation } from 'react-router';
import { OfflineBanner } from '@/components/OfflineBanner';
import { ThemeToggle } from '@/components/ThemeToggle';
import { Button } from '@/components/ui/button';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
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
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { canUse, ROLE_LABELS, useAuth, useSignedInUser } from '@/features/auth';
import { createPreference, usePreference } from '@/lib/preferences';
import { BrandMark } from './BrandMark';
import { NAV_GROUPS, type NavItem } from './navigation';

type SidebarState = 'open' | 'collapsed';

/** Whether the sidebar is shrunk to icons. Remembered in this browser. */
const sidebarState = createPreference<SidebarState>(
  'mednova.sidebar',
  'open',
  (value): value is SidebarState => value === 'open' || value === 'collapsed',
);

/** Collapses the sidebar to its icons, and opens it again. Ctrl+B or ⌘B does the same. */
function SidebarToggle() {
  const { open, toggleSidebar } = useSidebar();
  const label = open ? 'Collapse sidebar' : 'Expand sidebar';
  const Icon = open ? PanelLeftCloseIcon : PanelLeftOpenIcon;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={label}
          aria-keyshortcuts="Control+B Meta+B"
          className="ml-auto hidden text-muted-foreground group-data-[collapsible=icon]:ml-0 md:inline-flex"
          onClick={toggleSidebar}
        >
          <Icon aria-hidden="true" />
        </Button>
      </TooltipTrigger>
      <TooltipContent side="right">
        {label} <kbd className="ml-1 font-mono text-xs opacity-70">Ctrl B</kbd>
      </TooltipContent>
    </Tooltip>
  );
}

function isCurrent(pathname: string, to: string) {
  return pathname === to || pathname.startsWith(`${to}/`);
}

function MainNav() {
  const user = useSignedInUser();
  const groups = NAV_GROUPS.filter((group) => !group.area || canUse(user, group.area));

  return (
    <nav aria-label="Main">
      {groups.map((group, index) => (
        <SidebarGroup key={group.items[0]?.to ?? index}>
          {group.label && <SidebarGroupLabel>{group.label}</SidebarGroupLabel>}
          <NavItems items={group.items} />
        </SidebarGroup>
      ))}
    </nav>
  );
}

function NavItems({ items }: { items: NavItem[] }) {
  const { pathname } = useLocation();
  const { isMobile, setOpenMobile } = useSidebar();

  return (
    <SidebarMenu>
      {items.map(({ to, label, icon: Icon, badge: Badge }) => {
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
            {Badge && <Badge />}
          </SidebarMenuItem>
        );
      })}
    </SidebarMenu>
  );
}

/** Who's signed in, at the foot of the sidebar, with the way out. */
function SignedInAs() {
  const user = useSignedInUser();
  const { signOut } = useAuth();

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <div className="grid px-2 py-1 text-sm leading-tight group-data-[collapsible=icon]:hidden">
          <span className="truncate font-medium">{user.displayName}</span>
          <span className="truncate text-xs text-muted-foreground">{ROLE_LABELS[user.role]}</span>
        </div>
      </SidebarMenuItem>
      <SidebarMenuItem>
        <SidebarMenuButton tooltip="Sign out" onClick={() => void signOut()}>
          <LogOutIcon aria-hidden="true" />
          <span>Sign out</span>
        </SidebarMenuButton>
      </SidebarMenuItem>
    </SidebarMenu>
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
      <SidebarProvider
        open={usePreference(sidebarState) === 'open'}
        onOpenChange={(open) => sidebarState.set(open ? 'open' : 'collapsed')}
      >
        <Sidebar collapsible="icon">
          <SidebarHeader>
            {/* Collapsed, the logo and the toggle stack in the narrow strip. */}
            <div className="flex items-center gap-2 px-1 py-1.5 group-data-[collapsible=icon]:flex-col group-data-[collapsible=icon]:px-0">
              <BrandMark size={28} />
              <div className="grid leading-tight group-data-[collapsible=icon]:hidden">
                <span className="font-semibold">MedNova</span>
                <span className="text-xs text-muted-foreground">Parkinson&apos;s Monitoring</span>
              </div>
              <SidebarToggle />
            </div>
          </SidebarHeader>
          <SidebarContent>
            <MainNav />
          </SidebarContent>
          <SidebarFooter>
            <SignedInAs />
          </SidebarFooter>
          <SidebarRail />
        </Sidebar>

        <SidebarInset id="main" tabIndex={-1} className="focus:outline-none">
          <header className="flex h-14 shrink-0 items-center gap-2 border-b px-4">
            {/* On phones the sidebar is a panel over the page, opened from here. */}
            <SidebarTrigger className="-ml-1 md:hidden" />
            <span className="text-sm font-medium">Careportal</span>
            <ThemeToggle className="ml-auto" />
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
