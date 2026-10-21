/**
 * The patients feature's public entry point. Code outside the feature imports
 * from here only, so the feature's internals can change freely.
 */
export { PatientList } from './components/PatientList';
export {
  patientKeys,
  usePatient,
  usePatientList,
  useRegisterPatient,
  useReplacePrescription,
} from './api/queries';
export type { EnrollmentCode, NewPatient } from './model/enrollment';
export type { Medicine, MedicineInput } from './model/medicine';
export type { PatientDetail, PatientSummary } from './model/patient';
