import { useState } from 'react';

/*
 * The MedNova mark, the dose ring: a 24-hour dial (midnight at the top), the bold arc
 * the day so far ending in a dot at now, breaks at each dose (7 am, 11 am, 3 pm,
 * 7 pm), and the day's symptom line inside. Below 24 px the faint part of the ring
 * can't be seen, so the solid cut is drawn instead. Same artwork as public/favicon.svg.
 */

const SMALL_BELOW = 24;

function FullMark({ faint = 0.38 }: { faint?: number }) {
  return (
    <>
      <path
        d="M13.98 44.62A22 22 0 0 1 10.08 30.08M12.06 22.7A22 22 0 0 1 54 32"
        fill="none"
        stroke="currentColor"
        strokeWidth="4.8"
        strokeLinecap="round"
        opacity={faint}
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

interface BrandMarkProps {
  size?: number;
  /**
   * "tile": white on the brand-green tile, the same in light and dark (the default).
   * "white": green on a white tile, for white backgrounds and paper
   * (docs/images/mednova-mark-light.svg).
   */
  variant?: 'tile' | 'white';
}

/** The MedNova mark. Decorative. */
export function BrandMark({ size = 32, variant = 'tile' }: BrandMarkProps) {
  const onWhite = variant === 'white';
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      {onWhite ? (
        <rect x="0.5" y="0.5" width="63" height="63" rx="14.5" fill="#fff" stroke="#c4cec9" />
      ) : (
        <rect width="64" height="64" rx="15" fill="var(--brand-tile)" />
      )}
      <g color={onWhite ? '#0e7a4f' : '#ffffff'} transform="translate(7 7) scale(0.78125)">
        {size < SMALL_BELOW ? <SolidMark /> : <FullMark faint={onWhite ? 0.32 : 0.38} />}
      </g>
    </svg>
  );
}

/**
 * The mark as a button that turns over to its white version when clicked, and back.
 * Just for fun: it changes nothing else. `outlined` draws a faint edge, for the
 * green tile on a page of the same green (the sign-in page).
 */
export function FlippingBrandMark({
  size,
  outlined = false,
}: {
  size: number;
  outlined?: boolean;
}) {
  const [onWhite, setOnWhite] = useState(false);
  // The tile's corners, as in the artwork (15 of 64).
  const radius = { borderRadius: (size * 15) / 64 };
  return (
    <button
      type="button"
      aria-pressed={onWhite}
      aria-label="Turn the MedNova logo over"
      onClick={() => setOnWhite((white) => !white)}
      style={radius}
      className="group/logo shrink-0 [perspective:600px] focus-visible:ring-3 focus-visible:ring-ring/60 focus-visible:outline-none"
    >
      <span
        style={{ width: size, height: size }}
        className={`relative grid transition-transform duration-700 ease-[cubic-bezier(0.3,1.4,0.5,1)] [transform-style:preserve-3d] group-hover/logo:scale-105 motion-reduce:transition-none ${onWhite ? '[transform:rotateY(180deg)]' : ''}`}
      >
        <span
          style={radius}
          className={`col-start-1 row-start-1 inline-flex [backface-visibility:hidden] ${outlined ? 'shadow-lg ring-1 ring-white/25' : ''}`}
        >
          <BrandMark size={size} />
        </span>
        <span
          style={radius}
          className={`col-start-1 row-start-1 inline-flex [transform:rotateY(180deg)] [backface-visibility:hidden] ${outlined ? 'shadow-lg' : ''}`}
        >
          <BrandMark size={size} variant="white" />
        </span>
      </span>
    </button>
  );
}
