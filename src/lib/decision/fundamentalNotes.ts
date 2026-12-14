// Deterministic "How to use it" sentences for the Business tab: metric × level vs peers × trend. No AI.
export type MeasureId = 'revenue' | 'revenue_growth' | 'gross_margin' | 'operating_margin' | 'fcf' | 'capex_pct' | 'debt_equity' | 'share_change' | 'rnd_pct';
export type VsPeers = 'above' | 'near' | 'below' | null;
export type TrendDir = 'up' | 'down' | 'flat' | null;
export interface Trend { dir: TrendDir; streak: number }

export interface Measure { id: MeasureId; plain: string; pro: string; sub: string; kind: 'usd' | 'pct' | 'x'; better: 'higher' | 'lower' | 'neutral'; peerKey: string; formula: string }
export const MEASURES: Measure[] = [
  { id: 'revenue', plain: 'Sales', pro: 'Revenue', sub: 'last fiscal year', kind: 'usd', better: 'higher', peerKey: 'revenue', formula: 'Revenue reported in the 10-K' },
  { id: 'revenue_growth', plain: 'Sales growth', pro: 'Revenue growth YoY', sub: 'vs prior year', kind: 'pct', better: 'higher', peerKey: 'revenue_growth', formula: 'Revenue ÷ prior-year revenue − 1' },
  { id: 'gross_margin', plain: 'Gross margin', pro: 'Gross margin', sub: 'kept from each $1 of sales after making the product', kind: 'pct', better: 'higher', peerKey: 'gross_margin', formula: 'Gross profit ÷ revenue (gross profit = revenue − cost of revenue when not reported)' },
  { id: 'operating_margin', plain: 'Operating margin', pro: 'Operating margin', sub: 'profit from running the business', kind: 'pct', better: 'higher', peerKey: 'operating_margin', formula: 'Operating income ÷ revenue' },
  { id: 'fcf', plain: 'Free cash flow', pro: 'FCF (OCF − capex)', sub: 'cash left after investing', kind: 'usd', better: 'higher', peerKey: 'fcf_margin', formula: 'Operating cash flow − capital spending; peers compared as % of sales' },
  { id: 'capex_pct', plain: 'Spending on factories', pro: 'Capex % of sales', sub: 'capital spending as % of sales', kind: 'pct', better: 'neutral', peerKey: 'capex_pct', formula: 'Capital spending ÷ revenue' },
  { id: 'debt_equity', plain: "Debt vs owners' money", pro: 'Debt / equity', sub: 'long-term debt ÷ shareholder equity', kind: 'x', better: 'lower', peerKey: 'debt_equity', formula: 'Long-term debt ÷ shareholders’ equity at fiscal year end' },
  { id: 'share_change', plain: 'Share count change', pro: 'Diluted shares YoY', sub: 'negative = buybacks', kind: 'pct', better: 'lower', peerKey: 'share_change', formula: 'Diluted weighted-average shares ÷ prior year − 1' },
  { id: 'rnd_pct', plain: 'Research spending', pro: 'R&D % of sales', sub: 'R&D as % of sales', kind: 'pct', better: 'neutral', peerKey: 'rnd_pct', formula: 'Research and development expense ÷ revenue' },
];

/** Within ±10% of the peer median (or ±1 point for small percentages) counts as "near". */
export function compareToPeers(value: number | null, median: number | null, kind: Measure['kind'] = 'pct'): VsPeers {
  if (value == null || median == null || !Number.isFinite(value) || !Number.isFinite(median)) return null;
  const band = Math.max(Math.abs(median) * 0.1, kind === 'pct' ? 0.01 : 0);
  if (Math.abs(value - median) <= band) return 'near';
  return value > median ? 'above' : 'below';
}

/** Overall direction (latest vs earliest, ±3% band) and how many latest year-on-year moves ran the same way. */
export function trendOf(values: (number | null)[]): Trend {
  const v = values.filter((x): x is number => x != null && Number.isFinite(x));
  if (v.length < 2) return { dir: null, streak: 0 };
  const first = v[0], last = v[v.length - 1];
  const band = Math.max(Math.abs(first) * 0.03, 0.005);
  const dir: TrendDir = last - first > band ? 'up' : first - last > band ? 'down' : 'flat';
  let streak = 0;
  const lastMove = Math.sign(v[v.length - 1] - v[v.length - 2]);
  for (let i = v.length - 1; i > 0 && lastMove !== 0 && Math.sign(v[i] - v[i - 1]) === lastMove; i--) streak++;
  return { dir, streak };
}

/** Improving/worsening for the sparkline colour; neutral measures never get a judgement. */
export function trendTone(m: Measure, t: Trend): 'good' | 'bad' | 'unknown' {
  if (!t.dir || t.dir === 'flat' || m.better === 'neutral') return 'unknown';
  return (t.dir === 'up') === (m.better === 'higher') ? 'good' : 'bad';
}

