import { AuditLog } from '@/features/admin';
import { PageHeader } from '@/components/PageHeader';
import { useDocumentTitle } from '@/hooks/use-document-title';
import { useNow } from '@/hooks/use-now';

export function AdminAuditPage() {
  useDocumentTitle('Audit log · MedNova');
  const now = useNow();

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <PageHeader
        title="Audit log"
        description="Who viewed or changed what, and when. Nobody can edit it. Patients appear by ID only."
      />
      <AuditLog now={now} />
    </div>
  );
}
