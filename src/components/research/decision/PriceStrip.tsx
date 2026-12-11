import { useEffect, useMemo, useRef, useState } from 'react';
import { createChart, CrosshairMode, LineStyle, type IChartApi, type ISeriesApi, type UTCTimestamp } from 'lightweight-charts';
import { L } from '@/lib/decision/questionSets';
import type { ExperienceLevel } from '@/hooks/useExperienceLevel';
import { snapPrice, validPrices, type TradePrices } from '@/lib/decision/tradePlan';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { Goal } from '@/lib/decision/goals';
import { filterBadBars, smaSeries, type PriceBar } from '@/lib/decision/priceStats';
import type { ResolvedMetrics } from '@/lib/metrics/resolveMetrics';
import { closeDay, priceSummary } from '@/lib/decision/format';
import { Skeleton } from '@/components/ui/skeleton';
import { FOCUS, SELECTED, UNSELECTED, radioKeys, rove } from './ui';

type Range = '3M' | '1Y' | '5Y' | 'since';
type Interval = 'D' | 'W';
type Candle = { date: string; open: number; high: number; low: number; close: number; volume: number | null };

const toTime = (d: string) => (Date.parse(`${d}T00:00:00Z`) / 1000) as UTCTimestamp;
const MONTHS: Record<Exclude<Range, 'since'>, number> = { '3M': 3, '1Y': 12, '5Y': 60 };

