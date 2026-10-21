import type { ReactNode } from 'react';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { EmptyRing } from './rings';

interface EmptyStateProps {
  title: string;
  description?: string;
  action?: ReactNode;
  /**
   * Nothing recorded yet (no watch data, no messages): shows the empty dose ring.
   * Not for "not found" or prompts to choose something.
   */
  nothingYet?: boolean;
}

export function EmptyState({ title, description, action, nothingYet = false }: EmptyStateProps) {
  return (
    <Empty>
      {/* w-full lets the header shrink on narrow phones instead of overflowing the screen. */}
      <EmptyHeader className="w-full">
        {nothingYet && (
          <EmptyMedia>
            <EmptyRing />
          </EmptyMedia>
        )}
        <EmptyTitle>{title}</EmptyTitle>
        {description && <EmptyDescription>{description}</EmptyDescription>}
      </EmptyHeader>
      {action && <EmptyContent>{action}</EmptyContent>}
    </Empty>
  );
}
