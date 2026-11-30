import { describe, expect, it } from 'vitest';
import { CHART_THEMES } from '@/components/charts/theme';
import type { DoseResponse, MonitoringDay, MonitoringTrend } from '../model/monitoring';
import { describeOnWindow, doseResponseChart, formatFromDose, onWindow } from './doseResponse';
import { offTimeTrendChart } from './offTimeTrend';
import {
  axisTimes,
  offHours,
  placeDoses,
  stepFor,
  stepName,
  timelineChart,
  timelineHours,
  WHOLE_DAY,
  zoomPoints,
} from './timeline';

const theme = CHART_THEMES.light;
const at = (time: string) => new Date(`2026-10-21T${time}:00Z`);

const day: MonitoringDay = {
  day: '2026-10-21',
  timezone: 'UTC',
  intervalMinutes: 10,
  offThreshold: 2,
  symptoms: [
    {
      start: at('06:00'),
      tremor: 3.2,
      tremorLow: 2.9,
      tremorHigh: 3.5,
      dyskinesia: 0,
      provisional: false,
    },
    {
      start: at('06:10'),
      tremor: 3.0,
      tremorLow: 2.7,
      tremorHigh: 3.3,
      dyskinesia: 0,
      provisional: false,
    },
    {
      start: at('08:00'),
      tremor: 0.6,
      tremorLow: 0.4,
      tremorHigh: 0.9,
      dyskinesia: 0.6,
      provisional: false,
    },
  ],
  doses: [
    { medicineName: 'Levodopa/Carbidopa', scheduledFor: '07:00', takenAt: at('07:08') },
    { medicineName: 'Levodopa/Carbidopa', scheduledFor: '11:00', takenAt: null },
    { medicineName: 'Levodopa/Carbidopa', scheduledFor: '15:00', takenAt: null },
  ],
  checkIns: [{ requestedAt: at('08:05'), answeredAt: at('08:09') }],
  complete: false,
  windows: null,
};
const now = at('13:00');

describe('placeDoses', () => {
  it('puts a taken dose at when it was taken, and a missed one at when it was due', () => {
    expect(
      placeDoses(day, now).map(({ state, minute, label }) => ({ state, minute, label })),
    ).toEqual([
      { state: 'taken', minute: 7 * 60 + 8, label: '7 am' },
      { state: 'missed', minute: 11 * 60, label: '11 am missed' },
      { state: 'upcoming', minute: 15 * 60, label: '3 pm' },
    ]);
  });

  it('gives a dose an hour before calling it missed', () => {
    const states = placeDoses(day, at('11:30')).map((d) => d.state);
    expect(states).toEqual(['taken', 'upcoming', 'upcoming']);
  });

  it('calls every untaken dose missed once the day is over', () => {
    const states = placeDoses({ ...day, complete: true }, now).map((d) => d.state);
    expect(states).toEqual(['taken', 'missed', 'missed']);
  });
});

describe('timelineChart', () => {
  it('sums up the day for screen readers', () => {
    expect(offHours(day)).toBeCloseTo(20 / 60);
    expect(timelineChart(day, 'Today', now, theme).label).toBe(
      'Symptom timeline, Today: above the OFF threshold for 0.3 h of 0.5 h recorded. 1 of 2 doses due so far taken.',
    );
  });

  it('breaks the line where the watch was off, instead of joining across the gap', () => {
    const { option } = timelineChart(day, 'Today', now, theme);
    const tremor = (option.series as { name: string; data: unknown[] }[]).find(
      (s) => s.name === 'Tremor estimate',
    );
    expect(tremor?.data).toEqual([
      [365, 3.2],
      [375, 3.0],
      [385, null],
      [485, 0.6],
    ]);
  });

  it('marks each dose, the OFF threshold and now', () => {
    const { option } = timelineChart(day, 'Today', now, theme);
    const series = option.series as { name: string; markLine?: { data: unknown[] } }[];
    const marks = series.find((s) => s.name === 'Tremor estimate')?.markLine?.data as {
      xAxis?: number;
      yAxis?: number;
      label: { formatter?: string; show?: boolean };
      lineStyle: { color: string; type: string };
    }[];

    expect(marks.map((m) => m.label.formatter ?? 'threshold')).toEqual([
      'threshold',
      '7 am',
      '11 am missed',
      '3 pm',
      'Now',
    ]);
    expect(marks[2]?.lineStyle).toMatchObject({ color: theme.missed, type: 'dashed' });
    expect(marks.at(-1)?.xAxis).toBe(13 * 60);
  });

  it('adds a legend entry only for the kinds of dose the day has', () => {
    const complete = timelineChart({ ...day, complete: true }, 'Yesterday', now, theme);
    expect(complete.legend.map((l) => l.label)).toContain('Dose missed');
    expect(complete.legend.map((l) => l.label)).not.toContain('Dose to come');
  });
});

describe('timelineHours', () => {
  it('averages each hour for the table, saying when the watch was off', () => {
    const hours = timelineHours(day, now);
    expect(hours[0]).toEqual({ hour: '6 am', tremor: 3.1, dyskinesia: 0, doses: [] });
    expect(hours[1]).toEqual({
      hour: '7 am',
      tremor: null,
      dyskinesia: null,
      doses: ['Levodopa/Carbidopa (7 am): taken 7:08 am'],
    });
    expect(hours[5]?.doses).toEqual(['Levodopa/Carbidopa (11 am): missed']);
    expect(hours).toHaveLength(17);
  });
});

