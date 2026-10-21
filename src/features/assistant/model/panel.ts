import { createPreference } from '@/lib/preferences';

type PanelState = 'open' | 'closed';

/** Whether the assistant pane is open. Remembered in this browser; the conversation isn't. */
export const assistantPanel = createPreference<PanelState>(
  'mednova.assistant',
  'closed',
  (value): value is PanelState => value === 'open' || value === 'closed',
);
