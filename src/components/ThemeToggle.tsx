import { MonitorIcon, MoonIcon, SunIcon, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { usePreference } from '@/lib/preferences';
import { chooseTheme, themeChoice, type ThemeChoice } from '@/lib/theme';

/** Each click moves to the next, in this order, and back round to the system's. */
const CYCLE: { value: ThemeChoice; label: string; icon: LucideIcon }[] = [
  { value: 'system', label: 'Match the system', icon: MonitorIcon },
  { value: 'light', label: 'Light', icon: SunIcon },
  { value: 'dark', label: 'Dark', icon: MoonIcon },
];

/** One button for the theme: it shows the current one, and a click moves to the next. */
export function ThemeToggle({ className }: { className?: string }) {
  const choice = usePreference(themeChoice);
  const index = CYCLE.findIndex((option) => option.value === choice);
  const current = CYCLE[index] ?? CYCLE[0]!;
  const next = CYCLE[(index + 1) % CYCLE.length]!;
  const Icon = current.icon;
  const label = `Theme: ${current.label.toLowerCase()}. Switch to ${next.label.toLowerCase()}.`;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="outline"
          size="icon-sm"
          aria-label={label}
          className={className}
          onClick={() => chooseTheme(next.value)}
        >
          <Icon aria-hidden="true" />
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
