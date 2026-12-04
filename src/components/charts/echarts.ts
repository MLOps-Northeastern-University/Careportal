import { BarChart, LineChart, ScatterChart } from 'echarts/charts';
import {
  DataZoomInsideComponent,
  DataZoomSliderComponent,
  GridComponent,
  MarkAreaComponent,
  MarkLineComponent,
  TooltipComponent,
} from 'echarts/components';
import * as echarts from 'echarts/core';
import { SVGRenderer } from 'echarts/renderers';

// Only the parts the portal's charts use, so the chart bundle stays small.
// Adding a chart type means registering it here and in ./types.ts.
echarts.use([
  LineChart,
  BarChart,
  ScatterChart,
  GridComponent,
  TooltipComponent,
  MarkLineComponent,
  // Shaded stretches (sleep on the timeline).
  MarkAreaComponent,
  // Zooming the timeline in, by scrolling or pinching on it, or with the slider under it.
  DataZoomInsideComponent,
  DataZoomSliderComponent,
  // SVG rather than canvas: sharp at any zoom, and lighter for charts this size.
  SVGRenderer,
]);

export { echarts };
