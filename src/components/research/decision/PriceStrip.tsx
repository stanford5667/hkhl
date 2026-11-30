import { useMemo, useState } from 'react';
import { Bar, ComposedChart, CartesianGrid, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { Goal } from '@/lib/decision/goals';
import { lastMonths, sinceDate, smaSeries, type PriceBar } from '@/lib/decision/priceStats';
import type { ResolvedMetrics } from '@/lib/metrics/resolveMetrics';
import { pct, usd } from '@/lib/decision/format';
import { FOCUS, TILE } from './ui';

type Range = '3M' | '1Y' | '5Y' | 'since';

/** Full-size stock price chart using the same verified bars as the decision evidence. */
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
  const latestClose = data[data.length - 1]?.close;
  const axisDate = (date: string) => new Date(`${date}T00:00:00`).toLocaleDateString('en-US', { month: 'short', year: range === '5Y' || range === 'since' ? '2-digit' : undefined, day: range === '3M' ? 'numeric' : undefined });
  const stats = [
    { label: '3-month', value: r3 == null ? '—' : pct(r3) },
    { label: '1-year', value: r1 == null ? '—' : pct(r1) },
    { label: 'Day range', value: dayLow && dayHigh ? `${usd(dayLow, 2)}–${usd(dayHigh, 2)}` : '—' },
    { label: '50-day avg', value: s50 == null ? '—' : usd(s50, 2) },
  ];
  if (!bars.length) return null;
  return (
    <section aria-label="Stock price chart" className="min-w-0 space-y-4 rounded-2xl border border-border bg-card p-4 md:p-6">
      <div className="min-w-0">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-foreground">How has the price moved?</h2>
            <p className="text-xs text-muted-foreground">Closing price · 50-day average{hasVolume ? ' · Volume' : ''}</p>
          </div>
          <div role="radiogroup" aria-label="Chart range" className="flex gap-1">
            {ranges.map(r => (
              <Button key={r} type="button" variant="outline" size="sm" role="radio" aria-checked={range === r} onClick={() => setRange(r)}
                className={cn('min-w-[48px] text-xs', FOCUS, range === r ? 'border-cta text-foreground' : 'border-border text-muted-foreground hover:text-foreground')}>
                {r === 'since' ? 'Since buy' : r}
              </Button>
            ))}
          </div>
        </div>
        <div className="h-[300px] min-w-0 md:h-[360px]">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeDasharray="3 3" />
              <XAxis dataKey="date" tickFormatter={axisDate} minTickGap={48} tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }} axisLine={false} tickLine={false} />
              <YAxis yAxisId="p" orientation="right" domain={['auto', 'auto']} width={64} tickFormatter={v => usd(v, 0)} tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }} axisLine={false} tickLine={false} />
              <YAxis yAxisId="v" hide domain={[0, (max: number) => max * 4]} />
              <Tooltip contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 12, fontSize: 12 }}
                labelFormatter={date => new Date(`${date}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                formatter={(v: number, n: string) => [n === 'volume' ? v.toLocaleString() : usd(v, 2), n === 'sma' ? '50-day avg' : n === 'close' ? 'Close' : 'Volume']} />
              {hasVolume && <Bar yAxisId="v" dataKey="volume" fill="hsl(var(--border))" isAnimationActive={false} />}
              {latestClose != null && <ReferenceLine yAxisId="p" y={latestClose} stroke="hsl(var(--cta))" strokeDasharray="3 3" />}
              <Line yAxisId="p" dataKey="close" stroke="hsl(var(--cta))" dot={false} strokeWidth={2} isAnimationActive={false} />
              <Line yAxisId="p" dataKey="sma" stroke="hsl(var(--warning))" dot={false} strokeWidth={1.25} strokeDasharray="4 3" isAnimationActive={false} connectNulls />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-2 md:grid-cols-4">
        {stats.map(s => (
          <div key={s.label} className={cn(TILE, 'flex flex-col justify-center')}>
            <dt className="text-xs text-muted-foreground">{s.label}</dt>
            <dd className="text-sm font-semibold tabular-nums text-foreground">{s.value}</dd>
          </div>
        ))}
      </dl>
      <div className="space-y-1 text-xs text-muted-foreground">
        <p>How you'd use this: Compare price moves with the longer-term trend.</p>
        <p>Evidence: Polygon · {data[0]?.date}–{data[data.length - 1]?.date} · Feeds: Trend and swings</p>
      </div>
    </section>
  );
}
