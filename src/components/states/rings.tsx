import { cn } from '@/lib/utils';

/*
 * The MedNova dose ring, put to work. The mark is a 24-hour dial: the ring is the
 * day, the bold arc the day so far, the dot "now", the breaks the doses. Drawn in
 * the same 64-unit box and stroke as BrandMark, so they read as one family.
 */

const C = 32;
const R = 22;
const CIRCUMFERENCE = 2 * Math.PI * R;
const STROKE = 4.8;

/**
 * Loading: the bold arc going round the faint ring, like the day passing. Held
 * still for anyone who has asked for reduced motion. Hidden from screen readers;
 * whatever shows it says what's loading.
 */
export function RingSpinner({ size = 32, className }: { size?: number; className?: string }) {
  const arc = CIRCUMFERENCE / 4;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      aria-hidden="true"
      focusable="false"
      className={cn(
        'shrink-0 animate-spin text-primary [animation-duration:1.6s] motion-reduce:animate-none',
        className,
      )}
    >
      <circle
        cx={C}
        cy={C}
        r={R}
        fill="none"
        stroke="currentColor"
        strokeWidth={STROKE}
        opacity="0.2"
      />
      {/* A quarter of the day, from midnight at the top, with "now" at its end. */}
      <circle
        cx={C}
        cy={C}
        r={R}
        fill="none"
        stroke="currentColor"
        strokeWidth={STROKE}
        strokeLinecap="round"
        strokeDasharray={`${arc} ${CIRCUMFERENCE}`}
        transform={`rotate(-90 ${C} ${C})`}
      />
      <circle cx={C + R} cy={C} r="5.6" fill="currentColor" />
    </svg>
  );
}

// The day with four doses, as breaks in the ring, like the mark's.
const BREAK = 5;
const SEGMENT = CIRCUMFERENCE / 4 - BREAK;

/**
 * Nothing recorded yet: the faint ring with its dose breaks, and no symptom line
 * inside. For empty states about missing data, not for errors or prompts.
 */
export function EmptyRing({ size = 48, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      aria-hidden="true"
      focusable="false"
      className={cn('shrink-0 text-primary', className)}
    >
      <circle
        cx={C}
        cy={C}
        r={R}
        fill="none"
        stroke="currentColor"
        strokeWidth={STROKE}
        strokeLinecap="round"
        strokeDasharray={`${SEGMENT} ${BREAK}`}
        transform={`rotate(-80 ${C} ${C})`}
        opacity="0.35"
      />
    </svg>
  );
}
