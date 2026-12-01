import { useId, useRef, type KeyboardEvent } from 'react';
import { useSearchParams } from 'react-router';
import { PageHeader } from '@/components/PageHeader';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { ModelCards } from '@/features/admin';
import {
  AlertsTab,
  DataTab,
  DriftTab,
  ModelTab,
  OverviewTab,
  ReleasesTab,
  StatusStrip,
} from '@/features/ops';
import { useDocumentTitle } from '@/hooks/use-document-title';
import { useNow } from '@/hooks/use-now';
import { cn } from '@/lib/utils';

const TABS = [
  ['overview', 'Overview'],
  ['model', 'Model'],
  ['drift', 'Drift & retraining'],
  ['data', 'Data'],
  ['alerts', 'Alerts'],
  ['releases', 'Releases'],
  ['phone', 'Phone models'],
] as const;
type Tab = (typeof TABS)[number][0];
const RANGES = [7, 30, 90] as const;
const NIGHT_TABS: ReadonlySet<Tab> = new Set(['overview', 'model', 'drift', 'data']);

/**
 * The scoring model, the data it reads, and every system alert, for admins. No patient data:
 * nightly numbers for groups of 5 or more, the engine's status, the registry, and the alerts.
 * The tab and range are in the address, so a link can open the Alerts tab.
 */
export function AdminMonitoringPage() {
  useDocumentTitle('Monitoring · MedNova');
  const now = useNow();
  const [params, setParams] = useSearchParams();
  const tab: Tab = TABS.find(([t]) => t === params.get('tab'))?.[0] ?? 'overview';
  const asked = Number(params.get('nights'));
  const range = (RANGES as readonly number[]).includes(asked) ? asked : 30;
  const id = useId();
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const set = (key: string, value: string | null) =>
    setParams(
      (p) => {
        const next = new URLSearchParams(p);
        if (value === null) next.delete(key);
        else next.set(key, value);
        return next;
      },
      { replace: true },
    );
  const show = (t: Tab) => set('tab', t === 'overview' ? null : t);

  // Arrow keys, Home and End move between tabs, as a tab list should.
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = TABS.findIndex(([t]) => t === tab);
    const keys: Record<string, number> = {
      ArrowRight: (index + 1) % TABS.length,
      ArrowLeft: (index - 1 + TABS.length) % TABS.length,
      Home: 0,
      End: TABS.length - 1,
    };
    const to = keys[event.key];
    if (to === undefined) return;
    event.preventDefault();
    show(TABS[to]![0]);
    tabRefs.current[to]?.focus();
  };

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6">
      <PageHeader
        title="Monitoring"
        description="The scoring model, the data it reads, and every system alert. No patient data on this page."
        actions={
          NIGHT_TABS.has(tab) ? (
            <ToggleGroup
              type="single"
              variant="outline"
              size="sm"
              aria-label="Nights to show"
              value={String(range)}
              onValueChange={(v) => v && set('nights', v === '30' ? null : v)}
            >
              {RANGES.map((n) => (
                <ToggleGroupItem key={n} value={String(n)}>
                  {n} nights
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          ) : undefined
        }
      />
      <StatusStrip now={now} />
      <div
        role="tablist"
        aria-label="Monitoring"
        tabIndex={-1}
        onKeyDown={onKeyDown}
        className="flex gap-1 overflow-x-auto border-b"
      >
        {TABS.map(([t, label], i) => (
          <button
            key={t}
            ref={(el) => {
              tabRefs.current[i] = el;
            }}
            type="button"
            role="tab"
            id={`${id}-${t}`}
            aria-selected={tab === t}
            aria-controls={`${id}-panel`}
            tabIndex={tab === t ? 0 : -1}
            onClick={() => show(t)}
            className={cn(
              '-mb-px border-b-2 px-3 py-2.5 text-sm font-semibold whitespace-nowrap transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
              tab === t
                ? 'border-primary text-foreground'
                : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            {label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${tab}`}>
        {tab === 'overview' && <OverviewTab nights={range} />}
        {tab === 'model' && <ModelTab nights={range} />}
        {tab === 'drift' && <DriftTab nights={range} />}
        {tab === 'data' && <DataTab nights={range} />}
        {tab === 'alerts' && <AlertsTab />}
        {tab === 'releases' && <ReleasesTab />}
        {tab === 'phone' && (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              The models the phones run for the patient app (the scoring model runs in the inference
              engine): their health, and rolling new versions out step by step, or back.
            </p>
            <ModelCards now={now} />
          </div>
        )}
      </div>
    </div>
  );
}
