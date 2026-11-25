import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { createQueryClient } from '@/app/queryClient';
import type { NewPatient } from '../model/enrollment';
import { usePatient, usePatientList, useRegisterPatient, useReplacePrescription } from './queries';

const MARIA = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e01';

function withQueryClient() {
  const queryClient = createQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return { queryClient, wrapper };
}

const newPatient: NewPatient = {
  fullName: 'Bahadur Washington',
  phone: '+1 555 0199',
  age: 67,
  sex: 'male',
  conditions: ['parkinsons'],
  monitoringDays: 30,
  affectedSide: null,
  dbs: null,
};

describe('useRegisterPatient', () => {
  it('refreshes the patient list, so the new patient appears', async () => {
    const { wrapper } = withQueryClient();
    const { result } = renderHook(
      () => ({ list: usePatientList({}), register: useRegisterPatient() }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.list.data?.total).toBe(9));

    await act(() => result.current.register.mutateAsync(newPatient));

    await waitFor(() => expect(result.current.list.data?.total).toBe(10));
    expect(result.current.list.data?.patients[0]?.fullName).toBe('Bahadur Washington');
  });
});

describe('useReplacePrescription', () => {
  it("updates the patient's page with the new medicines", async () => {
    const { wrapper } = withQueryClient();
    const { result } = renderHook(
      () => ({ patient: usePatient(MARIA), replace: useReplacePrescription(MARIA) }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.patient.data?.prescription).toHaveLength(1));

    await act(() =>
      result.current.replace.mutateAsync([
        { name: 'Rasagiline', dose: '1 mg', times: ['08:00'] },
        { name: 'Amantadine', dose: '100 mg', times: ['08:00', '14:00'] },
      ]),
    );

    expect(result.current.patient.data?.prescription.map((m) => m.name)).toEqual([
      'Amantadine',
      'Rasagiline',
    ]);
  });

  it('leaves the patient page as it was when the change is refused', async () => {
    const { wrapper } = withQueryClient();
    const { result } = renderHook(
      () => ({ patient: usePatient(MARIA), replace: useReplacePrescription(MARIA) }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.patient.data).toBeDefined());

    await act(() =>
      result.current.replace
        .mutateAsync([{ name: 'Levodopa', dose: '100 mg', times: ['noon'] }])
        .catch(() => undefined),
    );

    await waitFor(() => expect(result.current.replace.isError).toBe(true));
    expect(result.current.patient.data?.prescription.map((m) => m.name)).toEqual([
      'Levodopa/Carbidopa',
    ]);
  });
});
