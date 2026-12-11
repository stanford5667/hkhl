/**
 * Stock chart indicator math (pure). Reuses the shared charting formulas so every chart in the app agrees.
 */
import { calculateBollingerBands, calculateEMA, calculateMACD, calculateRSI, calculateSMA } from '@/lib/charting/indicators';
import type { Audit, AuditStep } from '@/lib/decision/provenance';

export type IndicatorKind = 'sma' | 'ema' | 'bb' | 'vwap' | 'volume' | 'rsi' | 'macd';
export interface IndicatorSpec { id: string; kind: IndicatorKind; length?: number }
export interface ChartBar { time: number; label: string; open: number; high: number; low: number; close: number; volume: number | null; session?: string }

export const MAX_INDICATORS = 6;

export interface IndicatorInfo {
  kind: IndicatorKind; plain: string; pro: string; pane: 'price' | 'below'; defaultLength?: number;
  explain: string; howUsed: string; intradayOnly?: boolean; lessonPath?: string;
}
export const INDICATORS: Record<IndicatorKind, IndicatorInfo> = {
  sma: { kind: 'sma', plain: 'Moving average', pro: 'SMA', pane: 'price', defaultLength: 50, explain: 'The average closing price over the last N bars; smooths out day-to-day noise.', howUsed: 'Traders watch whether price is above or below it, and when a short average crosses a long one.' },
  ema: { kind: 'ema', plain: 'Fast-reacting average', pro: 'EMA', pane: 'price', defaultLength: 20, explain: 'An average that counts recent closes more, so it turns sooner than a simple average.', howUsed: 'Used like a moving average when you want earlier signals, at the cost of more false turns.' },
  bb: { kind: 'bb', plain: 'Normal price range', pro: 'Bollinger Bands', pane: 'price', defaultLength: 20, explain: 'A 20-bar average with bands 2 standard deviations above and below; about how far price usually strays.', howUsed: 'Narrow bands mean quiet trading that often precedes a big move; touches of a band show stretched prices.' },
  vwap: { kind: 'vwap', plain: 'Average price paid today', pro: 'VWAP', pane: 'price', intradayOnly: true, explain: 'The average price of every share traded since the session opened, weighted by volume.', howUsed: 'Short-term traders compare their price with it; above VWAP means buyers have paid up today.' },
  volume: { kind: 'volume', plain: 'Volume', pro: 'Volume', pane: 'below', explain: 'How many shares traded in each bar.', howUsed: 'Big moves on high volume are taken more seriously than moves on light volume.' },
  rsi: { kind: 'rsi', plain: 'How stretched the price is (RSI)', pro: 'RSI', pane: 'below', defaultLength: 14, explain: 'How stretched recent gains or losses are, 0–100; above 70 is often called overbought, below 30 oversold.', howUsed: 'Traders look for extremes and for price making a new high while RSI does not.' },
  macd: { kind: 'macd', plain: 'Momentum shift (MACD)', pro: 'MACD', pane: 'below', explain: 'The gap between a 12-bar and a 26-bar fast-reacting average, with a 9-bar signal line.', howUsed: 'The MACD line crossing its signal line is read as momentum turning; the bars show the gap.' },
};

export const indicatorName = (s: IndicatorSpec, pro: boolean) => {
  const i = INDICATORS[s.kind];
  const base = pro ? i.pro : i.plain;
  if (s.kind === 'sma' || s.kind === 'ema') return `${base} ${s.length ?? i.defaultLength}`;
  if (s.kind === 'bb') return pro ? 'BB 20, 2' : base;
  if (s.kind === 'rsi') return pro ? `RSI ${s.length ?? 14}` : base;
  if (s.kind === 'macd') return pro ? 'MACD 12, 26, 9' : base;
  return base;
};

export interface IndicatorOutput { lines: Record<string, (number | null)[]> }

/** Session-anchored VWAP: Σ(typical price × volume) ÷ Σ volume, reset when the session changes. */
export function vwap(bars: ChartBar[]): (number | null)[] {
  let pv = 0, vol = 0, missing = false, session: string | undefined;
  return bars.map(b => {
    if (b.session !== session) { pv = 0; vol = 0; missing = false; session = b.session; }
    if (b.volume == null) missing = true;
    if (missing) return null;
    if (b.volume === 0) return vol > 0 ? pv / vol : null;
    pv += ((b.high + b.low + b.close) / 3) * b.volume; vol += b.volume;
    return pv / vol;
  });
}

/** Heikin-Ashi ("smoothed candles"): close = (O+H+L+C)/4, open = (prev HA open + prev HA close)/2. */
export function heikinAshi(bars: ChartBar[]): ChartBar[] {
  const out: ChartBar[] = [];
  bars.forEach((b, i) => {
    const close = (b.open + b.high + b.low + b.close) / 4;
    const open = i === 0 ? (b.open + b.close) / 2 : (out[i - 1].open + out[i - 1].close) / 2;
    out.push({ ...b, open, close, high: Math.max(b.high, open, close), low: Math.min(b.low, open, close) });
  });
  return out;
}

