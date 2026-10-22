import { CheckIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { FlagGroup } from '../model/flags';

/**
 * The mark beside a patient's status. Each state is a shape as well as a colour,
 * so it reads in greyscale and with colour blindness: a red diamond for needs
 * review, an amber triangle for a data issue, a quiet check for stable (no colour:
 * colour is only for what needs a look), and an empty ring when there's no data.
 */
export function FlagMark({ group, className }: { group: FlagGroup | 'none'; className?: string }) {
  const base = cn('inline-block shrink-0', className);
  switch (group) {
    case 'needs_review':
      return (
        <span
          aria-hidden="true"
          className={cn(base, 'size-2 rotate-45 rounded-[2px] bg-destructive')}
        />
      );
    case 'data_issue':
      return (
        <svg aria-hidden="true" viewBox="0 0 12 10" className={cn(base, 'h-2.5 w-3 text-warning')}>
          <path d="M6 0.5 11.5 9.5H0.5Z" fill="currentColor" />
        </svg>
      );
    case 'stable':
      return (
        <CheckIcon
          aria-hidden="true"
          className={cn(base, 'size-3.5 text-muted-foreground')}
          strokeWidth={3}
        />
      );
    case 'none':
      return (
        <span
          aria-hidden="true"
          className={cn(base, 'size-2.5 rounded-full border-2 border-muted-foreground/60')}
        />
      );
  }
}
