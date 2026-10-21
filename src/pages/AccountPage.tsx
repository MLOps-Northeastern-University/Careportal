import { Paper, Stack, Table, Title } from '@mantine/core';
import { useDocumentTitle } from '@mantine/hooks';
import { buildInfo } from '../lib/buildInfo';

export function AccountPage() {
  useDocumentTitle('Account · MedNova');

  return (
    <Stack>
      <Title order={1}>Account</Title>
      <Paper withBorder p="md" maw={480}>
        <Title order={2} size="h4" mb="sm">
          About this build
        </Title>
        <Table>
          <Table.Tbody>
            <Table.Tr>
              <Table.Th scope="row">Version</Table.Th>
              <Table.Td>{buildInfo.version}</Table.Td>
            </Table.Tr>
            <Table.Tr>
              <Table.Th scope="row">Commit</Table.Th>
              <Table.Td>{buildInfo.commit}</Table.Td>
            </Table.Tr>
          </Table.Tbody>
        </Table>
      </Paper>
    </Stack>
  );
}
