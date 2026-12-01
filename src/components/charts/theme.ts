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
  /** MedNova green: the main series on the admin charts. */
  brand: string;
  /** A warning line or bar (amber); with a label, never colour alone. */
  warning: string;
  /** Up to 7 series that need telling apart, in order (groups of patients, wrist features). */
  palette: readonly string[];
  fontFamily: string;
}

const FONT = "'Atkinson Hyperlegible Next Variable', system-ui, sans-serif";

export const CHART_THEMES: Record<'light' | 'dark', ChartTheme> = {
  light: {
    surface: '#ffffff',
    ink: '#121a16',
    inkMuted: '#5f6b65',
    gridLine: '#e4e9e6',
    axisLine: '#c5cec9',
    tremor: '#6250d6',
    dyskinesia: '#e87ba4',
    dose: '#eda100',
    missed: '#b42318',
    comparison: '#9a9893',
    brand: '#0e7a4f',
    warning: '#b54708',
    palette: ['#0e7a4f', '#6250d6', '#d9548a', '#b8860b', '#2a7ab0', '#7a8a82', '#a0522d'],
    fontFamily: FONT,
  },
  dark: {
    surface: '#141b18',
    ink: '#e9efec',
    inkMuted: '#8a9790',
    gridLine: '#222b27',
    axisLine: '#38453f',
    tremor: '#9085e9',
    dyskinesia: '#d55181',
    dose: '#c98500',
    missed: '#f97066',
    comparison: '#7a7973',
    brand: '#5ed4a0',
    warning: '#f5b65a',
    palette: ['#5ed4a0', '#9085e9', '#f07aa8', '#f2b632', '#6cb7e8', '#a7b3ad', '#e09a5a'],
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
