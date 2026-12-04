/**
 * The Parkinson's medicines the medicine editor offers, by the names the model's dose table
 * knows (MLModel Data_Pipeline/config/ledd.yaml, its "mednova" names), so a prescription can be
 * turned into a levodopa-equivalent dose. Each has its usual strengths and how many times a day it
 * is usually taken. Anything else is entered as Other, which the model can't use.
 */
export interface ParkinsonsMedicine {
  /** The name saved, and the one the dose table knows. */
  name: string;
  /** What staff see: the name and a brand they may know it by. */
  label: string;
  group: MedicineGroup;
  strengths: readonly string[];
  /** Times a day it is usually taken: the times it starts with. */
  perDay: 1 | 2 | 3 | 4;
  /** Other spellings of the same medicine the dose table also knows. */
  aliases?: readonly string[];
}

export type MedicineGroup =
  'Levodopa' | 'Dopamine agonists' | 'MAO-B inhibitors' | 'COMT inhibitors' | 'Other medicines';

export const MEDICINE_GROUPS: readonly MedicineGroup[] = [
  'Levodopa',
  'Dopamine agonists',
  'MAO-B inhibitors',
  'COMT inhibitors',
  'Other medicines',
];

export const PARKINSONS_MEDICINES: readonly ParkinsonsMedicine[] = [
  {
    name: 'Carbidopa/levodopa',
    label: 'Carbidopa/levodopa (Sinemet)',
    group: 'Levodopa',
    strengths: ['10/100 mg', '25/100 mg', '25/250 mg'],
    perDay: 4,
    aliases: ['levodopa/carbidopa'],
  },
  {
    name: 'Carbidopa/levodopa CR',
    label: 'Carbidopa/levodopa CR (Sinemet CR)',
    group: 'Levodopa',
    strengths: ['25/100 mg', '50/200 mg'],
    perDay: 3,
    aliases: ['levodopa/carbidopa cr'],
  },
  {
    name: 'Carbidopa/levodopa ER',
    label: 'Carbidopa/levodopa ER capsules (Rytary)',
    group: 'Levodopa',
    strengths: ['23.75/95 mg', '36.25/145 mg', '48.75/195 mg', '61.25/245 mg'],
    perDay: 3,
  },
  {
    name: 'Carbidopa/levodopa/entacapone',
    label: 'Carbidopa/levodopa/entacapone (Stalevo)',
    group: 'Levodopa',
    strengths: ['12.5/50/200 mg', '25/100/200 mg', '37.5/150/200 mg'],
    perDay: 4,
    aliases: ['levodopa/carbidopa/entacapone'],
  },
  {
    name: 'Pramipexole',
    label: 'Pramipexole (Mirapex)',
    group: 'Dopamine agonists',
    strengths: ['0.125 mg', '0.25 mg', '0.5 mg', '0.75 mg', '1 mg', '1.5 mg'],
    perDay: 3,
  },
  {
    name: 'Pramipexole ER',
    label: 'Pramipexole ER (Mirapex ER)',
    group: 'Dopamine agonists',
    strengths: ['0.375 mg', '0.75 mg', '1.5 mg', '2.25 mg', '3 mg', '3.75 mg', '4.5 mg'],
    perDay: 1,
  },
  {
    name: 'Ropinirole',
    label: 'Ropinirole (Requip)',
    group: 'Dopamine agonists',
    strengths: ['0.25 mg', '0.5 mg', '1 mg', '2 mg', '3 mg', '4 mg', '5 mg'],
    perDay: 3,
  },
  {
    name: 'Ropinirole ER',
    label: 'Ropinirole ER (Requip XL)',
    group: 'Dopamine agonists',
    strengths: ['2 mg', '4 mg', '6 mg', '8 mg', '12 mg'],
    perDay: 1,
  },
  {
    name: 'Rotigotine',
    label: 'Rotigotine patch (Neupro)',
    group: 'Dopamine agonists',
    strengths: ['1 mg/24 h', '2 mg/24 h', '3 mg/24 h', '4 mg/24 h', '6 mg/24 h', '8 mg/24 h'],
    perDay: 1,
  },
  {
    name: 'Rasagiline',
    label: 'Rasagiline (Azilect)',
    group: 'MAO-B inhibitors',
    strengths: ['0.5 mg', '1 mg'],
    perDay: 1,
  },
  {
    name: 'Selegiline',
    label: 'Selegiline (Eldepryl)',
    group: 'MAO-B inhibitors',
    strengths: ['5 mg'],
    perDay: 2,
  },
  {
    name: 'Safinamide',
    label: 'Safinamide (Xadago)',
    group: 'MAO-B inhibitors',
    strengths: ['50 mg', '100 mg'],
    perDay: 1,
  },
  {
    name: 'Entacapone',
    label: 'Entacapone (Comtan), with each levodopa dose',
    group: 'COMT inhibitors',
    strengths: ['200 mg'],
    perDay: 4,
  },
  {
    name: 'Opicapone',
    label: 'Opicapone (Ongentys), at bedtime',
    group: 'COMT inhibitors',
    strengths: ['50 mg'],
    perDay: 1,
  },
  {
    name: 'Amantadine',
    label: 'Amantadine',
    group: 'Other medicines',
    strengths: ['100 mg'],
    perDay: 2,
  },
  {
    name: 'Amantadine ER',
    label: 'Amantadine ER (Gocovri, Osmolex ER)',
    group: 'Other medicines',
    strengths: ['68.5 mg', '129 mg', '137 mg', '193 mg', '258 mg'],
    perDay: 1,
  },
  {
    name: 'Istradefylline',
    label: 'Istradefylline (Nourianz)',
    group: 'Other medicines',
    strengths: ['20 mg', '40 mg'],
    perDay: 1,
  },
];

/** As the dose table compares names: lower case, single spaces, no spaces around "/". */
export function normaliseMedicineName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/\s*\/\s*/g, '/');
}

/** The listed medicine a saved name is, by its name or one of its aliases. */
export function findMedicine(name: string): ParkinsonsMedicine | undefined {
  const wanted = normaliseMedicineName(name);
  return PARKINSONS_MEDICINES.find(
    (m) =>
      normaliseMedicineName(m.name) === wanted ||
      (m.aliases ?? []).some((alias) => normaliseMedicineName(alias) === wanted),
  );
}

/** The usual times for taking a medicine so many times a day (24-hour clock). */
export const TIMES_PER_DAY: Record<1 | 2 | 3 | 4, readonly string[]> = {
  1: ['08:00'],
  2: ['08:00', '20:00'],
  3: ['08:00', '14:00', '20:00'],
  4: ['07:00', '11:00', '15:00', '19:00'],
};
