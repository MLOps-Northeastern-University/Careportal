import { Button, Code, Container, Group, Stack, Text, Title } from '@mantine/core';
import type { FallbackProps } from 'react-error-boundary';
import { describeError } from '../lib/errors';

/** Shown instead of a blank page when the app crashes. */
export function AppErrorFallback({ error, resetErrorBoundary }: FallbackProps) {
  return (
    <Container size="sm" py="xl">
      <Stack>
        <Title order={1}>Something went wrong</Title>
        <Text>
          The portal hit an unexpected error. Reload the page to continue. Anything you hadn't saved
          may need to be entered again.
        </Text>
        {/* Error details help developers but can contain internals, so production builds hide them. */}
        {import.meta.env.DEV && <Code block>{describeError(error)}</Code>}
        <Group>
          <Button onClick={() => window.location.reload()}>Reload</Button>
          <Button variant="default" onClick={resetErrorBoundary}>
            Try again
          </Button>
        </Group>
      </Stack>
    </Container>
  );
}
