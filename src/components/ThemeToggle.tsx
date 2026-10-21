import { MonitorIcon, MoonIcon, SunIcon, type LucideIcon } from 'lucide-react';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { usePreference } from '@/lib/preferences';
import { chooseTheme, themeChoice, type ThemeChoice } from '@/lib/theme';

const OPTIONS: { value: ThemeChoice; label: string; icon: LucideIcon }[] = [
  { value: 'light', label: 'Light theme', icon: SunIcon },
  { value: 'dark', label: 'Dark theme', icon: MoonIcon },
  { value: 'system', label: 'Match the system', icon: MonitorIcon },
];

/** Light, dark, or the operating system's setting. Remembered in this browser. */
export function ThemeToggle({ className }: { className?: string }) {
  const choice = usePreference(themeChoice);

  return (
    <ToggleGroup
      type="single"
      variant="outline"
      size="sm"
      spacing={0}
      aria-label="Theme"
      className={className}
      value={choice}
      onValueChange={(value) => {
        // Clicking the chosen one would clear it; keep one chosen.
        const option = OPTIONS.find((o) => o.value === value);
        if (option) chooseTheme(option.value);
      }}
    >
      {OPTIONS.map(({ value, label, icon: Icon }) => (
        <Tooltip key={value}>
          <TooltipTrigger asChild>
            <ToggleGroupItem value={value} aria-label={label} className="px-2">
              <Icon aria-hidden="true" />
            </ToggleGroupItem>
          </TooltipTrigger>
          <TooltipContent>{label}</TooltipContent>
        </Tooltip>
      ))}
    </ToggleGroup>
  );
}
