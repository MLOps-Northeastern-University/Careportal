import type { QueryClient } from '@tanstack/react-query';
import { createBrowserRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import type { AuthClient } from '@/features/auth';
import { Providers } from './Providers';
import { routes } from './routes';

const router = createBrowserRouter(routes);

interface AppProps {
  queryClient: QueryClient;
  authClient: AuthClient;
}

export function App({ queryClient, authClient }: AppProps) {
  return (
    <Providers queryClient={queryClient} authClient={authClient}>
      <RouterProvider router={router} />
    </Providers>
  );
}
