import { SettingsForm } from '@/features/admin';
import { PageHeader } from '@/components/PageHeader';
import { useDocumentTitle } from '@/hooks/use-document-title';
import { useNow } from '@/hooks/use-now';

export function AdminSettingsPage() {
  useDocumentTitle('Settings · MedNova');
  const now = useNow();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        description="The clinic's details and the defaults new patients start with."
      />
      <SettingsForm now={now} />
    </div>
  );
}
