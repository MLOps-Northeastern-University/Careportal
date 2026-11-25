import type { ReactNode } from 'react';
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

interface ChartTableProps {
  caption: string;
  columns: readonly string[];
  rows: readonly (readonly ReactNode[])[];
}

/**
 * A chart's numbers as a table, folded away under the chart. Every value a chart
 * shows can be read here without a mouse, a screen or colour vision.
 */
export function ChartTable({ caption, columns, rows }: ChartTableProps) {
  return (
    <details className="group text-sm">
      <summary className="w-fit cursor-pointer rounded-sm text-muted-foreground hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
        Show as table
      </summary>
      <div className="mt-2 max-h-80 overflow-auto rounded-lg border">
        <Table>
          <TableCaption className="sr-only">{caption}</TableCaption>
          <TableHeader>
            <TableRow>
              {columns.map((column) => (
                <TableHead key={column}>{column}</TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row, index) => (
              // Rows are a fixed view of the data, never reordered, so the index is a stable key.
              <TableRow key={index}>
                {row.map((cell, column) => (
                  <TableCell key={columns[column]} className="tabular-nums">
                    {cell}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </details>
  );
}
