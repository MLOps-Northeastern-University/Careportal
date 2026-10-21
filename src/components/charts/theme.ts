import { useColorScheme } from '@/hooks/use-color-scheme';

/**
 * Chart colours, chosen separately for light and dark, not flipped. The series
 * colours pass a colour-blindness check against each surface; two light-mode ones
 * are below 3:1 contrast, so every chart also has a legend and a table view.
 *
 * Plain hex, not the CSS variables: the chart library mixes and fades colours
 * itself and can't read `oklch()` or `var()`.
 */
export interface ChartTheme {
  surface: string;
  /** Text: values and titles. */
  ink: string;
  /** Text: axis labels and notes. */
  inkMuted: string;
  gridLine: string;
  axisLine: string;
  /** The tremor estimate: MedNova violet. */
  tremor: string;
  dyskinesia: string;
  dose: string;
  /** A missed dose. A status colour, always shown with a label. */
  missed: string;
  /** A comparison series, e.g. the first week, kept quieter than the main one. */
  comparison: string;
  fontFamily: string;
}

const FONT = "'Geist Variable', system-ui, sans-serif";

export const CHART_THEMES: Record<'light' | 'dark', ChartTheme> = {
  light: {
    surface: '#ffffff',
    ink: '#0b0b0b',
    inkMuted: '#6b6a66',
    gridLine: '#e8e7e1',
    axisLine: '#c3c2b7',
    tremor: '#6250d6',
    dyskinesia: '#e87ba4',
    dose: '#eda100',
    missed: '#d03b3b',
    comparison: '#9a9893',
    fontFamily: FONT,
  },
  dark: {
    surface: '#0a0a0a',
    ink: '#f0efec',
    inkMuted: '#a3a29b',
    gridLine: '#262624',
    axisLine: '#383835',
    tremor: '#9085e9',
    dyskinesia: '#d55181',
    dose: '#c98500',
    missed: '#e66767',
    comparison: '#7a7973',
    fontFamily: FONT,
  },
};

/** The chart colours for the current light or dark setting. */
export function useChartTheme(): ChartTheme {
  return CHART_THEMES[useColorScheme()];
}

/** A colour with transparency, for bands and fills: ("#6250d6", 0.2) → "#6250d633". */
export function withAlpha(hex: string, alpha: number): string {
  const byte = Math.round(Math.min(1, Math.max(0, alpha)) * 255);
  return `${hex}${byte.toString(16).padStart(2, '0')}`;
}
