import { ModelCards } from '@/features/admin';
import { PageHeader } from '@/components/PageHeader';
import { useDocumentTitle } from '@/hooks/use-document-title';
import { useNow } from '@/hooks/use-now';

export function AdminModelsPage() {
  useDocumentTitle('Models · MedNova');
  const now = useNow();

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <PageHeader
        title="Models"
        description="The models reading the watch data: their health, and rolling new versions out step by step, or back."
      />
      <ModelCards now={now} />
    </div>
  );
}
