import { useEffect, useMemo, useRef, useState } from 'react';
import { createChart, CrosshairMode, type IChartApi, type ISeriesApi, type UTCTimestamp } from 'lightweight-charts';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { Goal } from '@/lib/decision/goals';
import { smaSeries, type PriceBar } from '@/lib/decision/priceStats';
import type { ResolvedMetrics } from '@/lib/metrics/resolveMetrics';
import { pct, usd } from '@/lib/decision/format';
import { FOCUS, TILE } from './ui';

type Range = '1M' | '3M' | '6M' | '1Y' | '5Y' | 'since';
type Interval = 'D' | 'W' | 'M';
type Candle = { date: string; open: number; high: number; low: number; close: number; volume: number };

const toTime = (d: string) => (Date.parse(`${d}T00:00:00Z`) / 1000) as UTCTimestamp;
const MONTHS: Record<Exclude<Range, 'since'>, number> = { '1M': 1, '3M': 3, '6M': 6, '1Y': 12, '5Y': 60 };

/** Groups daily bars into weekly or monthly candles. */
function aggregate(bars: PriceBar[], interval: Interval): Candle[] {
  const daily = bars.map(b => ({ date: b.date, open: b.open ?? b.close, high: b.high ?? b.close, low: b.low ?? b.close, close: b.close, volume: b.volume ?? 0 }));
  if (interval === 'D') return daily;
  const key = (d: string) => {
    if (interval === 'M') return d.slice(0, 7);
    const t = new Date(`${d}T00:00:00Z`); t.setUTCDate(t.getUTCDate() - ((t.getUTCDay() + 6) % 7));
    return t.toISOString().slice(0, 10);
  };
  const out: Candle[] = []; let k = '';
  for (const b of daily) {
    const kk = key(b.date), last = out[out.length - 1];
    if (kk !== k || !last) { out.push({ ...b }); k = kk; }
    else { last.high = Math.max(last.high, b.high); last.low = Math.min(last.low, b.low); last.close = b.close; last.volume += b.volume; }
  }
  return out;
}

/** Resolves a theme token to rgb(), which the chart library can parse (it rejects space-separated hsl). */
function css(v: string) {
  const el = document.createElement('span'); el.style.color = `hsl(${getComputedStyle(document.documentElement).getPropertyValue(v).trim()})`;
  document.body.appendChild(el); const c = getComputedStyle(el).color; el.remove();
  const m = c.match(/[\d.]+/g); return m && m.length >= 3 ? `rgba(${m[0]},${m[1]},${m[2]},${m[3] ?? 1})` : '#888888';
}