const WORDS = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five'];
/** Only directional measures with a real comparison enter the health verdict. */
export function peerHealth(values: Record<string, number | null>, peer: Record<string, { median: number | null }>) {
  let count = 0, worse = 0;
  for (const m of MEASURES) {
    if (m.better === 'neutral') continue;
    const value = values[m.id === 'fcf' ? 'fcf_margin' : m.id] ?? null;
    const vs = compareToPeers(value, peer[m.peerKey]?.median ?? null, m.id === 'fcf' ? 'pct' : m.kind);
    if (!vs) continue;
    count++;
    if (vs !== 'near' && (vs === 'above') !== (m.better === 'higher')) worse++;
  }
  return { count, worse, text: count ? `${worse} of ${count} worse than peers` : 'Peer comparison unavailable' };
}
export function shortBusinessNotes(years: { values: Record<string, number | null> }[]) {
  if (!years.length) return [];
  const latest = years[years.length - 1].values;
  const trend = trendOf(years.map(y => y.values.revenue ?? null));
  const notes: string[] = [];
  if (trend.dir && trend.dir !== 'flat' && trend.streak > 0) notes.push(`Sales have ${trend.dir === 'down' ? 'shrunk' : 'grown'} ${trend.streak} year${trend.streak === 1 ? '' : 's'} in a row`);
  else if (trend.dir === 'flat') notes.push('Sales are roughly flat');
  if (latest.operating_margin != null) notes.push(latest.operating_margin < 0 ? 'the core business lost money last fiscal year' : 'the core business was profitable last fiscal year');
  return notes;
}
const years = (n: number) => `${WORDS[n] ?? n} year${n === 1 ? '' : 's'}`;

export function howToUse(id: MeasureId, vs: VsPeers, t: Trend, latest: number | null): string {
  if (latest == null) return 'Not reported in the filings, so this line cannot be judged.';
  const falling = t.dir === 'down', rising = t.dir === 'up';
  switch (id) {
    case 'revenue':
      if (falling && t.streak >= 2) return `${years(t.streak)} of shrinking sales. A turnaround story needs this line to bend up first.`;
      if (rising) return 'Sales are growing. Check that growth comes with better margins, not just more spending.';
      return 'Sales are roughly flat. Look to growth and margins for what changes next.';
    case 'revenue_growth':
      if (latest < 0) return vs === 'below' ? 'Shrinking while similar companies grow. Watch the next quarter for the gap to close.' : 'Sales are shrinking. Growth turning positive would be the first sign of recovery.';
      return vs === 'above' ? 'Growing faster than most similar companies. Check it lasts more than one year.' : 'Growing, but not faster than similar companies.';
    case 'gross_margin':
      if (falling) return vs === 'below' ? 'Keeps less of each sale than peers, and less each year. Pricing power or costs are a problem to watch.' : 'Margin is slipping. A rising line would show costs or prices improving.';
      return vs === 'below' ? 'Keeps less of each sale than most peers.' : vs === 'above' ? 'Keeps more of each sale than most peers — a sign of pricing power.' : 'Similar to peers.';
    case 'operating_margin':
      if (latest < 0) return 'The core business lost money last year. Profit returning is the key thing to watch.';
      if (falling) return 'Profit from operations is shrinking. Check whether spending or weaker sales is the cause.';
      return vs === 'above' ? 'Runs more profitably than most peers.' : 'Profitable, but not more than peers.';
    case 'fcf':
      if (latest < 0) return 'Spends more cash than it brings in. It must fund the gap with debt, new shares or savings.';
      return rising ? 'Cash left after investing is growing — room for debt payments or buybacks.' : 'Brings in more cash than it spends.';
    case 'capex_pct':
      if (vs === 'above') return 'Spends far more on factories than peers. This pays off only if the new capacity fills with customers.';
      return vs === 'below' ? 'Spends less on factories than peers, leaving more cash free.' : 'Factory spending is similar to peers.';
    case 'debt_equity':
      if (rising) return 'Debt is growing faster than owners’ money. Check interest costs in the next report.';
      return vs === 'above' ? 'Uses more debt than most peers, so bad years hurt more.' : 'Debt is moderate compared with peers.';
    case 'share_change':
      if (latest > 0.02) return 'More shares each year means each share owns a smaller slice. Check what the new money pays for.';
      if (latest < -0.005) return 'Fewer shares (buybacks): each share owns a bigger slice.';
      return 'Share count is roughly stable.';
    case 'rnd_pct':
      return vs === 'above' ? 'Spends more on research than peers — a bet on future products that shows up in sales years later.' : vs === 'below' ? 'Spends less on research than peers.' : 'Research spending is similar to peers.';
  }
}
