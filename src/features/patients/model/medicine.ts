/** One medicine on a patient's current prescription. */
export interface Medicine {
  /** Sent back by the patient's phone when they take a dose. */
  id: string;
  name: string;
  /** As the care team wrote it, e.g. "100/25 mg". */
  dose: string;
  /** Times of day on a 24-hour clock ("08:00"), earliest first. */
  times: string[];
}

/** A medicine as the care team enters it, before the Backend gives it an id. */
export type MedicineInput = Omit<Medicine, 'id'>;
