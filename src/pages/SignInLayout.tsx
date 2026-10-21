import type { CSSProperties, ReactNode } from 'react';
import { BrandMark } from '@/app/BrandMark';
import { ThemeToggle } from '@/components/ThemeToggle';

/** The centred card the sign-in pages share, outside the app's sidebar. */
export function SignInLayout({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="relative isolate flex min-h-svh items-center justify-center overflow-hidden bg-background px-4 py-10">
      <Backdrop />
      <ThemeToggle className="absolute top-4 right-4" />
      <div className="w-full max-w-sm space-y-6">
        <div className="flex items-center gap-3">
          <BrandMark size={36} />
          <div className="leading-tight">
            <p className="font-semibold">MedNova Careportal</p>
            <p className="text-sm text-muted-foreground">For the Parkinson&apos;s care team</p>
          </div>
        </div>
        <div className="space-y-5 rounded-xl border bg-card p-6 shadow-sm">
          <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
          {children}
        </div>
      </div>
    </main>
  );
}

const glow = (at: string, strength: number) =>
  `radial-gradient(48rem 36rem at ${at}, color-mix(in oklab, var(--primary) ${strength}%, transparent), transparent 70%)`;

const GLOWS: CSSProperties = {
  backgroundImage: [glow('0% 0%', 14), glow('100% 100%', 10)].join(', '),
};

const DOTS: CSSProperties = {
  backgroundImage: 'radial-gradient(currentColor 1px, transparent 1.5px)',
  backgroundSize: '24px 24px',
  maskImage: 'radial-gradient(ellipse 70% 60% at 50% 45%, #000 20%, transparent 75%)',
};

// The day's symptom line, as inside the logo, drawn long: a rise and settle after each dose.
const TRACE =
  'M-40 720C80 720 160 640 240 640S340 716 420 716 520 660 600 660 700 742 780 742 880 650 960 650 1060 726 1140 726 1240 668 1320 668 1420 716 1480 716';
// Where each dose takes effect: the peaks of the line.
const DOSES: [number, number][] = [
  [240, 640],
  [600, 660],
  [960, 650],
  [1320, 668],
];

/**
 * Faint shapes from the MedNova mark behind the sign-in card: a 24-hour dose ring,
 * the symptom line with its uncertainty band, and a dot grid. Decoration only.
 */
function Backdrop() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 text-primary">
      <div className="absolute inset-0" style={GLOWS} />
      <div className="absolute inset-0 opacity-[0.07]" style={DOTS} />
      <svg
        className="absolute inset-0 size-full"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
      >
        {/* The dose ring: the day as a dial, with breaks at each dose and an hour tick for each hour. */}
        <g transform="rotate(-90 1190 170)">
          <circle
            cx="1190"
            cy="170"
            r="300"
            strokeWidth="3"
            strokeDasharray="440 22 290 22 290 22 777 22"
            opacity="0.16"
          />
          <circle
            cx="1190"
            cy="170"
            r="262"
            strokeWidth="6"
            strokeDasharray="2 66.6"
            opacity="0.14"
          />
          <circle cx="1190" cy="170" r="190" strokeWidth="1.5" opacity="0.08" />
        </g>
        <circle
          cx="160"
          cy="840"
          r="170"
          strokeWidth="2"
          strokeDasharray="300 18 220 18"
          opacity="0.1"
        />

        {/* The symptom line, with the model's uncertainty as a wide pale band. */}
        <path d={TRACE} strokeWidth="34" opacity="0.05" strokeLinejoin="round" />
        <path d={TRACE} strokeWidth="2.5" opacity="0.18" strokeLinejoin="round" />
        {DOSES.map(([x, y]) => (
          <circle key={x} cx={x} cy={y} r="5" fill="currentColor" stroke="none" opacity="0.28" />
        ))}
      </svg>
    </div>
  );
}