/** Groups daily bars into weekly or monthly candles. */
function aggregate(bars: PriceBar[], interval: Interval): Candle[] {
  const daily: Candle[] = bars.flatMap(b => b.open != null && b.high != null && b.low != null ? [{ date: b.date, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume ?? null }] : []);
  if (interval === 'D') return daily;
  const key = (d: string) => {
    const t = new Date(`${d}T00:00:00Z`); t.setUTCDate(t.getUTCDate() - ((t.getUTCDay() + 6) % 7));
    return t.toISOString().slice(0, 10);
  };
  const out: Candle[] = []; let k = '';
  for (const b of daily) {
    const kk = key(b.date), last = out[out.length - 1];
    if (kk !== k || !last) { out.push({ ...b }); k = kk; }
    else { last.high = Math.max(last.high, b.high); last.low = Math.min(last.low, b.low); last.close = b.close; last.volume = last.volume == null || b.volume == null ? null : last.volume + b.volume; }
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
export function PriceStrip(props: {
  bars: PriceBar[]; goal: Goal; since: string | null; metrics: ResolvedMetrics; dayLow?: number | null; dayHigh?: number | null;
  price?: number | null; loading?: boolean; error?: boolean; compactLayout?: boolean; bare?: boolean;
  tradePrices?: TradePrices | null; floor?: number | null; level?: ExperienceLevel; onPlanChange?: (p: TradePrices) => void;
}) {
  const box = props.bare ? 'p-1' : 'rounded-2xl border border-border bg-card p-4 md:p-6';
  if (props.loading) return <section aria-label="Stock price chart" aria-busy="true" className={box}><Skeleton className="h-5 w-2/3" /><Skeleton className="mt-4 h-[280px]" /></section>;
  if (props.error || !props.bars.length) {
    return <section aria-label="Stock price chart" className={box}><p className="text-sm text-muted-foreground">{props.error ? 'The price chart couldn\'t load. Reload the page to try again.' : '— · Not available yet'}</p></section>;
  }
  return <Chart {...props} />;
}

function Chart({ bars: rawBars, goal, since, metrics, price, tradePrices, floor, level = 'intermediate', onPlanChange, bare }: Parameters<typeof PriceStrip>[0]) {
  const { bars, ignored } = useMemo(() => filterBadBars(rawBars), [rawBars]);
  const initial: Range = goal === 'trade' ? '3M' : goal === 'hold' && since ? 'since' : '1Y';
  const [range, setRange] = useState<Range>(initial);
  const [interval, setInterval] = useState<Interval>(goal === 'trade' ? 'D' : 'W');
  const box = useRef<HTMLDivElement>(null);
  const r3m = metrics.return_3m.value, r1y = metrics.return_1y.value;
  const summary = priceSummary(r3m, r1y, price ?? bars[bars.length - 1]?.close ?? null, metrics.sma50.value).replace(/\bUp\b/g, 'Rising').replace(/\bDown\b/g, 'Falling');
  const chartRef = useRef<IChartApi | null>(null);
  const series = useRef<{ c: ISeriesApi<'Candlestick'>; v: ISeriesApi<'Histogram'>; s: ISeriesApi<'Line'> } | null>(null);
  const candles = useMemo(() => aggregate(bars, interval), [bars, interval]);
  const planLive = useRef({ prices: tradePrices, onChange: onPlanChange });
  planLive.current = { prices: tradePrices, onChange: onPlanChange };

  useEffect(() => {
    if (!box.current) return;
    const muted = css('--muted-foreground'), border = css('--border');
    const chart = createChart(box.current, {
      autoSize: true,
      layout: { background: { color: 'transparent' }, textColor: muted, fontSize: 12, attributionLogo: false },
      grid: { vertLines: { visible: false }, horzLines: { color: border } },
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: { borderColor: border },
      timeScale: { borderColor: border, rightOffset: 4 },
      handleScale: { mouseWheel: true, pinch: true, axisPressedMouseMove: true },
      handleScroll: { mouseWheel: false, pressedMouseMove: true, horzTouchDrag: true },
    });
    const c = chart.addCandlestickSeries({ upColor: css('--success'), downColor: css('--destructive'), borderVisible: false, wickUpColor: css('--success'), wickDownColor: css('--destructive') });
    const s = chart.addLineSeries({ color: css('--warning'), lineWidth: 1, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false });
    const v = chart.addHistogramSeries({ priceScaleId: 'vol', priceFormat: { type: 'volume' }, lastValueVisible: false, priceLineVisible: false });
    // Volume lives on its own overlay scale so it can never stretch the price axis.
    chart.priceScale('vol').applyOptions({ scaleMargins: { top: 0.85, bottom: 0 }, visible: false });
    // Small bottom margin keeps axis labels above zero; volume bars sit under the lowest candles.
    c.priceScale().applyOptions({ scaleMargins: { top: 0.06, bottom: 0.06 }, autoScale: true });
    c.applyOptions({ autoscaleInfoProvider: (original: () => { priceRange: { minValue: number; maxValue: number } } | null) => { const info = original(); return info ? { ...info, priceRange: { minValue: Math.max(0, info.priceRange.minValue), maxValue: info.priceRange.maxValue } } : null; } });
    s.applyOptions({ autoscaleInfoProvider: () => null });
    chartRef.current = chart; series.current = { c, v, s };
    return () => { chart.remove(); chartRef.current = null; series.current = null; };
  }, []);

  useEffect(() => {
    const sr = series.current; if (!sr) return;
    sr.c.setData(candles.map(b => ({ time: toTime(b.date), open: b.open, high: b.high, low: b.low, close: b.close })));
    sr.v.setData(candles.flatMap(b => b.volume == null ? [] : [{ time: toTime(b.date), value: b.volume, color: css(b.close >= b.open ? '--success' : '--destructive') }]));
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

  useEffect(() => {
    const sr = series.current;
    if (!sr || goal !== 'trade' || !tradePrices) return;
    sr.c.applyOptions({ autoscaleInfoProvider: original => { const info = original(); if (!info) return null; return { ...info, priceRange: { minValue: Math.max(0, Math.min(info.priceRange.minValue, tradePrices.stop, floor ?? tradePrices.stop)), maxValue: Math.max(info.priceRange.maxValue, tradePrices.target) } }; } });
    const names = { entry: L({ level }, 'Buy at', 'Entry'), stop: L({ level }, 'Sell if', 'Stop'), target: L({ level }, 'Take profit', 'Target') };
    const lines = (['entry', 'stop', 'target'] as const).map(key => sr.c.createPriceLine({ price: tradePrices[key], color: css(key === 'entry' ? '--cta' : key === 'stop' ? '--destructive' : '--success'), lineWidth: 2, lineStyle: LineStyle.Solid, axisLabelVisible: true, title: `${names[key]} ${tradePrices[key].toFixed(2)}` }));
    if (floor != null && floor < tradePrices.entry) lines.push(sr.c.createPriceLine({ price: floor, color: css('--muted-foreground'), lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: `${L({ level }, 'Floor', 'Support')} ${floor.toFixed(2)}` }));
    return () => { if (series.current !== sr) return; for (const line of lines) sr.c.removePriceLine(line); sr.c.applyOptions({ autoscaleInfoProvider: (original: () => { priceRange: { minValue: number; maxValue: number } } | null) => { const info = original(); return info ? { ...info, priceRange: { minValue: Math.max(0, info.priceRange.minValue), maxValue: info.priceRange.maxValue } } : null; } }); };
  }, [tradePrices?.entry, tradePrices?.stop, tradePrices?.target, floor, level, goal]);

  useEffect(() => {
    const el = box.current, chart = chartRef.current, sr = series.current;
    if (!el || !chart || !sr || goal !== 'trade') return;
    let dragging: keyof TradePrices | null = null;
    const down = (e: PointerEvent) => {
      const p = planLive.current.prices;
      if (!p || !planLive.current.onChange) return;
      const y = e.clientY - el.getBoundingClientRect().top;
      const near = (['entry', 'stop', 'target'] as const).map(key => ({ key, distance: Math.abs((sr.c.priceToCoordinate(p[key]) ?? -10000) - y) })).sort((a, b) => a.distance - b.distance)[0];
      if (!near || near.distance > 10) return;
      dragging = near.key; e.preventDefault(); e.stopImmediatePropagation();
      el.setPointerCapture(e.pointerId);
      chart.applyOptions({ handleScroll: { pressedMouseMove: false, horzTouchDrag: false } });
    };
    const move = (e: PointerEvent) => {
      const current = planLive.current;
      if (!dragging || !current.prices) return;
      e.preventDefault(); e.stopImmediatePropagation();
      const price = sr.c.coordinateToPrice(e.clientY - el.getBoundingClientRect().top);
      if (price == null) return;
      const next = { ...current.prices, [dragging]: snapPrice(price) };
      if (validPrices(next)) current.onChange?.(next);
    };
    const up = (e: PointerEvent) => {
      if (!dragging) return;
      dragging = null; e.stopImmediatePropagation();
      if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
      chart.applyOptions({ handleScroll: { pressedMouseMove: true, horzTouchDrag: true } });
    };
    el.addEventListener('pointerdown', down, true); el.addEventListener('pointermove', move, true); el.addEventListener('pointerup', up, true); el.addEventListener('pointercancel', up, true);
    return () => { el.removeEventListener('pointerdown', down, true); el.removeEventListener('pointermove', move, true); el.removeEventListener('pointerup', up, true); el.removeEventListener('pointercancel', up, true); };
  }, [goal]);

  const ranges: Range[] = since ? ['3M', '1Y', '5Y', 'since'] : ['3M', '1Y', '5Y'];
  const pill = (active: boolean) => cn('h-7 min-w-[44px] rounded-md px-2 text-xs font-medium', FOCUS, active ? SELECTED : UNSELECTED);
  return (
    <section aria-label="Stock price chart" className={cn('flex h-full flex-1 min-w-0 flex-col gap-2', !bare && 'rounded-2xl border border-border bg-card p-4 md:p-6')}>
      <div className="flex flex-wrap items-center gap-3">
        <div role="radiogroup" aria-label="Candle size" onKeyDown={radioKeys} className="flex gap-1">
          {(['D', 'W'] as Interval[]).map((i, n) => (
            <Button variant="outline" key={i} type="button" role="radio" aria-checked={interval === i} tabIndex={rove(interval === i, n, true)} onClick={() => setInterval(i)} className={pill(interval === i)}>
              {i === 'D' ? 'Daily' : 'Weekly'}
            </Button>
          ))}
        </div>
        <div role="radiogroup" aria-label="Chart range" onKeyDown={radioKeys} className="flex gap-1">
          {ranges.map((r, n) => (
            <Button variant="outline" key={r} type="button" role="radio" aria-checked={range === r} tabIndex={rove(range === r, n, true)} onClick={() => setRange(r)} className={pill(range === r)}>
              {r === 'since' ? 'Since buy' : r}
            </Button>
          ))}
        </div>
        <span className="text-xs text-muted-foreground">{interval === 'D' ? '50-day' : '50-week'} average · volume</span>
      </div>
      <div ref={box} data-testid="candle-chart" role="img" aria-label={`Candlestick price chart. ${summary}${tradePrices ? `. Buy at ${tradePrices.entry.toFixed(2)}, Sell if ${tradePrices.stop.toFixed(2)}, Take profit ${tradePrices.target.toFixed(2)}${floor != null ? `, Floor ${floor.toFixed(2)}` : ''}` : ''}`} className={cn("min-w-0 flex-1", goal === "trade" ? "min-h-[380px]" : "min-h-[300px]")} />
      <p className="border-t border-border pt-2 text-sm font-semibold leading-5 text-foreground">{summary || 'Price history'}</p>
      <p className="text-xs text-muted-foreground">Prices: Polygon.io · {interval === 'D' ? 'daily' : 'weekly'}, through {closeDay(rawBars[rawBars.length - 1]?.date)} close{ignored.length ? ` · ${ignored.length} bad price bar${ignored.length > 1 ? 's' : ''} ignored` : ''}{goal === 'trade' && tradePrices ? ' · Drag the Buy, Sell-if and Take-profit lines to change your plan.' : ''}</p>
    </section>
  );
}
