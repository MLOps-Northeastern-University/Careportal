import type { ReactNode } from 'react';
import { BrandMark } from '@/app/BrandMark';

/** The centred card the sign-in pages share, outside the app's sidebar. */
export function SignInLayout({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="flex min-h-svh items-center justify-center bg-muted/40 px-4 py-10">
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
