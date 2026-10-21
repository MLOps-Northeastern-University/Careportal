import { Navigate, type RouteObject } from 'react-router';
import { LoadingState } from '@/components/states/LoadingState';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { PatientsLayout } from '@/pages/PatientsLayout';
import { SelectPatientPrompt } from '@/pages/SelectPatientPrompt';
import { AppLayout } from './AppLayout';
import { RouteError } from './RouteError';

/** Every page of the portal. URLs carry only random patient IDs, never names. */
export const routes: RouteObject[] = [
  {
    path: '/',
    element: <AppLayout />,
    errorElement: <RouteError />,
    // Shown for a moment on a first visit straight to a page that loads on demand.
    hydrateFallbackElement: <LoadingState />,
    children: [
      { index: true, element: <Navigate to="/patients" replace /> },
      {
        path: 'patients',
        element: <PatientsLayout />,
        children: [
          { index: true, element: <SelectPatientPrompt /> },
          // Loaded when first opened, so the patient list shows sooner.
          {
            path: ':patientId',
            lazy: async () => ({ Component: (await import('@/pages/PatientPage')).PatientPage }),
          },
        ],
      },
      {
        path: 'account',
        lazy: async () => ({ Component: (await import('@/pages/AccountPage')).AccountPage }),
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];
