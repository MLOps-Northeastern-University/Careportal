import { isRouteErrorResponse, useRouteError } from 'react-router';
import { ErrorState } from '@/components/states/ErrorState';
import { NotFoundPage } from '@/pages/NotFoundPage';

/** Shown when a page fails to load or render. */
export function RouteError() {
  const error = useRouteError();

  if (isRouteErrorResponse(error) && error.status === 404) {
    return <NotFoundPage />;
  }

  return (
    <div className="mx-auto max-w-xl px-6 py-16">
      <ErrorState
        title="This page couldn't load"
        message="Reload to try again. If it keeps happening, contact support."
        onRetry={() => window.location.reload()}
      />
    </div>
  );
}
