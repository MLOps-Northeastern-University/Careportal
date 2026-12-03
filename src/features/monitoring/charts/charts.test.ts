import { describe, expect, it } from 'vitest';
import { CHART_THEMES } from '@/components/charts/theme';
import type { DoseResponse, MonitoringDay, MonitoringTrend } from '../model/monitoring';
import { describeOnWindow, doseResponseChart, formatFromDose, onWindow } from './doseResponse';
import { offTimeTrendChart } from './offTimeTrend';
import {
  asleepStretches,
  axisTimes,
  isWholeDay,
  kinesiaAnswer,
  offHours,
  placeCheckIns,
  placeDoses,
  stepFor,
  stepName,
  timelineChart,
  timelineHours,
  viewAround,
  WHOLE_DAY,
  dragView,
  nights,
  panView,
  wholeRange,
  zoomPoints,
  zoomAround,
  zoomView,
  type TimelineRange,
} from './timeline';

const theme = CHART_THEMES.light;
const at = (time: string) => new Date(`2026-10-21T${time}:00Z`);

const day: MonitoringDay = {
  day: '2026-10-21',
  timezone: 'UTC',
  intervalMinutes: 10,
  offCutoff: 0.5,
  symptoms: [
    {
      start: at('06:00'),
      off: 0.8,
      offLow: 0.72,
      offHigh: 0.88,
      dyskinesia: 0,
      asleep: 0,
      tremor: 1.4,
      provisional: false,
    },
    {
      start: at('06:10'),
      off: 0.75,
      offLow: 0.68,
      offHigh: 0.82,
      dyskinesia: 0,
      asleep: 0,
      tremor: 1.2,
      provisional: false,
    },
    {
      start: at('08:00'),
      off: 0.15,
      offLow: 0.1,
      offHigh: 0.22,
      dyskinesia: 0.6,
      asleep: 0,
      tremor: null,
      provisional: false,
    },
  ],
  doses: [
    {
      medicineName: 'Levodopa/Carbidopa',
      scheduledFor: '07:00',
      takenAt: at('07:08'),
      skipped: false,
    },
    { medicineName: 'Levodopa/Carbidopa', scheduledFor: '11:00', takenAt: null, skipped: false },
    { medicineName: 'Levodopa/Carbidopa', scheduledFor: '15:00', takenAt: null, skipped: false },
  ],
  checkIns: [
    { requestedAt: at('08:05'), answeredAt: at('08:09'), kinesia: -1, tremor: 1, asleep: false },
    { requestedAt: at('10:00'), answeredAt: null, kinesia: null, tremor: null, asleep: null },
  ],
  complete: false,
  windows: null,
};
const now = at('13:00');
const today = { dayName: () => 'Today' };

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

  it('tells a late dose and a skipped one from one taken on time or missed', () => {
    const doses = placeDoses(
      {
        ...day,
        doses: [
          {
            medicineName: 'Rasagiline',
            scheduledFor: '07:00',
            takenAt: at('07:25'),
            skipped: false,
          },
          {
            medicineName: 'Rasagiline',
            scheduledFor: '09:00',
            takenAt: at('10:05'),
            skipped: false,
          },
          { medicineName: 'Rasagiline', scheduledFor: '11:00', takenAt: null, skipped: true },
        ],
      },
      now,
    );
    expect(doses.map(({ state, label, minutesLate }) => ({ state, label, minutesLate }))).toEqual([
      { state: 'taken', label: '7 am', minutesLate: 25 },
      { state: 'late', label: '9 am late', minutesLate: 65 },
      { state: 'skipped', label: '11 am skipped', minutesLate: null },
    ]);
    const chart = timelineChart({ ...day, doses: doses.map((d) => d.dose) }, now, theme, today);
    expect(chart.doseLegend.map((l) => l.label)).toEqual(['Taken', 'Over 30 min late', 'Skipped']);
    expect(timelineHours({ ...day, doses: doses.map((d) => d.dose) }, now)[4]?.doses).toEqual([
      'Rasagiline (9 am): taken 10:05 am, 1 h 5 min late',
    ]);
  });

  it('calls every untaken dose missed once the day is over', () => {
    const states = placeDoses({ ...day, complete: true }, now).map((d) => d.state);
    expect(states).toEqual(['taken', 'missed', 'missed']);
  });
});

