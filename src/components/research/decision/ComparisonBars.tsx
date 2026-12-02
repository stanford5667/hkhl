import { cn } from '@/lib/utils';
import type { ChartBar } from '@/lib/decision/questionSets';

/** Small horizontal bars that diverge from zero, so negative values read as losses. */
export function ComparisonBars({ bars, caption }: { bars: ChartBar[]; caption?: string }) {
  if (!bars.length) return null;
  const max = Math.max(...bars.map(b => Math.abs(b.value)), 1e-9);
  const hasNeg = bars.some(b => b.value < 0), hasPos = bars.some(b => b.value > 0);
  const split = hasNeg && hasPos;
  return (
    <figure className="space-y-2">
      {caption && <figcaption className="text-xs text-muted-foreground">{caption}</figcaption>}
      {bars.map(b => {
        const w = `${(Math.abs(b.value) / max) * (split ? 50 : 100)}%`;
        const color = b.tone === 'limit' ? 'bg-warning' : b.tone === 'stock' ? 'bg-cta' : 'bg-muted-foreground';
        return (
          <div key={b.label} className="grid grid-cols-[minmax(0,6rem)_minmax(20px,1fr)_minmax(5rem,auto)] items-center gap-2 text-xs">
            <span className="truncate text-muted-foreground">{b.label}</span>
            <div className="relative h-3 rounded bg-secondary/60">
              <div className={cn('absolute top-0 h-3 rounded', color)}
                style={split ? (b.value < 0 ? { right: '50%', width: w } : { left: '50%', width: w }) : hasNeg ? { right: 0, width: w } : { left: 0, width: w }} />
              {split && <div className="absolute inset-y-0 left-1/2 w-px bg-border" />}
            </div>
            <span className="max-w-[10rem] break-words text-right font-medium tabular-nums text-foreground">{b.display.split(' · ')[0]}{b.display.includes(' · ') && <span className="block text-xs font-normal text-muted-foreground">{b.display.split(' · ').slice(1).join(' · ')}</span>}</span>
          </div>
        );
      })}
    </figure>
  );
}
