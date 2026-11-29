import { BarChart, LineChart, ScatterChart } from 'echarts/charts';
import {
  DataZoomInsideComponent,
  GridComponent,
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
  // Zooming the timeline in, by scrolling or pinching on it.
  DataZoomInsideComponent,
  // SVG rather than canvas: sharp at any zoom, and lighter for charts this size.
  SVGRenderer,
]);

export { echarts };
