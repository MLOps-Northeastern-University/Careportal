import { ClipboardPlusIcon, PillIcon, WatchIcon, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import { BrandMark } from '@/app/BrandMark';
import { MedicalPattern } from '@/components/MedicalPattern';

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
 * The sign-in pages, outside the app's sidebar: one MedNova wallpaper across the
 * whole screen, what the portal does on the left, and the form in a card floating on
 * the right. One look in every theme: the wallpaper is always MedNova green and the
 * card always light (data-theme="light"), so there's no theme to choose here.
 * On phones, just the logo and the card.
 */
export function SignInLayout({ title, description, children }: SignInLayoutProps) {
  return (
    <main className="relative isolate flex min-h-svh flex-col overflow-hidden bg-[#073a27] text-white">
      <Backdrop />

      {/* The page margin grows with the screen, and the logo and the words keep to it. */}
      <div className="flex w-full flex-1 flex-col gap-10 px-5 py-8 sm:px-10 lg:px-16 lg:py-12 xl:px-24 2xl:px-32">
        <div className="flex items-center gap-4">
          {/* An outline, as the tile is the same green as the page. */}
          <span className="inline-flex rounded-[11px] shadow-lg ring-1 ring-white/25">
            <BrandMark size={48} />
          </span>
          <div className="leading-tight">
            <p className="text-2xl font-semibold tracking-tight">MedNova Careportal</p>
            <p className="text-sm text-white/70">For the Parkinson&apos;s care team</p>
          </div>
        </div>

        {/* Two equal halves: the words on the left, the card in the middle of the right. */}
        <div className="grid flex-1 items-center gap-12 lg:grid-cols-2">
          <About />

          <div
            data-theme="light"
            className="w-full max-w-[30rem] animate-in space-y-7 justify-self-center rounded-2xl bg-card p-6 text-card-foreground shadow-[0_32px_80px_-24px_rgb(0_0_0/0.6),0_8px_24px_-12px_rgb(0_0_0/0.35)] ring-1 ring-black/5 duration-700 fade-in-0 slide-in-from-bottom-4 motion-reduce:animate-none sm:p-10"
          >
            <div className="space-y-1.5">
              <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
              <p className="text-pretty text-muted-foreground">{description}</p>
            </div>
            {children}
          </div>
        </div>

        {/* As tall as the logo row, so the content between is centred on the screen. */}
        <div aria-hidden="true" className="hidden h-12 lg:block" />
      </div>
    </main>
  );
}

/** What the portal is for, beside the form on wide screens. */
function About() {
  return (
    <section aria-label="About MedNova Careportal" className="hidden max-w-2xl space-y-10 lg:block">
      <div className="space-y-5">
        <p className="text-xs font-semibold tracking-[0.18em] text-[#8ee6bd] uppercase">
          Parkinson&apos;s monitoring
        </p>
        <p className="text-4xl leading-[1.08] font-semibold tracking-tight text-balance xl:text-5xl 2xl:text-6xl">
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
            className="flex items-center gap-2 rounded-full bg-white/8 px-3 py-1.5 text-sm text-white/85 ring-1 ring-white/12 backdrop-blur-sm"
          >
            <Icon aria-hidden="true" className="size-4 text-[#8ee6bd]" />
            {label}
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * Behind everything: two slowly breathing lights, the drifting doodle wallpaper, and
 * a brighter patch of it that follows the pointer. Decoration only.
 */
function Backdrop() {
  const spotlight = useRef<HTMLDivElement>(null);

  // Moves the patch by CSS variables, without re-rendering.
  useEffect(() => {
    const follow = (event: PointerEvent) => {
      const el = spotlight.current;
      if (!el || event.pointerType === 'touch') return;
      el.style.setProperty('--x', `${event.clientX}px`);
      el.style.setProperty('--y', `${event.clientY}px`);
      el.style.opacity = '1';
    };
    window.addEventListener('pointermove', follow);
    return () => window.removeEventListener('pointermove', follow);
  }, []);

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
      <div className="absolute -top-1/3 -left-1/4 size-[60rem] animate-breathe rounded-full bg-[radial-gradient(closest-side,#13935f,transparent)] motion-reduce:animate-none" />
      <div className="absolute -right-1/4 -bottom-1/3 size-[50rem] animate-breathe rounded-full bg-[radial-gradient(closest-side,#0e7a4f,transparent)] opacity-70 [animation-delay:-6s] motion-reduce:animate-none" />
      {/* Faded behind the words on the left, so they read cleanly. */}
      <div className="absolute inset-0 [mask-image:radial-gradient(ellipse_45%_55%_at_25%_55%,rgb(0_0_0/0.25),#000_80%)]">
        <MedicalPattern drift className="text-white opacity-[0.1]" />
      </div>
      <div
        ref={spotlight}
        className="absolute inset-0 [mask-image:radial-gradient(14rem_circle_at_var(--x)_var(--y),#000,transparent)] opacity-0 transition-opacity duration-700"
      >
        <MedicalPattern id="medical-pattern-lit" drift className="text-[#8ee6bd] opacity-30" />
      </div>
    </div>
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
