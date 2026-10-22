import type { ReactNode } from 'react';
import { PageHeader } from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableRow } from '@/components/ui/table';
import { ROLE_LABELS, useAuth, useSignedInUser } from '@/features/auth';
import { useDocumentTitle } from '@/hooks/use-document-title';
import { buildInfo } from '@/lib/buildInfo';

function Rows({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <Table>
      <TableBody>
        {rows.map(([label, value]) => (
          <TableRow key={label}>
            <TableHead scope="row">{label}</TableHead>
            <TableCell>{value}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export function AccountPage() {
  useDocumentTitle('Account · MedNova');
  const user = useSignedInUser();
  const { signOut } = useAuth();

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <PageHeader title="Account" />
      <div className="grid max-w-3xl gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>
              <h2>Signed in as</h2>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <Rows
              rows={[
                ['Name', user.displayName],
                ['Email', user.email],
                ['Role', ROLE_LABELS[user.role]],
              ]}
            />
            <p className="text-sm text-muted-foreground">
              Roles are given by an admin. Closing this tab also signs you out.
            </p>
            <Button variant="outline" onClick={() => void signOut()}>
              Sign out
            </Button>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>
              <h2>About this build</h2>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Rows
              rows={[
                ['Version', buildInfo.version],
                [
                  'Commit',
                  <span key="commit" className="font-mono">
                    {buildInfo.commit}
                  </span>,
                ],
              ]}
            />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
