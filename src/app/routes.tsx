import { Navigate, type RouteObject } from 'react-router';
import { LoadingState } from '@/components/states/LoadingState';
import { HomeRedirect, RequireArea, RequireSignIn } from '@/features/auth';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { PatientsLayout } from '@/pages/PatientsLayout';
import { ResetPasswordPage } from '@/pages/ResetPasswordPage';
import { SelectPatientPrompt } from '@/pages/SelectPatientPrompt';
import { SignInPage } from '@/pages/SignInPage';
import { AppLayout } from './AppLayout';
import { RouteError } from './RouteError';

/**
 * Every page of the portal. URLs carry only random patient IDs, never names.
 * Pages other than the patient list load their code when first opened.
 */
export const routes: RouteObject[] = [
  { path: '/sign-in', element: <SignInPage />, errorElement: <RouteError /> },
  { path: '/sign-in/reset', element: <ResetPasswordPage />, errorElement: <RouteError /> },
  {
    path: '/',
    element: (
      <RequireSignIn>
        <AppLayout />
      </RequireSignIn>
    ),
    errorElement: <RouteError />,
    // Shown for a moment on a first visit straight to a page that loads on demand.
    hydrateFallbackElement: <LoadingState />,
    children: [
      { index: true, element: <HomeRedirect /> },
      {
        element: <RequireArea area="patients" />,
        children: [
          {
            path: 'patients/new',
            lazy: async () => ({
              Component: (await import('@/pages/RegisterPatientPage')).RegisterPatientPage,
            }),
          },
          {
            path: 'inbox',
            lazy: async () => ({ Component: (await import('@/pages/InboxPage')).InboxPage }),
          },
          {
            path: 'appointments',
            lazy: async () => ({
              Component: (await import('@/pages/AppointmentsPage')).AppointmentsPage,
            }),
          },
          {
            path: 'patients',
            element: <PatientsLayout />,
            children: [
              { index: true, element: <SelectPatientPrompt /> },
              {
                path: ':patientId',
                lazy: async () => ({
                  Component: (await import('@/pages/PatientPage')).PatientPage,
                }),
              },
              {
                path: ':patientId/care-plan',
                lazy: async () => ({
                  Component: (await import('@/pages/CarePlanPage')).CarePlanPage,
                }),
              },
              {
                path: ':patientId/visits/:visitId',
                lazy: async () => ({
                  Component: (await import('@/pages/VisitPage')).VisitPage,
                }),
              },
              {
                path: ':patientId/messages',
                lazy: async () => ({
                  Component: (await import('@/pages/PatientMessagesPage')).PatientMessagesPage,
                }),
              },
            ],
          },
        ],
      },
      {
        path: 'admin',
        element: <RequireArea area="admin" />,
        children: [
          { index: true, element: <Navigate to="/admin/staff" replace /> },
          {
            path: 'staff',
            lazy: async () => ({
              Component: (await import('@/pages/admin/AdminStaffPage')).AdminStaffPage,
            }),
          },
          {
            path: 'audit',
            lazy: async () => ({
              Component: (await import('@/pages/admin/AdminAuditPage')).AdminAuditPage,
            }),
          },
          {
            path: 'monitoring',
            lazy: async () => ({
              Component: (await import('@/pages/admin/AdminMonitoringPage')).AdminMonitoringPage,
            }),
          },
          // The phone models moved into Monitoring, as its last tab.
          { path: 'models', element: <Navigate to="/admin/monitoring?tab=phone" replace /> },
          {
            path: 'settings',
            lazy: async () => ({
              Component: (await import('@/pages/admin/AdminSettingsPage')).AdminSettingsPage,
            }),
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
