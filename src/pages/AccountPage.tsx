import { PageHeader } from '@/components/PageHeader';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableRow } from '@/components/ui/table';
import { useDocumentTitle } from '@/hooks/use-document-title';
import { buildInfo } from '@/lib/buildInfo';

export function AccountPage() {
  useDocumentTitle('Account · MedNova');

  return (
    <div className="space-y-6">
      <PageHeader title="Account" />
      <Card className="max-w-md">
        <CardHeader>
          <CardTitle>
            <h2>About this build</h2>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableBody>
              <TableRow>
                <TableHead scope="row">Version</TableHead>
                <TableCell>{buildInfo.version}</TableCell>
              </TableRow>
              <TableRow>
                <TableHead scope="row">Commit</TableHead>
                <TableCell className="font-mono">{buildInfo.commit}</TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
