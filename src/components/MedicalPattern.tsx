import {
  ActivityIcon,
  AlarmClockIcon,
  BrainIcon,
  CalendarDaysIcon,
  ClipboardPlusIcon,
  CrossIcon,
  FootprintsIcon,
  HandIcon,
  HeartPulseIcon,
  PillBottleIcon,
  PillIcon,
  StethoscopeIcon,
  SyringeIcon,
  TabletsIcon,
  ThermometerIcon,
  WatchIcon,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';

// The drift animation in index.css moves by exactly one tile; keep the two equal.
const TILE = 360;

/**
 * One tile of the wallpaper, repeated: line drawings of a Parkinson's clinic (the
 * watch, a tremoring hand, footsteps for gait, doses and their alarms, the brain),
 * scattered on a loose grid and turned a little, so the repeat isn't obvious.
 */
const DOODLES: { icon: LucideIcon; x: number; y: number; size: number; turn: number }[] = [
  { icon: PillIcon, x: 18, y: 22, size: 26, turn: -12 },
  { icon: WatchIcon, x: 110, y: 14, size: 24, turn: 8 },
  { icon: StethoscopeIcon, x: 196, y: 30, size: 28, turn: -6 },
  { icon: ActivityIcon, x: 288, y: 18, size: 24, turn: 14 },
  { icon: HandIcon, x: 60, y: 104, size: 26, turn: 10 },
  { icon: AlarmClockIcon, x: 150, y: 96, size: 22, turn: -14 },
  { icon: BrainIcon, x: 238, y: 112, size: 28, turn: 6 },
  { icon: CrossIcon, x: 322, y: 98, size: 18, turn: -8 },
  { icon: FootprintsIcon, x: 14, y: 196, size: 24, turn: -4 },
  { icon: HeartPulseIcon, x: 104, y: 206, size: 26, turn: 12 },
  { icon: TabletsIcon, x: 196, y: 190, size: 24, turn: -10 },
  { icon: ClipboardPlusIcon, x: 284, y: 204, size: 26, turn: 4 },
  { icon: SyringeIcon, x: 58, y: 290, size: 22, turn: -16 },
  { icon: PillBottleIcon, x: 148, y: 282, size: 26, turn: 6 },
  { icon: CalendarDaysIcon, x: 240, y: 296, size: 22, turn: -6 },
  { icon: ThermometerIcon, x: 326, y: 284, size: 20, turn: 12 },
];

interface MedicalPatternProps {
  className?: string;
  drift?: boolean;
  /** Unique on the page, for each copy: the doodles take the colour where it's defined. */
  id?: string;
}

/**
 * A faint wallpaper of medical doodles, like a chat app's background. Decoration
 * only: it takes the text colour, so set that and an opacity with the class.
 * With drift, it moves slowly and endlessly, a tile at a time; it's drawn a tile
 * bigger on each side so the edges never show.
 */
export function MedicalPattern({ className, drift, id = 'medical-pattern' }: MedicalPatternProps) {
  return (
    <svg
      aria-hidden="true"
      className={cn(
        'pointer-events-none absolute',
        drift
          ? '-top-[360px] -left-[360px] h-[calc(100%+720px)] w-[calc(100%+720px)] animate-drift motion-reduce:animate-none'
          : 'inset-0 size-full',
        className,
      )}
    >
      <defs>
        <pattern id={id} width={TILE} height={TILE} patternUnits="userSpaceOnUse">
          {DOODLES.map(({ icon: Icon, x, y, size, turn }) => (
            <g key={`${x}-${y}`} transform={`rotate(${turn} ${x + size / 2} ${y + size / 2})`}>
              <Icon x={x} y={y} size={size} strokeWidth={1.5} />
            </g>
          ))}
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  );
}
