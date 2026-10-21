import {
  ClipboardPlusIcon,
  ClockIcon,
  PillIcon,
  ShieldCheckIcon,
  WatchIcon,
  type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { BrandMark } from '@/app/BrandMark';
import { MedicalPattern } from '@/components/MedicalPattern';
import { ThemeToggle } from '@/components/ThemeToggle';

const WHAT_IT_DOES: { icon: LucideIcon; label: string }[] = [
  { icon: WatchIcon, label: 'Watch symptom estimates' },
  { icon: PillIcon, label: 'Dose timing' },
  { icon: ClipboardPlusIcon, label: 'Visits and notes' },
];

interface SignInLayoutProps {
  title: string;
  /** A line under the title. */
  description: string;
  children: ReactNode;
}

/**
 * The sign-in pages, outside the app's sidebar: the MedNova panel on the left and
 * the form on the right, on the same top and bottom lines. On phones, the panel
 * shrinks to a band above the form.
 */
export function SignInLayout({ title, description, children }: SignInLayoutProps) {
  return (
    <main className="grid min-h-svh bg-background lg:grid-cols-[minmax(0,11fr)_minmax(0,9fr)]">
      <BrandPanel />

      <div className="flex flex-col px-6 py-6 sm:px-10 lg:px-14 lg:py-12">
        <div className="flex justify-end">
          <ThemeToggle />
        </div>
        <div className="mx-auto flex w-full max-w-[25rem] flex-1 flex-col justify-center gap-8 py-10">
          <div className="space-y-2">
            <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
            <p className="text-muted-foreground">{description}</p>
          </div>
          <div className="space-y-6">{children}</div>
          <p className="flex items-start gap-2 text-xs text-muted-foreground">
            <ClockIcon aria-hidden="true" className="mt-px size-3.5 shrink-0" />
            Sessions end after 15 minutes without activity (10 for admins), to keep patient data
            private.
          </p>
        </div>
      </div>
    </main>
  );
}

/**
 * MedNova green, with the doodle wallpaper. In dark mode a deep green near the page's
 * own, so the two halves read as one page rather than a bright block beside a dark one.
 */
function BrandPanel() {
  return (
    <section
      aria-label="About MedNova Careportal"
      className="relative isolate flex flex-col gap-10 overflow-hidden bg-[#073a27] px-6 py-6 text-white sm:px-10 lg:px-14 lg:py-12 xl:px-20 dark:border-r dark:border-white/6 dark:bg-[#0a1914]"
    >
      {/* Light from the top left, slowly brightening and fading. */}
      <div
        aria-hidden="true"
        className="absolute -top-1/3 -left-1/4 -z-10 size-[60rem] animate-breathe rounded-full bg-[radial-gradient(closest-side,#13935f_0%,transparent_100%)] opacity-80 motion-reduce:animate-none dark:bg-[radial-gradient(closest-side,#0e5c3d_0%,transparent_100%)]"
      />
      {/* The wallpaper, faded out behind the words so they read cleanly. */}
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 [mask-image:radial-gradient(ellipse_70%_60%_at_30%_50%,transparent_0%,#000_75%)]"
      >
        <MedicalPattern
          drift
          className="text-white opacity-[0.11] dark:text-[#5ed4a0] dark:opacity-[0.07]"
        />
      </div>

      <div className="flex items-center gap-4">
        {/* An outline, as the tile is the same green as the panel. */}
        <span className="inline-flex rounded-[11px] shadow-lg ring-1 ring-white/25">
          <BrandMark size={48} />
        </span>
        <div className="leading-tight">
          <p className="text-2xl font-semibold tracking-tight">MedNova Careportal</p>
          <p className="text-sm text-white/70">For the Parkinson&apos;s care team</p>
        </div>
      </div>

      <div className="hidden flex-1 flex-col justify-center gap-10 lg:flex">
        <div className="max-w-xl space-y-5">
          <p className="text-xs font-semibold tracking-[0.18em] text-[#8ee6bd] uppercase">
            Parkinson&apos;s monitoring
          </p>
          <p className="text-4xl leading-[1.1] font-semibold tracking-tight text-balance xl:text-5xl">
            See how each patient&apos;s days go between visits.
          </p>
          <p className="max-w-lg text-base text-pretty text-white/75">
            Tremor and dyskinesia through the day from their watch, the doses they took, and what
            changed since the last visit, in one place for the whole care team.
          </p>
        </div>

        <DayGlimpse />

        <ul className="flex flex-wrap gap-2">
          {WHAT_IT_DOES.map(({ icon: Icon, label }) => (
            <li
              key={label}
              className="flex items-center gap-2 rounded-full bg-white/8 px-3 py-1.5 text-sm text-white/85 ring-1 ring-white/12"
            >
              <Icon aria-hidden="true" className="size-4 text-[#8ee6bd]" />
              {label}
            </li>
          ))}
        </ul>
      </div>

      <p className="hidden items-center gap-2 text-xs text-white/60 lg:flex">
        <ShieldCheckIcon aria-hidden="true" className="size-3.5" />
        Patient data stays inside MedNova. None of it is kept in this browser.
      </p>
    </section>
  );
}

// An example day: tremor easing after each dose and returning as it wears off.
const DAY_LINE =
  'M0 34C24 34 34 30 48 30S66 72 80 80 104 84 118 70 138 38 156 34 176 34 186 50 204 80 228 84 242 70 262 40 280 36 302 38 312 52 330 78 352 82 366 72 386 46 404 44';
const DOSES = [
  { x: 56, label: '7 am' },
  { x: 180, label: '11 am' },
  { x: 306, label: '3 pm' },
];
const WIDTH = 480;
const NOW = { x: 404, y: 44 };

/** A glass card with the shape of a monitored day, showing what the portal is for. */
function DayGlimpse() {
  return (
    <figure className="max-w-xl rounded-2xl bg-white/[0.06] p-5 ring-1 ring-white/12 backdrop-blur-sm">
      <figcaption className="mb-3 flex items-center justify-between text-xs text-white/70">
        <span className="font-medium text-white/90">An example day</span>
        <span className="flex items-center gap-3">
          <span className="flex items-center gap-1.5">
            <span className="h-0.5 w-3 rounded bg-[#8ee6bd]" /> Tremor
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-0.5 rounded bg-[#f5b544]" /> Dose
          </span>
        </span>
      </figcaption>
      <svg viewBox="0 0 480 100" className="h-auto w-full overflow-visible" aria-hidden="true">
        <defs>
          <linearGradient id="glimpse-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#8ee6bd" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#8ee6bd" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[25, 50, 75].map((y) => (
          <line key={y} x1="0" x2="480" y1={y} y2={y} stroke="#fff" strokeOpacity="0.08" />
        ))}
        {DOSES.map(({ x }) => (
          <line
            key={x}
            x1={x}
            x2={x}
            y1="6"
            y2="96"
            stroke="#f5b544"
            strokeWidth="2"
            strokeLinecap="round"
          />
        ))}
        <path d={`${DAY_LINE}L404 100L0 100Z`} fill="url(#glimpse-fill)" />
        <path
          d={DAY_LINE}
          fill="none"
          stroke="#8ee6bd"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* The rest of the day, still to come. */}
        <line
          x1={NOW.x}
          x2="480"
          y1={NOW.y}
          y2={NOW.y}
          stroke="#fff"
          strokeOpacity="0.25"
          strokeDasharray="3 5"
        />
        <circle
          cx={NOW.x}
          cy={NOW.y}
          r="9"
          fill="#8ee6bd"
          className="origin-center animate-ping [transform-box:fill-box] motion-reduce:animate-none"
          opacity="0.5"
        />
        <circle cx={NOW.x} cy={NOW.y} r="4.5" fill="#fff" />
      </svg>
      {/* Each label under its own mark. */}
      <div className="relative mt-2 h-4 text-[0.7rem] text-white/55 tabular-nums">
        {[...DOSES, { x: NOW.x, label: 'Now' }].map(({ x, label }) => (
          <span
            key={label}
            className="absolute -translate-x-1/2"
            style={{ left: `${(x / WIDTH) * 100}%` }}
          >
            {label}
          </span>
        ))}
      </div>
    </figure>
  );
}
