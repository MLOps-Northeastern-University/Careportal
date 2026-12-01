import { ClipboardPlusIcon, LockIcon, PillIcon, WatchIcon, type LucideIcon } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useBackendUp } from '@/api/health';
import { FlippingBrandMark } from '@/app/BrandMark';
import { MedicalPattern } from '@/components/MedicalPattern';

/** What the portal does, each with a line that opens when its pill is clicked. */
/** What sets the monitoring apart, in three numbers, under the headline. */
const FACTS: { value: string; label: string }[] = [
  { value: '10 s', label: 'every window of the day scored' },
  { value: '1 min', label: 'Live updates from the watch' },
  { value: '7 days', label: "compared with the patient's own week" },
];

const WHAT_IT_DOES: { icon: LucideIcon; label: string; detail: string }[] = [
  {
    icon: WatchIcon,
    label: 'Watch symptom estimates',
    detail:
      "The patient's watch estimates tremor and dyskinesia through the day from how they move. Each day shows as a timeline, with how sure each estimate is.",
  },
  {
    icon: PillIcon,
    label: 'Dose timing',
    detail:
      'Every dose the patient takes is marked on their day, so you can see how long each one works and when it starts wearing off.',
  },
  {
    icon: ClipboardPlusIcon,
    label: 'Visits and notes',
    detail:
      "Anyone on the care team starts a visit and a doctor signs it, with the team's notes beside it, so each visit starts from what changed since the last.",
  },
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
 * card always light (data-theme="light"), so there's no theme to choose here. Above
 * the card, whether the Backend is answering; under it, who may sign in.
 * On phones, just the logo and the card.
 */
export function SignInLayout({ title, description, children }: SignInLayoutProps) {
  return (
    <main className="relative isolate flex min-h-svh flex-col overflow-hidden bg-[#073a27] text-white">
      <Backdrop />

      {/* The page margin grows with the screen, and the logo and the words keep to it. */}
      <div className="flex w-full flex-1 flex-col gap-10 px-5 py-8 sm:px-10 lg:gap-5 lg:px-16 lg:py-6 xl:px-24 2xl:px-32 tall:lg:gap-10 tall:lg:py-12">
        <div className="flex items-center gap-4">
          <FlippingBrandMark size={48} outlined />
          <div className="leading-tight">
            <p className="text-2xl font-semibold tracking-tight">MedNova Careportal</p>
            <p className="text-sm text-white/70">For the Parkinson&apos;s care team</p>
          </div>
        </div>

        {/* Two equal halves: the words on the left, the card in the middle of the right. */}
        <div className="grid flex-1 items-center gap-12 lg:grid-cols-2">
          <About />

          <div className="flex w-full max-w-[30rem] flex-col items-center gap-4 justify-self-center">
            <BackendStatus />
            <div
              data-theme="light"
              className="w-full animate-in space-y-5 rounded-2xl bg-card p-6 text-card-foreground shadow-[0_32px_80px_-24px_rgb(0_0_0/0.6),0_8px_24px_-12px_rgb(0_0_0/0.35)] ring-1 ring-black/5 transition-[translate,box-shadow] duration-700 ease-out fade-in-0 slide-in-from-bottom-4 hover:-translate-y-1 hover:shadow-[0_44px_96px_-24px_rgb(0_0_0/0.65),0_12px_28px_-12px_rgb(0_0_0/0.4)] motion-reduce:animate-none motion-reduce:transition-none motion-reduce:hover:translate-y-0 sm:p-8 tall:space-y-7 tall:sm:p-10"
            >
              <div className="space-y-1.5">
                <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
                <p className="text-pretty text-muted-foreground">{description}</p>
              </div>
              {children}
            </div>
            <p className="flex items-center gap-2 text-center text-sm text-white/65">
              <LockIcon aria-hidden="true" className="size-3.5 text-[#8ee6bd]" />
              Hospital accounts only · Ask your clinic&apos;s admin for access
            </p>
          </div>
        </div>

        {/* As tall as the logo row, so the content between is centred on a screen with room to spare. */}
        <div aria-hidden="true" className="hidden h-12 tall:lg:block" />
      </div>
    </main>
  );
}

/** What the portal is for, beside the form on wide screens. */
function About() {
  return (
    <section
      aria-label="About MedNova Careportal"
      className="hidden max-w-2xl space-y-6 lg:block tall:space-y-9"
    >
      <div className="space-y-4 tall:space-y-5">
        <p className="text-xs font-semibold tracking-[0.18em] text-[#8ee6bd] uppercase">
          Parkinson&apos;s monitoring
        </p>
        <p className="text-4xl leading-[1.08] font-semibold tracking-tight text-balance xl:text-5xl tall:2xl:text-6xl">
          Parkinson&apos;s symptoms, tracked through the whole day.
        </p>
        <p className="max-w-lg text-base text-pretty text-white/75">
          Tremor and dyskinesia through the day from their watch, the doses they took, and what
          changed since the last visit, in one place for the whole care team.
        </p>
        <dl className="flex max-w-xl gap-7 pt-1">
          {FACTS.map(({ value, label }) => (
            <div key={value} className="border-l-2 border-[#8ee6bd]/50 pl-3">
              <dt className="sr-only">{label}</dt>
              <dd className="text-2xl font-semibold tracking-tight">{value}</dd>
              <dd className="max-w-44 text-sm leading-snug text-white/70">{label}</dd>
            </div>
          ))}
        </dl>
      </div>

      <DayGlimpse />

      <WhatItDoes />
    </section>
  );
}

/**
 * Whether the Backend answers, checked every minute: "Monitoring online", or greyed
 * "offline" when it doesn't. Nothing while the first check is on its way.
 */
function BackendStatus() {
  const up = useBackendUp();
  if (up === undefined) return <div aria-hidden="true" className="h-7" />;
  return (
    <p
      role="status"
      className="flex h-7 items-center gap-2 rounded-full bg-[#0b4a33]/70 px-3.5 text-sm text-white ring-1 ring-white/14 backdrop-blur-sm"
    >
      <span
        aria-hidden="true"
        className={`size-2 rounded-full ${
          up ? 'bg-[#8ee6bd] shadow-[0_0_0_4px_rgb(142_230_189/0.2)]' : 'bg-white/40'
        }`}
      />
      {up ? 'Monitoring online' : 'Monitoring offline'}
    </p>
  );
}

/** The pills of what the portal does. Clicking one explains it underneath; again closes it. */
function WhatItDoes() {
  const [open, setOpen] = useState<string | null>(null);
  const shown = WHAT_IT_DOES.find((item) => item.label === open);

  return (
    <div className="relative">
      <ul className="flex flex-wrap gap-2">
        {WHAT_IT_DOES.map(({ icon: Icon, label }) => {
          const isOpen = label === open;
          return (
            <li key={label}>
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls="what-it-does-detail"
                onClick={() => setOpen(isOpen ? null : label)}
                className={`flex items-center gap-2 rounded-full px-3 py-1.5 text-sm ring-1 backdrop-blur-sm transition-[translate,background-color,color] duration-300 hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:outline-none motion-reduce:transition-none motion-reduce:hover:translate-y-0 ${
                  isOpen
                    ? 'bg-[#8ee6bd] text-[#073a27] ring-[#8ee6bd]'
                    : 'bg-white/8 text-white/85 ring-white/12 hover:bg-white/14 hover:text-white'
                }`}
              >
                <Icon aria-hidden="true" className={`size-4 ${isOpen ? '' : 'text-[#8ee6bd]'}`} />
                {label}
              </button>
            </li>
          );
        })}
      </ul>
      <div
        id="what-it-does-detail"
        aria-live="polite"
        className="absolute inset-x-0 top-full z-10 mt-3 max-w-lg"
      >
        {shown && (
          <p
            key={shown.label}
            className="animate-in rounded-xl bg-[#0b4a33]/90 px-4 py-3 text-sm text-pretty text-white/85 shadow-lg ring-1 ring-white/12 backdrop-blur-sm duration-300 fade-in-0 slide-in-from-top-1 motion-reduce:animate-none"
          >
            {shown.detail}
          </p>
        )}
      </div>
    </div>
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
// Dyskinesia: the other side of the same doses, high when the medicine peaks and
// tremor is at its lowest.
const DYSKINESIA_LINE =
  'M0 92C30 92 64 92 80 78S100 62 112 70 132 92 160 92S192 92 206 78 226 62 238 70 256 92 284 92S318 92 330 78 350 62 362 70 380 92 404 92';
const WIDTH = 480;
// Room on the left of the chart for the High and Low marks.
const GUTTER = 30;
// Tremor above this line (lower on screen is less tremor) counts as OFF.
const OFF_THRESHOLD = 46;
// The rise before the 11 am dose, labelled.
const WEARING_OFF = { x: 140, y: 36 };
const NOW = { x: 404, y: 44 };
// How far past a dose "Now" is before the dose's time shows, in chart units.
const NOW_LABEL_ROOM = 40;

// One loop of the recording: draw the day, hold it, fade, start again.
const DRAW_MS = 9000;
const HOLD_MS = 3000;
const FADE_MS = 600;
const LOOP_MS = DRAW_MS + HOLD_MS + FADE_MS;

/** Where a point on the chart is, across the whole chart, as a CSS left. */
const percentAcross = (x: number) => `${((x + GUTTER) / (WIDTH + GUTTER)) * 100}%`;

/**
 * The day drawing itself as if being recorded: the line runs left to right with
 * "now" at its tip, and each dose lights up as the line reaches it. Drawn by moving
 * the elements directly each frame, without re-rendering. With reduced motion (or
 * no SVG geometry, as in tests) it stays as rendered: the whole day.
 */
function useRecording() {
  const content = useRef<SVGGElement>(null);
  const line = useRef<SVGPathElement>(null);
  const reveal = useRef<SVGRectElement>(null);
  const tip = useRef<SVGGElement>(null);
  const rest = useRef<SVGLineElement>(null);
  const nowLabel = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const path = line.current;
    if (!path || typeof path.getTotalLength !== 'function') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const doses = content.current?.querySelectorAll<SVGLineElement>('[data-dose]') ?? [];
    const doseLabels =
      nowLabel.current?.parentElement?.querySelectorAll<HTMLElement>('[data-dose-label]') ?? [];
    const length = path.getTotalLength();
    path.style.strokeDasharray = `${length}`;
    let frame = 0;
    let start: number | undefined;
    const show = (el: SVGElement | HTMLElement, visible: boolean) => {
      el.style.transition = visible ? 'opacity 500ms' : 'none';
      el.style.opacity = visible ? '1' : '0';
    };
    // Start empty, before the first paint: no line yet, no doses, no times.
    path.style.strokeDashoffset = `${length}`;
    doses.forEach((dose) => show(dose, false));
    doseLabels.forEach((label) => show(label, false));

    const draw = (time: number) => {
      start ??= time;
      const t = (time - start) % LOOP_MS;
      const drawn = Math.min(t / DRAW_MS, 1);
      const point = path.getPointAtLength(drawn * length);

      path.style.strokeDashoffset = `${length * (1 - drawn)}`;
      reveal.current?.setAttribute('width', String(point.x + GUTTER));
      tip.current?.setAttribute('transform', `translate(${point.x} ${point.y})`);
      rest.current?.setAttribute('x1', String(point.x));
      rest.current?.setAttribute('y1', String(point.y));
      rest.current?.setAttribute('y2', String(point.y));
      if (nowLabel.current) nowLabel.current.style.left = percentAcross(point.x);
      // Each dose fades in as the line reaches it, and its time once "Now" is far enough
      // past not to overlap. Both vanish at once when the day starts again.
      doses.forEach((dose, i) => show(dose, point.x >= (DOSES[i]?.x ?? 0)));
      doseLabels.forEach((label, i) => show(label, point.x - (DOSES[i]?.x ?? 0) >= NOW_LABEL_ROOM));
      const fadingOut = t > DRAW_MS + HOLD_MS;
      if (content.current) {
        content.current.style.opacity = fadingOut
          ? String(1 - (t - DRAW_MS - HOLD_MS) / FADE_MS)
          : '1';
      }
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, []);

  return { content, line, reveal, tip, rest, nowLabel };
}

/** A glass card with the shape of a monitored day, showing what the portal is for. */
function DayGlimpse() {
  const { content, line, reveal, tip, rest, nowLabel } = useRecording();

  return (
    // Two layers: the outer one floats on its own, the inner one lifts under the pointer.
    <div className="max-w-lg animate-float motion-reduce:animate-none tall:max-w-xl">
      <figure className="rounded-2xl bg-white/[0.06] p-5 shadow-[0_24px_60px_-30px_rgb(0_0_0/0.5)] ring-1 ring-white/12 backdrop-blur-sm transition-[translate,background-color,box-shadow] duration-500 ease-out hover:-translate-y-1 hover:bg-white/[0.09] hover:shadow-[0_32px_70px_-28px_rgb(0_0_0/0.6)] hover:ring-white/20 motion-reduce:transition-none motion-reduce:hover:translate-y-0">
        <figcaption className="mb-3 flex items-center gap-2.5 text-xs">
          <span className="font-medium text-white/90">An example day</span>
          <span className="flex items-center gap-1.5 rounded-full bg-white/8 px-2 py-0.5 text-[0.7rem] text-[#8ee6bd] ring-1 ring-white/10">
            <span className="relative flex size-1.5">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-[#8ee6bd] opacity-75 motion-reduce:animate-none" />
              <span className="relative inline-flex size-1.5 rounded-full bg-[#8ee6bd]" />
            </span>
            Recording
          </span>
        </figcaption>
        <svg
          viewBox={`${-GUTTER} 0 ${WIDTH + GUTTER} 100`}
          className="h-auto w-full overflow-visible"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="glimpse-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#8ee6bd" stopOpacity="0.3" />
              <stop offset="100%" stopColor="#8ee6bd" stopOpacity="0" />
            </linearGradient>
            {/* OFF time is hatched, as on the patient's own timeline. */}
            <pattern
              id="glimpse-off"
              width="6"
              height="6"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <line
                x1="0"
                y1="0"
                x2="0"
                y2="6"
                stroke="#fff"
                strokeOpacity="0.35"
                strokeWidth="2"
              />
            </pattern>
            {/* Shows everything only up to where the line has been drawn. */}
            <clipPath id="glimpse-reveal">
              <rect ref={reveal} x={-GUTTER} y="0" width={NOW.x + GUTTER} height="100" />
            </clipPath>
            {/* Above the OFF threshold: tremor high enough to count as OFF. */}
            <clipPath id="glimpse-above-threshold">
              <rect x="0" y="0" width={WIDTH} height={OFF_THRESHOLD} />
            </clipPath>
          </defs>

          {/* The scale: tremor from low to high. */}
          <text x={-GUTTER} y="12" fontSize="10.5" fill="#fff" fillOpacity="0.45">
            High
          </text>
          <text x={-GUTTER} y="97" fontSize="10.5" fill="#fff" fillOpacity="0.45">
            Low
          </text>
          {[25, 75].map((y) => (
            <line key={y} x1="0" x2={WIDTH} y1={y} y2={y} stroke="#fff" strokeOpacity="0.07" />
          ))}
          <line
            x1="0"
            x2={WIDTH}
            y1={OFF_THRESHOLD}
            y2={OFF_THRESHOLD}
            stroke="#fff"
            strokeOpacity="0.4"
            strokeDasharray="4 4"
          />
          <text
            x={WIDTH}
            y={OFF_THRESHOLD + 13}
            fontSize="10.5"
            textAnchor="end"
            fill="#fff"
            fillOpacity="0.6"
          >
            OFF threshold
          </text>

          <g ref={content}>
            {DOSES.map(({ x }) => (
              <line
                key={x}
                data-dose
                x1={x}
                x2={x}
                y1="6"
                y2="96"
                stroke="#f5b544"
                strokeWidth="2"
                strokeLinecap="round"
                className="transition-opacity duration-500"
              />
            ))}
            <g clipPath="url(#glimpse-reveal)">
              <path d={`${DAY_LINE}L404 100L0 100Z`} fill="url(#glimpse-fill)" />
              <path
                d={`${DAY_LINE}L404 100L0 100Z`}
                fill="url(#glimpse-off)"
                clipPath="url(#glimpse-above-threshold)"
              />
              <path
                d={DYSKINESIA_LINE}
                fill="none"
                stroke="#fff"
                strokeOpacity="0.5"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeDasharray="1 4"
              />
              {/* The one thing to notice: tremor back before the next dose is due. */}
              <g>
                <line
                  x1={WEARING_OFF.x}
                  x2={WEARING_OFF.x}
                  y1="16"
                  y2={WEARING_OFF.y - 4}
                  stroke="#fff"
                  strokeOpacity="0.6"
                />
                <text
                  x={WEARING_OFF.x}
                  y="12"
                  fontSize="11"
                  textAnchor="middle"
                  fill="#fff"
                  fillOpacity="0.85"
                >
                  Wearing off
                </text>
              </g>
            </g>
            <path
              ref={line}
              d={DAY_LINE}
              fill="none"
              stroke="#8ee6bd"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {/* The rest of the day, still to come. */}
            <line
              ref={rest}
              x1={NOW.x}
              x2={WIDTH}
              y1={NOW.y}
              y2={NOW.y}
              stroke="#fff"
              strokeOpacity="0.25"
              strokeDasharray="3 5"
            />
            <g ref={tip} transform={`translate(${NOW.x} ${NOW.y})`}>
              <circle
                r="9"
                fill="#8ee6bd"
                className="origin-center animate-ping [transform-box:fill-box] motion-reduce:animate-none"
                opacity="0.5"
              />
              <circle r="4.5" fill="#fff" />
            </g>
          </g>
        </svg>
        {/* Each label under its own mark; "Now" rides along with the line. */}
        <div className="relative mt-2 h-4 text-[0.7rem] text-white/55 tabular-nums">
          {DOSES.map(({ x, label }) => (
            <span
              key={label}
              data-dose-label
              className="absolute -translate-x-1/2 transition-opacity duration-300"
              style={{ left: percentAcross(x) }}
            >
              {label}
            </span>
          ))}
          <span
            ref={nowLabel}
            className="absolute -translate-x-1/2 font-medium text-[#8ee6bd]"
            style={{ left: percentAcross(NOW.x) }}
          >
            Now
          </span>
        </div>
        <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5 border-t border-white/10 pt-3 text-xs text-white/70">
          <li className="flex items-center gap-1.5">
            <span className="h-0.5 w-3 rounded bg-[#8ee6bd]" /> Tremor
          </li>
          <li className="flex items-center gap-1.5">
            <span className="w-3 border-t-2 border-dotted border-white/60" /> Dyskinesia
          </li>
          <li className="flex items-center gap-1.5">
            <span className="h-3 w-0.5 rounded bg-[#f5b544]" /> Dose
          </li>
          <li className="flex items-center gap-1.5">
            <span className="size-3 rounded-sm bg-[repeating-linear-gradient(45deg,rgb(255_255_255/0.4)_0_2px,transparent_2px_5px)] ring-1 ring-white/20" />
            OFF
          </li>
        </ul>
      </figure>
    </div>
  );
}