describe('timelineChart', () => {
  it('sums up the day for screen readers', () => {
    expect(offHours(day)).toBeCloseTo(20 / 60);
    expect(timelineChart(day, now, theme, { dayName: () => 'Today' }).label).toBe(
      'Symptom timeline, Today: over the OFF line for 0.3 h of 0.5 h recorded. 1 of 2 doses due so far taken.',
    );
  });

  it('breaks the line where the watch was off, instead of joining across the gap', () => {
    const { option } = timelineChart(day, now, theme, { dayName: () => 'Today' });
    const series = option.series as { name: string; data: unknown[] }[];
    expect(series.find((s) => s.name === 'OFF likelihood')?.data).toEqual([
      [365, 0.8],
      [375, 0.75],
      [380, null], // the end of the last worn interval
      [485, 0.15],
    ]);
    // Tremor on its own panel and scale (0–2), missing where the model gave none.
    expect(series.find((s) => s.name === 'Tremor estimate')?.data).toEqual([
      [365, 1.4],
      [375, 1.2],
      [380, null],
      [485, null],
    ]);
  });

  it("places each check-in at the patient's own answers, filled once answered", () => {
    const placed = placeCheckIns(day);
    expect(placed.map((c) => [c.minute, c.answered, c.answer, c.tremor])).toEqual([
      [8 * 60 + 9, true, 'off', 1], // slight akinesia: OFF; slight tremor
      [10 * 60, false, 'unanswered', null],
    ]);
    expect(kinesiaAnswer(-1, false)).toBe('Slight akinesia (OFF)');
    expect(kinesiaAnswer(0, false)).toBe('Good (ON)');
    expect(kinesiaAnswer(2, false)).toBe('Discomforting dyskinesia');
    expect(kinesiaAnswer(null, true)).toBe('Asleep');
  });

  it('shades sleep, and names it only when there is some', () => {
    const asleep: MonitoringDay = {
      ...day,
      symptoms: day.symptoms.map((s, i) => ({ ...s, asleep: i < 2 ? 0.9 : 0 })),
    };
    const points = timelineChart(asleep, now, theme, { dayName: () => 'Today' }).legend.map(
      (l) => l.label,
    );
    expect(points).toContain('Asleep');
    expect(
      timelineChart(day, now, theme, { dayName: () => 'Today' }).legend.map((l) => l.label),
    ).not.toContain('Asleep');
  });

  it('puts each dose in its lane, labelled, with a line for the one taken; the OFF line and now', () => {
    const { option } = timelineChart(day, now, theme, today);
    const series = option.series as {
      name: string;
      data: { value: [number, string]; label: { formatter?: string }; itemStyle: object }[];
      markLine?: { data: unknown[] };
    }[];
    const doses = series.find((s) => s.name === 'Doses')?.data ?? [];
    expect(doses.map((d) => [d.value, d.label.formatter])).toEqual([
      [[7 * 60 + 8, 'Doses'], '7 am'],
      [[11 * 60, 'Doses'], '11 am missed'],
      [[15 * 60, 'Doses'], '3 pm'],
    ]);
    expect(doses[1]?.itemStyle).toMatchObject({ borderColor: theme.missed });
    const offMarks = series.find((s) => s.name === 'OFF likelihood')?.markLine?.data as {
      yAxis?: number;
    }[];
    expect(offMarks[0]?.yAxis).toBe(0.5);
    // On the main panel, tremor: a line for the dose taken, and now.
    const marks = series.find((s) => s.name === 'Tremor estimate')?.markLine?.data as {
      xAxis?: number;
      label: { formatter?: string };
    }[];
    expect(marks.map((m) => m.xAxis)).toEqual([7 * 60 + 8, 13 * 60]);
    expect(marks.at(-1)?.label.formatter).toBe('Now');
  });

  it('colours each check-in by what the patient said, in its own lane', () => {
    const { option, checkInLegend } = timelineChart(day, now, theme, today);
    const series = option.series as { name: string; data: { itemStyle: { color: string } }[] }[];
    const dots = series.find((s) => s.name === 'Check-ins')?.data ?? [];
    expect(dots.map((d) => d.itemStyle.color)).toEqual([theme.palette[4], theme.surface]);
    expect(checkInLegend.map((l) => l.label)).toEqual([
      'OFF',
      'Dyskinesia',
      'Fine (ON)',
      'Not answered',
    ]);
  });

  it('adds a legend entry only for the kinds of dose the day has', () => {
    const complete = timelineChart({ ...day, complete: true }, now, theme, {
      dayName: () => 'Yesterday',
    });
    expect(complete.doseLegend.map((l) => l.label)).toContain('Missed');
    expect(complete.doseLegend.map((l) => l.label)).not.toContain('To come');
  });
});

