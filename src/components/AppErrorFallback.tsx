import type { FallbackProps } from 'react-error-boundary';
import { Button } from '@/components/ui/button';
import { describeError } from '@/lib/errors';

/** Shown instead of a blank page when the app crashes. */
export function AppErrorFallback({ error, resetErrorBoundary }: FallbackProps) {
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-4 px-6 py-16">
      <h1 className="text-2xl font-semibold tracking-tight">Something went wrong</h1>
      <p className="text-muted-foreground">
        The portal hit an unexpected error. Reload the page to continue. Anything you hadn&apos;t
        saved may need to be entered again.
      </p>
      {/* Error details help developers but can contain internals, so production builds hide them. */}
      {import.meta.env.DEV && (
        <pre className="overflow-x-auto rounded-lg bg-muted p-3 text-sm">
          {describeError(error)}
        </pre>
      )}
      <div className="flex gap-2">
        <Button onClick={() => window.location.reload()}>Reload</Button>
        <Button variant="outline" onClick={resetErrorBoundary}>
          Try again
        </Button>
      </div>
    </div>
  );
}
