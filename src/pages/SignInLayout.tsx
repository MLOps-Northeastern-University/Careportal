import { ClipboardPlusIcon, PillIcon, WatchIcon, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { BrandMark } from '@/app/BrandMark';
import { MedicalPattern } from '@/components/MedicalPattern';
import { ThemeToggle } from '@/components/ThemeToggle';

const WHAT_IT_DOES: { icon: LucideIcon; text: string }[] = [
  { icon: WatchIcon, text: "Tremor and dyskinesia through the day, from the patient's watch" },
  { icon: PillIcon, text: 'Doses taken against the schedule, and how symptoms answer them' },
  { icon: ClipboardPlusIcon, text: 'Visits, notes and the care plan, kept with the data' },
];

/**
 * The sign-in pages, outside the app's sidebar: the MedNova panel on the left and
 * the form on the right. On phones, the panel shrinks to a band above the form.
 */
interface SignInLayoutProps {
  title: string;
  /** A line under the title. */
  description: string;
  children: ReactNode;
}

export function SignInLayout({ title, description, children }: SignInLayoutProps) {
  return (
    <main className="grid min-h-svh bg-background lg:grid-cols-[minmax(0,5fr)_minmax(0,4fr)]">
      <BrandPanel />

      <div className="relative flex flex-col px-6 py-8 sm:px-10">
        <ThemeToggle className="absolute top-4 right-4" />
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-8 py-8">
          <div className="space-y-1.5">
            <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
            <p className="text-sm text-muted-foreground">{description}</p>
          </div>
          <div className="space-y-6">{children}</div>
        </div>
        <p className="mx-auto w-full max-w-sm text-xs text-muted-foreground">
          Sessions end after 15 minutes without activity (10 for admins), to keep patient data
          private.
        </p>
      </div>
    </main>
  );
}

/** MedNova green in both themes, like the logo's tile, with the doodle wallpaper. */
function BrandPanel() {
  return (
    <section
      aria-label="About MedNova Careportal"
      className="relative isolate flex flex-col justify-between gap-10 overflow-hidden bg-[#08402b] px-6 py-6 text-white sm:px-10 lg:py-10"
    >
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-[radial-gradient(60rem_40rem_at_0%_0%,#0e7a4f_0%,transparent_65%)]"
      />
      <MedicalPattern className="-z-10 text-white opacity-[0.09]" />

      <div className="flex items-center gap-3">
        {/* An outline, as the tile is the same green as the panel. */}
        <span className="inline-flex rounded-[8.5px] shadow-md ring-1 ring-white/30">
          <BrandMark size={36} />
        </span>
        <div className="leading-tight">
          <p className="font-semibold">MedNova Careportal</p>
          <p className="text-sm text-white/70">For the Parkinson&apos;s care team</p>
        </div>
      </div>

      <div className="hidden max-w-md space-y-8 lg:block">
        <p className="text-3xl leading-tight font-semibold tracking-tight text-balance">
          See how each patient&apos;s days go between visits.
        </p>
        <ul className="space-y-4">
          {WHAT_IT_DOES.map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-start gap-3 text-white/85">
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-white/10 ring-1 ring-white/15">
                <Icon aria-hidden="true" className="size-4" />
              </span>
              <span className="pt-1.5 text-sm">{text}</span>
            </li>
          ))}
        </ul>
      </div>

      <p className="hidden text-xs text-white/60 lg:block">
        Patient data stays inside MedNova. It isn&apos;t kept in this browser.
      </p>
    </section>
  );
}
