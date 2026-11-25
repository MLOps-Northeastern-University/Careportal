import type { CSSProperties } from 'react';

export interface LegendItem {
  label: string;
  color: string;
  /** How the series is drawn, so the key looks like the mark. */
  mark: 'line' | 'dashed' | 'band' | 'bar' | 'ring';
}

const MARKS: Record<LegendItem['mark'], (color: string) => CSSProperties> = {
  line: (color) => ({ height: 2, width: 16, background: color, borderRadius: 1 }),
  dashed: (color) => ({ height: 0, width: 16, borderTop: `2px dashed ${color}` }),
  band: (color) => ({ height: 10, width: 16, background: color, opacity: 0.35, borderRadius: 2 }),
  bar: (color) => ({ height: 10, width: 10, background: color, borderRadius: 2 }),
  ring: (color) => ({ height: 10, width: 10, border: `2px solid ${color}`, borderRadius: 999 }),
};

/** The key above a chart. Labels are text colour; the coloured mark beside each says which series. */
export function ChartLegend({ items }: { items: readonly LegendItem[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
      {items.map((item) => (
        <li key={item.label} className="flex items-center gap-2">
          <span aria-hidden="true" className="shrink-0" style={MARKS[item.mark](item.color)} />
          {item.label}
        </li>
      ))}
    </ul>
  );
}
