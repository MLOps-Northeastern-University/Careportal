/**
 * How each condition the Backend knows is named on screen. To support a new
 * condition, add an entry here. An unknown one is still shown, from its id.
 */
const CONDITION_LABELS: Record<string, string> = {
  parkinsons: "Parkinson's disease",
};

/** "parkinsons" → "Parkinson's disease"; "new_condition" → "New condition". */
export function describeCondition(condition: string): string {
  const label = CONDITION_LABELS[condition];
  if (label) return label;
  const words = condition.replaceAll('_', ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function describeConditions(conditions: readonly string[]): string {
  return conditions.map(describeCondition).join(', ');
}
