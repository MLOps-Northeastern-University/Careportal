import { useState } from 'react';
import { PageHeader } from '@/components/PageHeader';
import { InviteStaffDialog, StaffTable } from '@/features/admin';
import { useDocumentTitle } from '@/hooks/use-document-title';
import { useNow } from '@/hooks/use-now';

export function AdminStaffPage() {
  useDocumentTitle('Staff · MedNova');
  const now = useNow();
  const [invited, setInvited] = useState<string | null>(null);

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <PageHeader
        title="Staff"
        description="Who can use the portal, and as what. Changes apply at their next sign-in."
        actions={<InviteStaffDialog onInvited={setInvited} />}
      />
      <p aria-live="polite" className="text-sm text-muted-foreground">
        {invited && `Invite sent to ${invited}.`}
      </p>
      <StaffTable now={now} />
    </div>
  );
}
