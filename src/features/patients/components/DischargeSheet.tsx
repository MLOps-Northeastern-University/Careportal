import { PrinterIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { BrandMark } from '@/app/BrandMark';
import { Button } from '@/components/ui/button';
import { formatDateTime } from '@/lib/format';
import type { EnrollmentCode } from '../model/enrollment';

interface DischargeSheetProps {
  code: EnrollmentCode;
  patientName: string;
  /** Buttons after printing, e.g. "Open patient". Not printed. */
  actions?: ReactNode;
}

/**
 * The one-time enrollment code, large, with the steps to enroll. Shown once:
 * the portal keeps the code nowhere, so it's printed or written down now.
 * Only the name, the code, its expiry and the steps are on it.
 */
export function DischargeSheet({ code, patientName, actions }: DischargeSheetProps) {
  return (
    <div className="space-y-6">
      <div className="print:hidden" role="status">
        <p className="font-medium">{patientName} is registered.</p>
        <p className="text-sm text-muted-foreground">
          Give them this sheet now. The code is shown only once: once you leave this page, it can't
          be shown again.
        </p>
      </div>

      <article
        aria-label="Discharge sheet"
        data-print-only
        className="max-w-xl space-y-6 rounded-xl border p-6 print:max-w-none print:border-0 print:p-0"
      >
        <header className="flex items-center gap-3">
          <BrandMark size={32} />
          <div className="leading-tight">
            <p className="font-semibold">MedNova</p>
            <p className="text-sm text-muted-foreground">Parkinson&apos;s monitoring at home</p>
          </div>
        </header>

        <div className="space-y-1">
          <p className="text-sm text-muted-foreground">For</p>
          <p className="text-xl font-semibold">{patientName}</p>
        </div>

        <div className="space-y-1">
          <p className="text-sm text-muted-foreground">Your enrollment code</p>
          <p className="font-mono text-4xl font-semibold tracking-[0.2em]">{code.code}</p>
          <p className="text-sm">Use it by {formatDateTime(code.expiresAt)}. It works once.</p>
        </div>

        <ol className="list-decimal space-y-2 pl-5">
          <li>Install the CareLoop app on your phone.</li>
          <li>
            Open it, tap Get started, and enter the code above when it asks. You don&apos;t need an
            account or a password.
          </li>
          <li>Pair your watch and wear it every day, on the wrist your care team shows you.</li>
          <li>Log each dose in the app when you take it.</li>
        </ol>

        <p className="text-sm text-muted-foreground">
          Monitoring lasts {code.monitoringDays} days from when you enroll. If the code doesn&apos;t
          work, call your care team.
        </p>
        <p className="text-sm text-muted-foreground">
          Keep the app on your phone until monitoring ends. If you delete it, the code won&apos;t
          work again: call your care team for a new one.
        </p>
      </article>

      <div className="flex flex-wrap gap-2 print:hidden">
        <Button onClick={() => window.print()}>
          <PrinterIcon aria-hidden="true" data-icon="inline-start" />
          Print sheet
        </Button>
        {actions}
      </div>
    </div>
  );
}
