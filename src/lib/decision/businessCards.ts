import type { Measure, MeasureId, VsPeers } from './fundamentalNotes';

/** Card groups for the Business tab; unlisted measures fall into the last group. */
export const BUSINESS_GROUPS: { title: string; ids: MeasureId[] }[] = [
  { title: 'Growth', ids: ['revenue', 'revenue_growth'] },
  { title: 'Profitability', ids: ['gross_margin', 'operating_margin'] },
  { title: 'Cash & investment', ids: ['fcf', 'capex_pct', 'rnd_pct'] },
  { title: 'Balance sheet & shareholders', ids: ['debt_equity', 'share_change'] },
];

export function groupMeasures<T extends { m: Measure }>(rows: T[]) {
  const listed = new Set(BUSINESS_GROUPS.flatMap(g => g.ids));
  return BUSINESS_GROUPS.map((g, i) => ({
    title: g.title,
    rows: rows.filter(r => g.ids.includes(r.m.id) || (i === BUSINESS_GROUPS.length - 1 && !listed.has(r.m.id))),
  })).filter(g => g.rows.length);
}

/** worse/better relative to peers given which direction is better; null when not comparable. */
export function peerOutcome(m: Measure, vs: VsPeers, hasMedian: boolean): 'worse' | 'better' | 'near' | null {
  if (m.better === 'neutral' || !hasMedian || !vs) return null;
  if (vs === 'near') return 'near';
  return (vs === 'above') === (m.better === 'higher') ? 'better' : 'worse';
}

export interface Verdict { text: string; tone: 'bad' | 'good' | 'neutral' }
export function businessVerdict(rows: { m: Measure; vs: VsPeers; hasMedian: boolean }[]): Verdict {
  const out = rows.map(r => peerOutcome(r.m, r.vs, r.hasMedian)).filter(o => o != null);
  if (!out.length) return { text: 'Peer comparison unavailable', tone: 'neutral' };
  const worse = out.filter(o => o === 'worse').length, better = out.filter(o => o === 'better').length;
  const tone = worse > out.length / 2 ? 'bad' : better > out.length / 2 ? 'good' : 'neutral';
  return { text: `${worse} of ${out.length} worse than peers`, tone };
}

/** Company fill (from the zero line to value) and peer tick on a shared 0–100% scale; null without both numbers. */
export function barPositions(value: number | null, median: number | null) {
  if (value == null || median == null || !Number.isFinite(value) || !Number.isFinite(median)) return null;
  const lo = Math.min(0, value, median), hi = Math.max(0, value, median), span = hi - lo || 1;
  const pos = (x: number) => Math.min(100, Math.max(0, ((x - lo) / span) * 100));
  const zero = pos(0), v = pos(value);
  return { fillStart: Math.min(zero, v), fillEnd: Math.max(zero, v), tick: pos(median) };
}