describe('timelineHours', () => {
  it('averages each hour for the table, saying when the watch was off', () => {
    const hours = timelineHours(day, now);
    expect(hours[0]).toEqual({
      day: '2026-10-21',
      hour: '6 am',
      off: 0.78,
      tremor: 1.3,
      dyskinesia: 0,
      doses: [],
      checkIns: [],
    });
    expect(hours[1]).toEqual({
      day: '2026-10-21',
      hour: '7 am',
      off: null,
      tremor: null,
      dyskinesia: null,
      doses: ['Levodopa/Carbidopa (7 am): taken 7:08 am'],
      checkIns: [],
    });
    expect(hours[2]?.checkIns).toEqual(['Slight akinesia (OFF), slight tremor']);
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
      off: [0.25, 0.5, 0.75, 1, 0.75, 0.5],
      dyskinesia: [0, 0, 0, 0, 0, 0],
      asleep: [0, 0, 0, 0, 0, 0],
      tremor: [0.5, 1, null, 2, 1.5, 1],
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
    const [first] = zoomPoints(windowed, { start: 360, end: 420 });
    expect(first).toMatchObject({ minute: 360.5, width: 1, offLow: 0.25, offHigh: 1, windows: 6 });
    expect(first?.off).toBeCloseTo(0.625);
    expect(first?.tremor).toBeCloseTo(1.2); // the windows that have one: (0.5+1+2+1.5+1) / 5
    const single = zoomPoints(windowed, { start: 360, end: 362 });
    expect(single.slice(0, 3).map((p) => [p.off, p.tremor, p.windows])).toEqual([
      [0.25, 0.5, 1],
      [0.5, 1, 1],
      [0.75, null, 1],
    ]);
  });

  it('keeps an hour scored only as a whole, and uses the intervals without windows', () => {
    const points = zoomPoints(windowed, WHOLE_DAY);
    // 6:00's windows, then 8:00's interval: 6:00 and 6:10's intervals are in a windowed hour.
    expect(points.map((p) => [p.minute, p.windows])).toEqual([
      [365, 6],
      [485, 0],
    ]);
    expect(zoomPoints(day, WHOLE_DAY).map((p) => [p.minute, p.off])).toEqual([
      [365, 0.8],
      [375, 0.75],
      [485, 0.15],
    ]);
  });

  it('labels the band as the range within each step, and keeps the view it was given', () => {
    const chart = timelineChart(windowed, now, theme, { ...today, view: { start: 360, end: 420 } });
    const names = (chart.option.series as { name: string }[]).map((s) => s.name);
    expect(names).toContain('Tremor range');
    expect(chart.option.dataZoom).toEqual([
      expect.objectContaining({ type: 'inside', startValue: 360, endValue: 420 }),
    ]);
    expect(
      timelineChart(day, now, theme, { dayName: () => 'Today' }).legend.map((i) => i.label),
    ).not.toContain('Model uncertainty');
  });

  it('joins neighbouring sleep into one shaded stretch', () => {
    const points = zoomPoints(
      { ...day, symptoms: day.symptoms.map((s) => ({ ...s, asleep: 0.9 })) },
      WHOLE_DAY,
    );
    expect(asleepStretches(points)).toEqual([
      [360, 380],
      [480, 490],
    ]);
  });

  it('puts the time labels on round times, wherever the zoom starts', () => {
    expect(axisTimes(WHOLE_DAY)).toEqual([360, 480, 600, 720, 840, 960, 1080, 1200, 1320]);
    expect(axisTimes({ start: 482, end: 600 })).toEqual([
      490, 500, 510, 520, 530, 540, 550, 560, 570, 580, 590, 600,
    ]);
  });
});

describe('zooming', () => {
  it('zooms around the middle of the view, inside the waking day', () => {
    expect(zoomView({ start: 600, end: 720 }, 0.5)).toEqual({ start: 630, end: 690 });
    expect(zoomView({ start: 600, end: 720 }, 2)).toEqual({ start: 540, end: 780 });
    // Out past the day's edges: moved back inside, and never wider than the day.
    expect(zoomView({ start: 360, end: 480 }, 2)).toEqual({ start: 360, end: 600 });
    expect(isWholeDay(zoomView(WHOLE_DAY, 4))).toBe(true);
  });

  it('centres a preset on a minute, but never narrower than the smallest view', () => {
    expect(viewAround(720, 60)).toEqual({ start: 690, end: 750 });
    expect(viewAround(1375, 180)).toEqual({ start: 1200, end: 1380 }); // near 11 pm: kept inside
    expect(viewAround(700, 0.5).end - viewAround(700, 0.5).start).toBe(2);
  });
});

