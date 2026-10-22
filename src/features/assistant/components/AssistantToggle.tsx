import { SparklesIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { usePreference } from '@/lib/preferences';
import { cn } from '@/lib/utils';
import { assistantPanel } from '../model/panel';

/** Opens and closes the assistant pane, from the top bar. */
export function AssistantToggle() {
  const open = usePreference(assistantPanel) === 'open';
  return (
    <Button
      variant="outline"
      size="sm"
      aria-pressed={open}
      className={cn(open && 'border-primary/50 bg-primary-wash hover:bg-primary-wash')}
      onClick={() => assistantPanel.set(open ? 'closed' : 'open')}
    >
      <SparklesIcon aria-hidden="true" data-icon="inline-start" className="text-primary" />
      Assistant
    </Button>
  );
}
