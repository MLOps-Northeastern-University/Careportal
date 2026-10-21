import { useEffect, useRef } from 'react';
import { echarts } from './echarts';
import type { ChartOption } from './types';

export interface EChartProps {
  option: ChartOption;
  /** What the chart shows, in one sentence, for screen readers. */
  label: string;
  className?: string;
}

/**
 * One ECharts chart. Loaded on demand through ./Chart.tsx, so the library stays
 * out of the main bundle. The default export is what React.lazy needs.
 */
export default function EChart({ option, label, className }: EChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<echarts.ECharts | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const chart = echarts.init(container, null, { renderer: 'svg' });
    chartRef.current = chart;
    // Follow the container's size, e.g. when the sidebar opens or the window resizes.
    const observer = new ResizeObserver(() => chart.resize());
    observer.observe(container);
    return () => {
      observer.disconnect();
      chart.dispose();
      chartRef.current = null;
    };
  }, []);

  useEffect(() => {
    // notMerge: each option is the whole chart, so nothing from the last one lingers.
    chartRef.current?.setOption(option, { notMerge: true });
  }, [option]);

  // role="img" with a label: screen readers hear the summary, not every SVG shape.
  // The table view under each chart has the numbers.
  return <div ref={containerRef} role="img" aria-label={label} className={className} />;
}
