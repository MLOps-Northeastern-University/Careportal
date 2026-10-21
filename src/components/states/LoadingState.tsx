import { RingSpinner } from './rings';

interface LoadingStateProps {
  label?: string;
}

export function LoadingState({ label = 'Loading…' }: LoadingStateProps) {
  return (
    <div role="status" aria-live="polite" className="flex flex-col items-center gap-3 py-12">
      {/* The text below is what screen readers announce, so the ring is hidden from them. */}
      <RingSpinner size={32} />
      <p className="text-sm text-muted-foreground">{label}</p>
    </div>
  );
}
