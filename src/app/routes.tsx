import { Navigate, type RouteObject } from 'react-router';
import { AccountPage } from '@/pages/AccountPage';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { PatientPage } from '@/pages/PatientPage';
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
    children: [
      { index: true, element: <Navigate to="/patients" replace /> },
      {
        path: 'patients',
        element: <PatientsLayout />,
        children: [
          { index: true, element: <SelectPatientPrompt /> },
          { path: ':patientId', element: <PatientPage /> },
        ],
      },
      { path: 'account', element: <AccountPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];
