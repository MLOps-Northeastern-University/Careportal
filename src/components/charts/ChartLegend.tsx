import type { CSSProperties } from 'react';

export interface LegendItem {
  label: string;
  color: string;
  /** How the series is drawn, so the key looks like the mark. */
  mark: 'line' | 'dashed' | 'band' | 'bar' | 'ring' | 'dot' | 'pill' | 'pillRing' | 'cross';
}

const cross = (color: string) =>
  `linear-gradient(45deg, transparent 42%, ${color} 42%, ${color} 58%, transparent 58%),` +
  `linear-gradient(-45deg, transparent 42%, ${color} 42%, ${color} 58%, transparent 58%)`;

const MARKS: Record<LegendItem['mark'], (color: string) => CSSProperties> = {
  line: (color) => ({ height: 2, width: 16, background: color, borderRadius: 1 }),
  dashed: (color) => ({ height: 0, width: 16, borderTop: `2px dashed ${color}` }),
  band: (color) => ({ height: 10, width: 16, background: color, opacity: 0.35, borderRadius: 2 }),
  bar: (color) => ({ height: 10, width: 10, background: color, borderRadius: 2 }),
  ring: (color) => ({ height: 10, width: 10, border: `2px solid ${color}`, borderRadius: 999 }),
  dot: (color) => ({ height: 9, width: 9, background: color, borderRadius: 999 }),
  pill: (color) => ({ height: 8, width: 14, background: color, borderRadius: 999 }),
  pillRing: (color) => ({ height: 8, width: 14, border: `2px solid ${color}`, borderRadius: 999 }),
  cross: (color) => ({ height: 10, width: 10, background: cross(color) }),
};

/**
 * The key above a chart. Labels are text colour; the coloured mark beside each says which series.
 * A title starts the line ("Doses"), for a key that only covers some of the marks.
 */
export function ChartLegend({ items, title }: { items: readonly LegendItem[]; title?: string }) {
  return (
    <ul
      aria-label={title}
      className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground"
    >
      {title && (
        <li aria-hidden="true" className="-mr-2 font-semibold text-foreground">
          {title}
        </li>
      )}
      {items.map((item) => (
        <li key={item.label} className="flex items-center gap-2">
          <span aria-hidden="true" className="shrink-0" style={MARKS[item.mark](item.color)} />
          {item.label}
        </li>
      ))}
    </ul>
  );
}
