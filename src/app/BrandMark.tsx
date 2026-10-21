/*
 * The MedNova mark, the dose ring: a 24-hour dial (midnight at the top), the bold arc
 * the day so far ending in a dot at now, breaks at each dose (7 am, 11 am, 3 pm,
 * 7 pm), and the day's symptom line inside. Below 24 px the faint part of the ring
 * can't be seen, so the solid cut is drawn instead. Same artwork as public/favicon.svg.
 */

const SMALL_BELOW = 24;

function FullMark() {
  return (
    <>
      <path
        d="M13.98 44.62A22 22 0 0 1 10.08 30.08M12.06 22.7A22 22 0 0 1 54 32"
        fill="none"
        stroke="currentColor"
        strokeWidth="4.8"
        strokeLinecap="round"
        opacity="0.38"
      />
      <path
        d="M54 32A22 22 0 0 1 53.92 33.92M51.94 41.3A22 22 0 0 1 41.3 51.94M33.92 53.92A22 22 0 0 1 17.84 48.84"
        fill="none"
        stroke="currentColor"
        strokeWidth="4.8"
        strokeLinecap="round"
      />
      <path
        d="M18 36.5C22 36.5 22.5 25.5 27 25.5S31.5 35 35 35 39 29.5 42 29.5C44.2 29.5 45 31 46.5 31"
        fill="none"
        stroke="currentColor"
        strokeWidth="3.84"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="17.84" cy="48.84" r="4.56" fill="currentColor" />
    </>
  );
}

function SolidMark() {
  return (
    <>
      <path
        d="M50.86 43.33A22 22 0 0 1 43.33 50.86M31.62 54A22 22 0 0 1 21.33 51.24M12.76 42.67A22 22 0 0 1 10 32.38M13.14 20.67A22 22 0 0 1 54 32"
        fill="none"
        stroke="currentColor"
        strokeWidth="8.5"
        strokeLinecap="round"
      />
      <path
        d="M19 36C23 36 24 27 28 27S32 35 36 35 41 31 45 31"
        fill="none"
        stroke="currentColor"
        strokeWidth="7.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  );
}

/** The mark in white on the brand-green tile, the same in light and dark. Decorative. */
export function BrandMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <rect width="64" height="64" rx="15" fill="var(--brand-tile)" />
      <g color="#ffffff" transform="translate(7 7) scale(0.78125)">
        {size < SMALL_BELOW ? <SolidMark /> : <FullMark />}
      </g>
    </svg>
  );
}
