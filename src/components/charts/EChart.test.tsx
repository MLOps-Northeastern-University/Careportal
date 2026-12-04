import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ChartOption } from './types';

// The test setup replaces EChart everywhere else; here the real one is under test,
// with the chart library itself replaced, since jsdom can't lay out a chart.
vi.unmock('@/components/charts/EChart');

// The chart's own drawing surface, for clicks anywhere on it.
const zr = vi.hoisted(() => ({
  on: vi.fn<(event: string, handler: (e: { offsetX: number; offsetY: number }) => void) => void>(),
}));
const chart = vi.hoisted(() => ({
  setOption: vi.fn<(option: unknown, opts: unknown) => void>(),
  resize: vi.fn<() => void>(),
  dispose: vi.fn<() => void>(),
  on: vi.fn<(event: string, handler: () => void) => void>(),
  getOption: vi.fn<() => unknown>(() => ({ dataZoom: [{ start: 25, end: 50 }] })),
  getZr: vi.fn<() => typeof zr>(() => zr),
  convertFromPixel: vi.fn<(finder: unknown, pixel: number[]) => number[]>(() => [630, 0]),
}));
const init = vi.hoisted(() => vi.fn<(...args: unknown[]) => typeof chart>(() => chart));
vi.mock('./echarts', () => ({ echarts: { init } }));

const { default: EChart } = await import('./EChart');

const option: ChartOption = { series: [{ type: 'line', data: [[1, 2]] }] };

describe('EChart', () => {
  it('draws the chart as SVG, labelled for screen readers', () => {
    render(<EChart option={option} label="Daily OFF time over 23 days." />);

    expect(screen.getByRole('img', { name: 'Daily OFF time over 23 days.' })).toBeInTheDocument();
    expect(init).toHaveBeenCalledWith(expect.any(HTMLDivElement), null, { renderer: 'svg' });
    expect(chart.setOption).toHaveBeenCalledWith(option, { notMerge: true });
  });

  it('replaces the whole chart when the option changes', () => {
    const { rerender } = render(<EChart option={option} label="Chart" />);
    const next: ChartOption = { series: [{ type: 'bar', data: [3] }] };

    rerender(<EChart option={next} label="Chart" />);

    expect(chart.setOption).toHaveBeenLastCalledWith(next, { notMerge: true });
    expect(init).toHaveBeenCalledOnce();
  });

  it('frees the chart when it leaves the page', () => {
    const { unmount } = render(<EChart option={option} label="Chart" />);
    unmount();
    expect(chart.dispose).toHaveBeenCalledOnce();
  });

  it('tells the page the view after the reader zooms', () => {
    const onZoom = vi.fn<(start: number, end: number) => void>();
    render(<EChart option={option} label="Chart" onZoom={onZoom} />);

    const [event, handler] = chart.on.mock.calls.at(-1) ?? [];
    expect(event).toBe('datazoom');
    handler?.();
    expect(onZoom).toHaveBeenCalledWith(25, 50);
  });

  it('tells the page where on the x axis the reader double-clicked', () => {
    const onDoubleClick = vi.fn<(x: number) => void>();
    render(<EChart option={option} label="Chart" onDoubleClick={onDoubleClick} />);

    const [event, handler] = zr.on.mock.calls.at(-1) ?? [];
    expect(event).toBe('dblclick');
    handler?.({ offsetX: 120, offsetY: 40 });
    expect(chart.convertFromPixel).toHaveBeenLastCalledWith({ xAxisIndex: 0 }, [120, 40]);
    expect(onDoubleClick).toHaveBeenCalledWith(630);
  });
});
