import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ChartOption } from './types';

// The test setup replaces EChart everywhere else; here the real one is under test,
// with the chart library itself replaced, since jsdom can't lay out a chart.
vi.unmock('@/components/charts/EChart');

const chart = vi.hoisted(() => ({
  setOption: vi.fn<(option: unknown, opts: unknown) => void>(),
  resize: vi.fn<() => void>(),
  dispose: vi.fn<() => void>(),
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
});
