/** Where one visit is filled in. */
export const visitPath = (patientId: string, visitId: string) =>
  `/patients/${patientId}/visits/${visitId}`;
