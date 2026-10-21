import { useId, type ReactNode } from 'react';

interface SectionCardProps {
  title: string;
  description?: ReactNode;
  /** Danger sections (like ending monitoring) get a red border. */
  tone?: 'default' | 'danger';
  children: ReactNode;
}

/** One titled part of a settings-style page, like the care plan. */
export function SectionCard({ title, description, tone = 'default', children }: SectionCardProps) {
  const headingId = useId();
  return (
    <section
      aria-labelledby={headingId}
      className={
        tone === 'danger'
          ? 'space-y-4 rounded-xl border border-destructive/40 p-5'
          : 'space-y-4 rounded-xl border p-5'
      }
    >
      <div className="space-y-1">
        <h2 id={headingId} className="text-lg font-semibold tracking-tight">
          {title}
        </h2>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      {children}
    </section>
  );
}
