/** Chart bar shaping (pure): daily → weekly/monthly, minute → 5m/15m/1h in New York time, range windows. */
import type { ChartBar } from './indicators';

export type ChartRange = '1D' | '5D' | '1M' | '3M' | '6M' | 'YTD' | '1Y' | '5Y' | 'MAX' | 'SINCE';
export type CandleSize = '5m' | '15m' | '1h' | 'D' | 'W' | 'M';
export const INTRADAY_RANGES: ChartRange[] = ['1D', '5D'];
export const INTRADAY_SIZES: CandleSize[] = ['5m', '15m', '1h'];
export const isIntraday = (r: ChartRange) => INTRADAY_RANGES.includes(r);

export interface DailyIn { date: string; open?: number | null; high?: number | null; low?: number | null; close: number; volume?: number | null }
export interface MinuteIn { t: number; o: number; h: number; l: number; c: number; v?: number | null }

const dayTime = (d: string) => Date.parse(`${d}T00:00:00Z`) / 1000;

export function dailyBars(rows: DailyIn[]): ChartBar[] {
  return rows.flatMap(b => b.open != null && b.high != null && b.low != null
    ? [{ time: dayTime(b.date), label: b.date, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume ?? null, session: b.date }] : []);
}

function merge(out: ChartBar[], b: ChartBar, key: string, keys: string[]) {
  const last = out[out.length - 1];
  if (!last || keys[keys.length - 1] !== key) { out.push({ ...b }); keys.push(key); return; }
  last.high = Math.max(last.high, b.high); last.low = Math.min(last.low, b.low); last.close = b.close;
  last.volume = last.volume == null || b.volume == null ? null : last.volume + b.volume;
}

/** Weekly candles start Monday; monthly candles start on the 1st. */
export function groupDaily(bars: ChartBar[], size: 'D' | 'W' | 'M'): ChartBar[] {
  if (size === 'D') return bars;
  const out: ChartBar[] = [], keys: string[] = [];
  for (const b of bars) {
    const t = new Date(`${b.label}T00:00:00Z`);
    if (size === 'W') t.setUTCDate(t.getUTCDate() - ((t.getUTCDay() + 6) % 7)); else t.setUTCDate(1);
    merge(out, b, t.toISOString().slice(0, 10), keys);
  }
  return out;
}

const NY = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
/** New York wall-clock parts for a UTC millisecond timestamp. */
export function nyParts(ms: number) {
  const p = Object.fromEntries(NY.formatToParts(new Date(ms)).map(x => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute), hh: p.hour, mm: p.minute };
}

/** Regular-session (9:30–16:00 New York) minute bars grouped into 5m/15m/1h. Chart time = NY wall clock so the axis reads in ET. */
export function intradayBars(rows: MinuteIn[], size: '5m' | '15m' | '1h'): ChartBar[] {
  const step = size === '5m' ? 5 : size === '15m' ? 15 : 60;
  const out: ChartBar[] = [], keys: string[] = [];
  for (const r of rows) {
    const p = nyParts(r.t);
    if (p.minutes < 570 || p.minutes >= 960) continue;
    const bucket = 570 + Math.floor((p.minutes - 570) / step) * step;
    const hh = String(Math.floor(bucket / 60)).padStart(2, '0'), mm = String(bucket % 60).padStart(2, '0');
    const time = Date.parse(`${p.date}T${hh}:${mm}:00Z`) / 1000;
    merge(out, { time, label: `${p.date} ${hh}:${mm} ET`, open: r.o, high: r.h, low: r.l, close: r.c, volume: r.v ?? null, session: p.date }, `${p.date}-${bucket}`, keys);
  }
  return out;
}

/** Start time (chart seconds) of a range ending at the last bar. */
export function rangeStart(range: ChartRange, bars: ChartBar[], since?: string | null): number | null {
  const last = bars[bars.length - 1]; if (!last) return null;
  if (range === 'MAX') return bars[0].time;
  if (range === 'SINCE') return since ? dayTime(since) : bars[0].time;
  if (range === '1D' || range === '5D') {
    const sessions = [...new Set(bars.map(b => b.session))];
    const keep = sessions.slice(range === '1D' ? -1 : -5)[0];
    return bars.find(b => b.session === keep)?.time ?? bars[0].time;
  }
  const d = new Date(last.time * 1000);
  if (range === 'YTD') return Date.UTC(d.getUTCFullYear(), 0, 1) / 1000;
  const months = { '1M': 1, '3M': 3, '6M': 6, '1Y': 12, '5Y': 60 }[range];
  d.setUTCMonth(d.getUTCMonth() - months);
  return Math.max(bars[0].time, d.getTime() / 1000);
}

/** Snap an event date to the bar that contains it (for weekly/monthly candles). */
export function barTimeFor(date: string, bars: ChartBar[]): number | null {
  const t = dayTime(date);
  if (!bars.length || t < bars[0].time) return null;
  let lo = 0, hi = bars.length - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (bars[mid].time <= t) lo = mid; else hi = mid - 1; }
  return bars[lo].time;
}
