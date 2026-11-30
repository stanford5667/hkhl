import { useMemo, useState } from 'react';
import { Bar, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { cn } from '@/lib/utils';
import type { Goal } from '@/lib/decision/goals';
import { lastMonths, sinceDate, smaSeries, type PriceBar } from '@/lib/decision/priceStats';
import type { ResolvedMetrics } from '@/lib/metrics/resolveMetrics';
import { pct, usd } from '@/lib/decision/format';
import { FOCUS, TILE } from './ui';

type Range = '3M' | '1Y' | '5Y' | 'since';

/** Compact price strip: close line, 50-day average, volume. Default range follows the goal. */
export function PriceStrip({ bars, goal, since, metrics, dayLow, dayHigh }: {
  bars: PriceBar[]; goal: Goal; since: string | null; metrics: ResolvedMetrics; dayLow?: number | null; dayHigh?: number | null;
}) {
  const initial: Range = goal === 'trade' ? '3M' : goal === 'hold' && since ? 'since' : '5Y';
  const [range, setRange] = useState<Range>(initial);
  const data = useMemo(() => {
    const sma = smaSeries(bars, 50);
    const all = bars.map((b, i) => ({ date: b.date, close: b.close, sma: sma[i], volume: b.volume ?? null }));
    const start = range === 'since' && since ? since : (range === '3M' ? lastMonths(bars, 3) : range === '1Y' ? lastMonths(bars, 12) : bars)[0]?.date;
    return start ? sinceDate(all, start) : all;
  }, [bars, range, since]);
  const ranges: Range[] = since ? ['3M', '1Y', '5Y', 'since'] : ['3M', '1Y', '5Y'];
  const r3 = metrics.return_3m.value, r1 = metrics.return_1y.value, s50 = metrics.sma50.value;
  const hasVolume = data.some(d => d.volume);
  const stats = [
    { label: '3-month', value: r3 == null ? '—' : pct(r3) },
    { label: '1-year', value: r1 == null ? '—' : pct(r1) },
    { label: 'Day range', value: dayLow && dayHigh ? `${usd(dayLow, 2)}–${usd(dayHigh, 2)}` : '—' },
    { label: '50-day avg', value: s50 == null ? '—' : usd(s50, 2) },
  ];
  if (!bars.length) return null;
  return (
    <div className="grid grid-cols-1 gap-3 rounded-2xl border border-border bg-card p-3 md:grid-cols-12 md:p-4">
      <div className="md:col-span-8">
        <div className="mb-1 flex items-center justify-between gap-2">
          <span className="text-xs text-muted-foreground">Price, 50-day average{hasVolume ? ', volume' : ''}</span>
          <div role="radiogroup" aria-label="Chart range" className="flex gap-1">
            {ranges.map(r => (
              <button key={r} type="button" role="radio" aria-checked={range === r} onClick={() => setRange(r)}
                className={cn('min-w-[48px] rounded-md border px-2 py-0.5 text-xs', FOCUS, range === r ? 'border-cta text-foreground' : 'border-border text-muted-foreground hover:text-foreground')}>
                {r === 'since' ? 'Since buy' : r}
              </button>
            ))}
          </div>
        </div>
        <div className="h-[140px]">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
              <XAxis dataKey="date" hide />
              <YAxis yAxisId="p" domain={['auto', 'auto']} hide />
              <YAxis yAxisId="v" hide domain={[0, (max: number) => max * 4]} />
              <Tooltip contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 12, fontSize: 12 }}
                formatter={(v: number, n: string) => [n === 'volume' ? v.toLocaleString() : usd(v, 2), n === 'sma' ? '50-day avg' : n === 'close' ? 'Close' : 'Volume']} />
              {hasVolume && <Bar yAxisId="v" dataKey="volume" fill="hsl(var(--muted-foreground) / 0.25)" isAnimationActive={false} />}
              <Line yAxisId="p" dataKey="close" stroke="hsl(var(--cta))" dot={false} strokeWidth={1.75} isAnimationActive={false} />
              <Line yAxisId="p" dataKey="sma" stroke="hsl(var(--warning))" dot={false} strokeWidth={1.25} strokeDasharray="4 3" isAnimationActive={false} connectNulls />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-2 md:col-span-4 md:grid-cols-2">
        {stats.map(s => (
          <div key={s.label} className={cn(TILE, 'flex flex-col justify-center')}>
            <dt className="text-xs text-muted-foreground">{s.label}</dt>
            <dd className="text-sm font-semibold tabular-nums text-foreground">{s.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