describe('dose response', () => {
  const point = (minutes: number, tremor: number) => ({
    minutes,
    tremor,
    tremorLow: tremor - 0.3,
    tremorHigh: tremor + 0.3,
  });
  const response: DoseResponse = {
    medicineName: 'Levodopa/Carbidopa',
    periodDays: 14,
    dosesCounted: 56,
    offThreshold: 2,
    points: [
      point(-30, 3),
      point(0, 3.2),
      point(30, 1.5),
      point(60, 0.5),
      point(180, 1.8),
      point(210, 3),
    ],
    baselinePoints: [point(0, 3), point(30, 1.4), point(210, 1.5), point(240, 3)],
  };

  it('labels time from the dose', () => {
    expect([-60, 0, 30, 90, 180].map(formatFromDose)).toEqual([
      '−1 h',
      'Dose',
      '+30 min',
      '+1 h 30 min',
      '+3 h',
    ]);
  });

  it('finds how long a dose keeps the patient ON, now and in the first week', () => {
    expect(onWindow(response.points, 2)).toEqual({ from: 30, to: 180 });
    expect(describeOnWindow(response)).toBe(
      'ON from about 30 min to 3 h after a dose (first week: to 3 h 30 min).',
    );
  });

  it('says when doses are not working at all', () => {
    expect(describeOnWindow({ ...response, points: [point(30, 3), point(60, 2.5)] })).toBe(
      'Doses are not bringing the estimate below the OFF threshold.',
    );
  });

  it('leaves the first week out of the chart until there is one', () => {
    const chart = doseResponseChart({ ...response, baselinePoints: null }, theme);
    expect(chart.legend.map((l) => l.label)).not.toContain('First week');
    expect(chart.label).toContain('over 56 doses');
  });
});

describe('offTimeTrendChart', () => {
  const trend: MonitoringTrend = {
    timezone: 'UTC',
    offHoursBaseline: 2.2,
    days: [
      { day: '2026-10-19', offHours: 3.4, dyskinesiaHours: 0.6, wearTime: 0.9 },
      { day: '2026-10-20', offHours: null, dyskinesiaHours: null, wearTime: 0.3 },
      { day: '2026-10-21', offHours: 3.6, dyskinesiaHours: 0.8, wearTime: 0.95 },
    ],
  };

  it('leaves no bar on a day the watch was hardly worn', () => {
    const { option } = offTimeTrendChart(trend, theme);
    const [bars] = option.series as { data: unknown[] }[];
    expect(bars?.data).toEqual([3.4, '-', 3.6]);
  });

  it('names the first-week average in the legend, with its value', () => {
    const chart = offTimeTrendChart(trend, theme);
    expect(chart.legend.map((l) => l.label)).toEqual([
      'OFF time a day',
      'First-week average, 2.2 h',
    ]);
    expect(chart.label).toBe(
      'Daily OFF time over 3 days. Last 7 days average 3.5 h. First-week average 2.2 h.',
    );
  });
});

describe('the zoomed timeline', () => {
  // 6:00 to 6:01 in 10-second windows, and nothing again until 8:00 (the hour the phone scored).
  const windowed: MonitoringDay = {
    ...day,
    windows: {
      windowSeconds: 10,
      offsets: [0, 10, 20, 30, 40, 50].map((s) => 6 * 3600 + s),
      tremor: [1, 2, 3, 4, 3, 2],
    },
  };

  it('groups finer the further in the view is zoomed', () => {
    expect(stepFor(WHOLE_DAY)).toBe(10);
    expect(stepFor({ start: 360, end: 600 })).toBe(5);
    expect(stepFor({ start: 360, end: 420 })).toBe(1);
    expect(stepFor({ start: 360, end: 365 })).toBeCloseTo(1 / 6);
    expect([10, 1, 1 / 6].map(stepName)).toEqual(['10 minutes', 'minute', '10-second window']);
  });

  it("averages each step's windows, with the lowest and highest as its range", () => {
    const [first] = zoomPoints(windowed, { start: 360, end: 420 }) ?? [];
    expect(first).toMatchObject({ minute: 360.5, width: 1, low: 1, high: 4, windows: 6 });
    expect(first?.mean).toBeCloseTo(2.5);
    const single = zoomPoints(windowed, { start: 360, end: 362 }) ?? [];
    expect(single.slice(0, 2).map((p) => [p.mean, p.windows])).toEqual([
      [1, 1],
      [2, 1],
    ]);
  });

  it('keeps an hour scored only as a whole, and has nothing without windows', () => {
    const points = zoomPoints(windowed, WHOLE_DAY) ?? [];
    // 6:00's windows, then 8:00's interval: 6:00 and 6:10's intervals are in a windowed hour.
    expect(points.map((p) => [p.minute, p.windows])).toEqual([
      [365, 6],
      [485, 0],
    ]);
    expect(zoomPoints(day, WHOLE_DAY)).toBeNull();
  });

  it('labels the band as the range within each step, and keeps the view it was given', () => {
    const chart = timelineChart(windowed, 'Today', now, theme, { start: 360, end: 420 });
    expect(chart.legend.map((item) => item.label)).toContain('Range within each minute');
    expect(chart.option.dataZoom).toEqual([
      expect.objectContaining({ startValue: 360, endValue: 420 }),
    ]);
    expect(timelineChart(day, 'Today', now, theme).legend.map((i) => i.label)).toContain(
      'Model uncertainty',
    );
  });

  it('puts the time labels on round times, wherever the zoom starts', () => {
    expect(axisTimes(WHOLE_DAY)).toEqual([360, 480, 600, 720, 840, 960, 1080, 1200, 1320]);
    expect(axisTimes({ start: 482, end: 600 })).toEqual([
      490, 500, 510, 520, 530, 540, 550, 560, 570, 580, 590, 600,
    ]);
  });
});