/** Candlestick chart (scroll to zoom, drag to pan) using the same verified bars as the decision evidence. */
export function PriceStrip({ bars, goal, since, metrics, dayLow, dayHigh }: {
  bars: PriceBar[]; goal: Goal; since: string | null; metrics: ResolvedMetrics; dayLow?: number | null; dayHigh?: number | null;
}) {
  const initial: Range = goal === 'trade' ? '3M' : goal === 'hold' && since ? 'since' : '5Y';
  const [range, setRange] = useState<Range>(initial);
  const [interval, setInterval] = useState<Interval>(goal === 'trade' ? 'D' : 'W');
  const box = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const series = useRef<{ c: ISeriesApi<'Candlestick'>; v: ISeriesApi<'Histogram'>; s: ISeriesApi<'Line'> } | null>(null);
  const candles = useMemo(() => aggregate(bars, interval), [bars, interval]);

  useEffect(() => {
    if (!box.current) return;
    const muted = css('--muted-foreground'), border = css('--border');
    const chart = createChart(box.current, {
      autoSize: true,
      layout: { background: { color: 'transparent' }, textColor: muted, fontSize: 12 },
      grid: { vertLines: { visible: false }, horzLines: { color: border } },
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: { borderColor: border },
      timeScale: { borderColor: border, rightOffset: 4 },
      handleScale: { mouseWheel: true, pinch: true, axisPressedMouseMove: true },
      handleScroll: { mouseWheel: false, pressedMouseMove: true, horzTouchDrag: true },
    });
    const c = chart.addCandlestickSeries({ upColor: '#16a34a', downColor: '#dc2626', borderVisible: false, wickUpColor: '#16a34a', wickDownColor: '#dc2626' });
    const s = chart.addLineSeries({ color: css('--warning'), lineWidth: 1, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false });
    const v = chart.addHistogramSeries({ priceScaleId: 'vol', priceFormat: { type: 'volume' }, lastValueVisible: false, priceLineVisible: false });
    chart.priceScale('vol').applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
    c.priceScale().applyOptions({ scaleMargins: { top: 0.06, bottom: 0.22 } });
    chartRef.current = chart; series.current = { c, v, s };
    return () => { chart.remove(); chartRef.current = null; series.current = null; };
  }, []);

  useEffect(() => {
    const sr = series.current; if (!sr) return;
    sr.c.setData(candles.map(b => ({ time: toTime(b.date), open: b.open, high: b.high, low: b.low, close: b.close })));
    sr.v.setData(candles.map(b => ({ time: toTime(b.date), value: b.volume, color: b.close >= b.open ? 'rgba(22,163,74,0.35)' : 'rgba(220,38,38,0.35)' })));
    const sma = smaSeries(candles, 50);
    sr.s.setData(candles.flatMap((b, i) => sma[i] == null ? [] : [{ time: toTime(b.date), value: sma[i] as number }]));
  }, [candles]);

  useEffect(() => {
    const chart = chartRef.current; const last = candles[candles.length - 1]; if (!chart || !last) return;
    let from: string;
    if (range === 'since' && since) from = since;
    else { const d = new Date(`${last.date}T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() - MONTHS[range as Exclude<Range, 'since'>]); from = d.toISOString().slice(0, 10); }
    chart.timeScale().setVisibleRange({ from: toTime(from < candles[0].date ? candles[0].date : from), to: toTime(last.date) });
  }, [range, candles, since]);

  const ranges: Range[] = since ? ['1M', '3M', '6M', '1Y', '5Y', 'since'] : ['1M', '3M', '6M', '1Y', '5Y'];
  const r3 = metrics.return_3m.value, r1 = metrics.return_1y.value, s50 = metrics.sma50.value;
  const stats = [
    { label: '3-month', value: r3 == null ? '—' : pct(r3) },
    { label: '1-year', value: r1 == null ? '—' : pct(r1) },
    { label: 'Day range', value: dayLow && dayHigh ? `${usd(dayLow, 2)}–${usd(dayHigh, 2)}` : '—' },
    { label: '50-day avg', value: s50 == null ? '—' : usd(s50, 2) },
  ];
  const pill = (active: boolean) => cn('min-w-[44px] text-xs', FOCUS, active ? 'border-cta text-foreground' : 'border-border text-muted-foreground hover:text-foreground');
  if (!bars.length) return null;
  return (
    <section aria-label="Stock price chart" className="min-w-0 space-y-4 rounded-2xl border border-border bg-card p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-foreground">How has the price moved?</h2>
          <p className="text-xs text-muted-foreground">Candles · 50-bar average · Volume · Scroll to zoom, drag to move</p>
        </div>
        <div className="flex flex-wrap gap-4">
          <div role="radiogroup" aria-label="Candle size" className="flex gap-1">
            {(['D', 'W', 'M'] as Interval[]).map(i => (
              <Button key={i} type="button" variant="outline" size="sm" role="radio" aria-checked={interval === i} onClick={() => setInterval(i)} className={pill(interval === i)}>
                {i === 'D' ? 'Daily' : i === 'W' ? 'Weekly' : 'Monthly'}
              </Button>
            ))}
          </div>
          <div role="radiogroup" aria-label="Chart range" className="flex gap-1">
            {ranges.map(r => (
              <Button key={r} type="button" variant="outline" size="sm" role="radio" aria-checked={range === r} onClick={() => setRange(r)} className={pill(range === r)}>
                {r === 'since' ? 'Since buy' : r}
              </Button>
            ))}
          </div>
        </div>
      </div>
      <div ref={box} data-testid="candle-chart" className="h-[340px] min-w-0 md:h-[420px]" />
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
        <p>Evidence: Polygon · {candles[0]?.date}–{candles[candles.length - 1]?.date} · Feeds: Trend and swings</p>
      </div>
    </section>
  );
}
