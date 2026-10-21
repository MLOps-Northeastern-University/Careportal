/**
 * The patients feature's public entry point. Code outside the feature imports
 * from here only, so the feature's internals can change freely.
 */
export { DischargeSheet } from './components/DischargeSheet';
export { PatientFacts } from './components/PatientFacts';
export { PatientHeader } from './components/PatientHeader';
export { PatientList } from './components/PatientList';
export { PrescriptionSection } from './components/PrescriptionSection';
export { RegisterPatientForm } from './components/RegisterPatientForm';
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
