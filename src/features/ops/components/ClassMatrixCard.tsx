import { formatPercent } from '@/lib/format';
import { cn } from '@/lib/utils';
import { CLASS_LABELS, type ClassMatrix } from '../model/ops';

/**
 * A check-in answer by model answer table (e.g. OFF, ON or dyskinetic), summed over the last
 * nights: rows are what the patient said, columns what the model said, agreement highlighted.
 */
export function ClassMatrixCard({
  title,
  description,
  caption,
  data,
  empty,
}: {
  title: string;
  description: string;
  /** For screen readers: what the table compares. */
  caption: string;
  data: ClassMatrix | null;
  /** Said instead of the table when no night has one. */
  empty: string;
}) {
  const label = (c: string) => CLASS_LABELS[c] ?? c;
  return (
    <div className="rounded-xl border bg-card p-4 sm:p-5">
      <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
      <p className="text-sm text-muted-foreground">{description}</p>
      {data && data.total > 0 ? (
        <>
          <table className="mt-4 w-full border-separate border-spacing-2 text-center text-sm">
            <caption className="sr-only">{caption}</caption>
            <thead>
              <tr>
                <td>
                  <span className="sr-only">Check-in</span>
                </td>
                {data.classes.map((c) => (
                  <th key={c} scope="col" className="font-medium text-muted-foreground">
                    Model: {label(c)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.classes.map((c, row) => (
                <tr key={c}>
                  <th scope="row" className="text-right font-medium text-muted-foreground">
                    Check-in: {label(c)}
                  </th>
                  {data.matrix[row]!.map((n, col) => (
                    <td
                      key={col}
                      className={cn(
                        'rounded-lg py-3 text-lg font-semibold',
                        row === col ? 'bg-primary/15' : 'bg-muted',
                      )}
                    >
                      {n}
                      <span className="block text-xs font-normal text-foreground/80">
                        {row === col ? 'agree' : 'disagree'}
                      </span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-sm">
            <span className="font-semibold">
              Balanced accuracy{' '}
              {data.balancedAccuracy === null ? '—' : formatPercent(data.balancedAccuracy)}
            </span>
            <span className="text-muted-foreground">
              {' '}
              over {data.total} hours. Each answer counts the same; chance is{' '}
              {formatPercent(1 / data.classes.length)}.
            </span>
          </p>
        </>
      ) : (
        <p className="mt-4 text-sm text-muted-foreground">{empty}</p>
      )}
    </div>
  );
}
