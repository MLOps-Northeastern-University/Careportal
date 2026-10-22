import { PageHeader } from '@/components/PageHeader';
import { InboxList } from '@/features/messages';
import { useDocumentTitle } from '@/hooks/use-document-title';
import { useNow } from '@/hooks/use-now';

export function InboxPage() {
  useDocumentTitle('Inbox · MedNova');
  const now = useNow();

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <PageHeader
        title="Inbox"
        description="Messages from patients, those waiting for an answer first."
      />
      <InboxList now={now} />
    </div>
  );
}