export function computeIndicator(spec: IndicatorSpec, bars: ChartBar[]): IndicatorOutput {
  const closes = bars.map(b => b.close);
  const n = spec.length ?? INDICATORS[spec.kind].defaultLength ?? 0;
  switch (spec.kind) {
    case 'sma': return { lines: { value: calculateSMA(closes, n) } };
    case 'ema': return { lines: { value: calculateEMA(closes, n) } };
    case 'bb': { const b = calculateBollingerBands(closes, 20, 2); return { lines: { upper: b.upper, middle: b.middle, lower: b.lower } }; }
    case 'vwap': return { lines: { value: vwap(bars) } };
    case 'volume': return { lines: { value: bars.map(b => b.volume) } };
    case 'rsi': return { lines: { value: calculateRSI(closes, n) } };
    case 'macd': { const m = calculateMACD(closes, 12, 26, 9); return { lines: { macd: m.macd, signal: m.signal, histogram: m.histogram } }; }
  }
}

const fmt = (x: number | null | undefined, d = 2) => (x == null || !Number.isFinite(x) ? '—' : x.toFixed(d));

/** Check-the-math record for one indicator value at bar index i, built from the same inputs the chart drew. */
export function indicatorAudit(spec: IndicatorSpec, bars: ChartBar[], i: number, out: IndicatorOutput, pro: boolean, source = 'Polygon.io'): Audit {
  const name = indicatorName(spec, pro);
  const n = spec.length ?? INDICATORS[spec.kind].defaultLength ?? 0;
  const at = bars[i];
  const window = spec.kind === 'macd' ? 35 : spec.kind === 'vwap' ? bars.filter(b => b.session === at?.session).length : spec.kind === 'rsi' ? n + 1 : Math.max(n, 1);
  const from = Math.max(0, i - window + 1);
  const smoothed = ['ema', 'rsi', 'macd'].includes(spec.kind);
  const used = spec.kind === 'vwap' ? bars.slice(0, i + 1).filter(b => b.session === at?.session) : bars.slice(smoothed ? 0 : from, i + 1);
  const value = Object.entries(out.lines).map(([k, arr]) => `${k === 'value' ? name : k} ${fmt(arr[i], spec.kind === 'volume' ? 0 : 2)}`).join(' · ');
  const formula: Record<IndicatorKind, string> = {
    sma: `Sum of the last ${n} closes ÷ ${n}`,
    ema: `EMA = (close − previous EMA) × 2/(${n}+1) + previous EMA; first value = ${n}-bar simple average`,
    bb: 'Middle = 20-bar average of closes; upper/lower = middle ± 2 × population standard deviation of those 20 closes',
    vwap: 'Σ((high + low + close)/3 × volume) ÷ Σ volume, from the session open',
    volume: 'Shares traded in the bar, as reported',
    rsi: `Average gain ÷ average loss over ${n} bars (Wilder smoothing: (prev × ${n - 1} + current) ÷ ${n}); RSI = 100 − 100/(1 + ratio)`,
    macd: 'MACD = 12-bar EMA − 26-bar EMA of closes; signal = 9-bar EMA of MACD; bars = MACD − signal',
  };
  const steps: AuditStep[] = [
    { label: 'Bar', value: at?.label ?? '—', kind: 'provider', source, asOf: at?.label },
    { label: 'Period', value: spec.kind === 'bb' ? '20 bars, 2 standard deviations' : spec.kind === 'macd' ? '12, 26, 9 bars' : spec.kind === 'vwap' ? 'Current session' : spec.kind === 'volume' ? '1 bar' : `${n} bars`, kind: 'user', source: 'Your chart settings' },
    { label: 'Inputs used', value: `${used.length} bars, ${used[0]?.label ?? '—'} to ${at?.label ?? '—'}${smoothed ? ' (complete smoothing inputs, from the first seed)' : ''}`, kind: 'provider', source, asOf: at?.label },
    { label: 'Formula', value: formula[spec.kind], kind: 'calculated', source: 'Asset Labs chart math', formula: formula[spec.kind] },
    { label: 'Result', value, kind: 'calculated', source: 'Asset Labs chart math', asOf: at?.label },
  ];
  return {
    result: value, rule: INDICATORS[spec.kind].explain, method: formula[spec.kind],
    verify: 'Copy the input rows into a spreadsheet and apply the formula; values match to the cent.',
    methodVersion: 'chart-indicators-v1', computedAt: new Date().toISOString(), steps,
    rows: used.map(b => ({ bar: b.label, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume ?? '—' })),
  };
}

/** Ruler between two points: price change, % change and bar count. */
export function measure(a: { price: number; index: number; time?: number }, b: { price: number; index: number; time?: number }) {
  const change = b.price - a.price;
  return { change, pct: a.price ? change / a.price : null, bars: Math.abs(Math.round(b.index) - Math.round(a.index)), days: a.time == null || b.time == null ? null : Math.abs(b.time - a.time) / 86400 };
}

/** % change of each close from the first close in view. */
export function pctFromStart(closes: number[]): (number | null)[] {
  const base = closes[0];
  return closes.map(c => (base ? c / base - 1 : null));
}
