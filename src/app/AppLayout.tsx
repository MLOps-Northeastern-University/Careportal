import { AppShell, Burger, Group, NavLink, Stack, Text } from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { Link, Outlet, useLocation } from 'react-router';
import { OfflineBanner } from '../components/OfflineBanner';
import { BrandMark } from './BrandMark';

const NAV_ITEMS = [
  { to: '/patients', label: 'Patients' },
  { to: '/account', label: 'Account' },
] as const;

export function AppLayout() {
  const [navOpen, { toggle, close }] = useDisclosure(false);
  const { pathname } = useLocation();

  return (
    <>
      <a href="#main" className="skip-link">
        Skip to main content
      </a>
      <AppShell
        header={{ height: 60 }}
        navbar={{ width: 220, breakpoint: 'sm', collapsed: { mobile: !navOpen } }}
        padding="md"
      >
        <AppShell.Header>
          <Group h="100%" px="md" gap="sm">
            <Burger
              opened={navOpen}
              onClick={toggle}
              hiddenFrom="sm"
              size="sm"
              aria-label={navOpen ? 'Close navigation' : 'Open navigation'}
            />
            <BrandMark />
            <div>
              <Text fw={700} lh={1.2}>
                MedNova
              </Text>
              <Text size="xs" c="dimmed" lh={1.2}>
                Parkinson&apos;s Monitoring
              </Text>
            </div>
          </Group>
        </AppShell.Header>

        <AppShell.Navbar p="xs" aria-label="Main">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              component={Link}
              to={item.to}
              label={item.label}
              active={pathname === item.to || pathname.startsWith(`${item.to}/`)}
              onClick={close}
            />
          ))}
        </AppShell.Navbar>

        <AppShell.Main id="main" tabIndex={-1}>
          <Stack gap="md">
            <OfflineBanner />
            <Outlet />
          </Stack>
        </AppShell.Main>
      </AppShell>
    </>
  );
}