describe('several days on one axis', () => {
  const yesterday: MonitoringDay = {
    ...day,
    day: '2026-10-20',
    complete: true,
    symptoms: day.symptoms.map((s) => ({ ...s, start: new Date(s.start.getTime() - 86_400_000) })),
    doses: [
      {
        medicineName: 'Levodopa/Carbidopa',
        scheduledFor: '07:00',
        takenAt: new Date('2026-10-20T07:05:00Z'),
        skipped: false,
      },
    ],
    checkIns: [],
  };
  const range: TimelineRange = { firstDay: '2026-10-20', dayCount: 2, days: [day, yesterday] };

  it("places each day's hours a day apart, from the first day's midnight", () => {
    const points = zoomPoints(range, wholeRange(2));
    expect(points.map((p) => p.minute)).toEqual([
      365,
      375,
      485,
      1440 + 365,
      1440 + 375,
      1440 + 485,
    ]);
    expect(placeDoses(range, now).map((d) => [d.day, d.minute])).toEqual([
      ['2026-10-21', 1440 + 7 * 60 + 8],
      ['2026-10-21', 1440 + 11 * 60],
      ['2026-10-21', 1440 + 15 * 60],
      ['2026-10-20', 7 * 60 + 5],
    ]);
    expect(nights(2)).toEqual([[23 * 60, 1440 + 6 * 60]]);
  });

  it('names and sums up the days in view, with the day lines and nights', () => {
    const names = { dayName: (d: string) => (d === '2026-10-21' ? 'Today' : 'Yesterday') };
    const both = timelineChart(range, now, theme, names);
    expect(both.label).toBe(
      'Symptom timeline, Yesterday to Today: over the OFF line for 0.7 h of 1 h recorded. 2 of 3 doses due so far taken.',
    );
    const offSeries = (
      both.option.series as { name: string; markArea: { data: unknown[] } }[]
    ).find((s) => s.name === 'OFF likelihood');
    expect(offSeries?.markArea.data).toHaveLength(1); // the night between the two days
    // Over days: no range band, and no labels by the doses.
    expect((both.option.series as { name: string }[]).map((s) => s.name)).not.toContain(
      'Tremor range',
    );
    const series = both.option.series as { name: string; data: { label: { show?: boolean } }[] }[];
    expect(series.find((s) => s.name === 'Doses')?.data[0]?.label.show).toBe(false);
    const one = timelineChart(range, now, theme, { ...names, view: { start: 360, end: 1380 } });
    expect(one.label).toMatch(/^Symptom timeline, Yesterday: .* 1 of 1 doses/);
    expect(timelineHours(range, now).map((h) => h.day)).toEqual([
      ...Array<string>(17).fill('2026-10-20'),
      ...Array<string>(17).fill('2026-10-21'),
    ]);
  });

  it('steps through the days and keeps inside them', () => {
    const bounds = wholeRange(7);
    expect(bounds).toEqual({ start: 360, end: 6 * 1440 + 1380 });
    expect(stepFor(bounds)).toBe(60);
    expect(stepFor({ start: 360, end: 2 * 1440 + 1380 })).toBe(30);
    expect(panView({ start: 360, end: 1380 }, 1440, bounds)).toEqual({ start: 1800, end: 2820 });
    expect(panView({ start: 360, end: 1380 }, -1440, bounds)).toEqual({ start: 360, end: 1380 });
    expect(zoomView(bounds, 2, bounds)).toEqual(bounds);
    expect(axisTimes({ start: 360, end: 2 * 1440 + 1380 })).not.toContain(1440);
  });
});

describe('doses close together', () => {
  it('says both times by the first, and sets the other just after it', () => {
    const close: MonitoringDay = {
      ...day,
      doses: [
        {
          medicineName: 'Levodopa/Carbidopa',
          scheduledFor: '07:00',
          takenAt: at('08:02'),
          skipped: false,
        },
        { medicineName: 'Rasagiline', scheduledFor: '08:00', takenAt: at('08:05'), skipped: false },
      ],
    };
    const series = timelineChart(close, now, theme, today).option.series as {
      name: string;
      data: { label: { show?: boolean; formatter?: string }; symbolOffset: number[] }[];
    }[];
    const doses = series.find((s) => s.name === 'Doses')?.data ?? [];
    expect(doses.map((d) => [d.label.formatter ?? null, d.symbolOffset[0]])).toEqual([
      ['7 am late, 8 am', 0],
      [null, 18],
    ]);
  });
});

describe('the week strip', () => {
  const bounds = wholeRange(7);
  const last = { start: 6 * 1440 + 360, end: 6 * 1440 + 1380 };

  it('moves the box, or zooms by pulling an edge, inside the days', () => {
    expect(dragView('move', last, -1440, bounds)).toEqual({
      start: 5 * 1440 + 360,
      end: 5 * 1440 + 1380,
    });
    expect(dragView('start', last, -1440, bounds)).toEqual({
      start: 5 * 1440 + 360,
      end: last.end,
    });
    expect(dragView('end', last, -2000, bounds)).toEqual({
      start: last.start,
      end: last.start + 2,
    });
    expect(dragView('move', last, 5000, bounds)).toEqual(last); // already at the end
  });

  it('zooms around the pointer with the wheel', () => {
    const zoomed = zoomAround(last, last.start, 0.5, bounds);
    expect(zoomed).toEqual({ start: last.start, end: last.start + 510 });
    expect(zoomAround(last, last.start, 100, bounds)).toEqual(bounds);
  });
});
