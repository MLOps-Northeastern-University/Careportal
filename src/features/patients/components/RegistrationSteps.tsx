import { LockIcon } from 'lucide-react';
import { REGISTRATION_LIMITS } from '../model/registrationForm';

interface RegistrationStepsProps {
  /** As typed in the form, or null while it isn't a number yet. */
  monitoringDays: number | null;
}

function lengthOf(days: number) {
  if (days % 7 === 0 && days >= 14) return `${days} days (${days / 7} weeks)`;
  return days === 1 ? '1 day' : `${days} days`;
}

/** What happens after registering, in order, for the nurse to walk the patient through. */
export function RegistrationSteps({ monitoringDays }: RegistrationStepsProps) {
  const { min, max } = REGISTRATION_LIMITS.monitoringDays;
  const days =
    monitoringDays !== null && monitoringDays >= min && monitoringDays <= max
      ? lengthOf(monitoringDays)
      : 'the days you set';

  const steps = [
    {
      title: 'Register them here',
      text: "Name, phone, age and sex, and the side Parkinson's affects more and DBS if known. Nothing else about them is stored yet.",
    },
    {
      title: 'Give them the code',
      text: 'A one-time code comes up next, on a sheet to print or read out. It works once, and expires.',
    },
    {
      title: 'They enroll in the app',
      text: 'In the CareLoop app on their phone, with the code. Then they pair the watch, worn on the wrist set in the care plan.',
    },
    {
      title: 'Monitoring starts',
      text: `The watch follows them for ${days}. Their symptoms, doses and wear show on their page here.`,
    },
  ];

  return (
    <aside aria-labelledby="register-next" className="space-y-4 lg:sticky lg:top-20">
      <div className="rounded-xl border bg-card p-5">
        <h2 id="register-next" className="text-base font-semibold">
          What happens next
        </h2>
        <ol className="mt-4 space-y-4">
          {steps.map((step, index) => (
            <li key={step.title} className="relative flex gap-3">
              {/* The line joining each step to the next. */}
              {index < steps.length - 1 && (
                <span
                  aria-hidden="true"
                  className="absolute top-7 bottom-[-1rem] left-3 w-px -translate-x-1/2 bg-border"
                />
              )}
              <span
                aria-hidden="true"
                className={
                  index === 0
                    ? 'relative grid size-6 shrink-0 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-foreground'
                    : 'relative grid size-6 shrink-0 place-items-center rounded-full border bg-card text-xs font-semibold text-muted-foreground'
                }
              >
                {index + 1}
              </span>
              <div className="space-y-0.5">
                <p className="text-sm font-medium">{step.title}</p>
                <p className="text-sm text-muted-foreground">{step.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
      <p className="flex gap-2 px-1 text-xs text-muted-foreground">
        <LockIcon aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
        The code lets someone join as this patient. Give it only to them or their carer.
      </p>
    </aside>
  );
}
