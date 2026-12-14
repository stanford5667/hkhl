import { buildShortVersion, type ShortVersionInput } from '@/lib/decision/shortVersion';
import { cn } from '@/lib/utils';

export function ShortVersion({ input }: { input: ShortVersionInput }) {
  return <section aria-label="The short version" className="rounded-2xl bg-secondary/30 p-6">
    <h2 className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">The short version</h2>
    <div className="mt-4 space-y-3">{buildShortVersion(input).map((s, n) => <p key={n} className="flex items-start gap-3 text-[19px] leading-7">
      <span aria-hidden="true" className={cn('mt-2.5 h-2.5 w-2.5 shrink-0 rounded-full', s.tone === 'good' ? 'bg-success' : s.tone === 'bad' ? 'bg-destructive' : 'bg-warning')} />
      <span className="min-w-0 break-normal">{s.text}</span>
    </p>)}</div>
  </section>;
}