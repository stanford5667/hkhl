export const usd = (v: number, digits = 0) => `${v < 0 ? '−' : ''}$${Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
export const pct = (v: number, digits = 1, signed = true) => `${signed && v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(digits)}%`;
export const times = (v: number) => `${v.toFixed(1)}×`;
export const shortDate = (iso: string) => new Date(iso.slice(0, 10) + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

/** One-line price summary for the chart heading and its accessible label, from resolved metrics. */
export function priceSummary(r3: number | null, r1: number | null, price: number | null, sma50: number | null): string {
  const move = (v: number, span: string) => `${v >= 0 ? 'Up' : 'Down'} ${Math.abs(v).toFixed(0)}% ${span}`;
  const parts: string[] = [];
  if (r3 != null) parts.push(move(r3, 'in 3 months'));
  if (r1 != null) parts.push(move(r1, 'over the year'));
  if (price != null && sma50 != null) parts.push(`${price >= sma50 ? 'above' : 'below'} its 50-day average ${usd(sma50, 2)}`);
  return parts.join(' · ');
}

/** "Dec 1" from a YYYY-MM-DD close date, without timezone shifts. */
export function closeDay(date?: string | null): string {
  if (!date) return 'date not supplied';
  const d = new Date(`${date.slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? date : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

/** Quote time for the header: "as of 3:42 PM ET" during the session, otherwise "as of Dec 1 close". */
export function quoteAsOf(ts: number | null | undefined, now = Date.now()): string {
  if (ts == null || !Number.isFinite(ts)) return 'time not supplied';
  const et = (t: number, o: Intl.DateTimeFormatOptions) => new Date(t).toLocaleString('en-US', { timeZone: 'America/New_York', ...o });
  const sameDay = et(ts, { dateStyle: 'short' }) === et(now, { dateStyle: 'short' });
  const [h, m] = et(ts, { hour: '2-digit', minute: '2-digit', hour12: false }).split(':').map(Number);
  const mins = (h % 24) * 60 + m;
  // Midnight timestamps are date-only quotes: show the session date without a made-up time.
  if (mins === 0) return `as of ${et(ts, { month: 'short', day: 'numeric' })} close`;
  if (sameDay && mins < 960) return `as of ${et(ts, { hour: 'numeric', minute: '2-digit' })} ET`;
  return `as of ${et(ts, { month: 'short', day: 'numeric' })} close`;
}
