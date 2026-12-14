export type SummaryTone = 'good' | 'bad' | 'mixed';
export interface ShortVersionInput {
  return3m: number | null; return1y: number | null;
  businessAnswer: string | null; businessStatus: SummaryTone | 'unknown';
  businessNotes: string[]; signedIn: boolean; blockers: number; rulesKnown: boolean;
  worstDropPct: number | null;
}
const known = (v: number | null) => v != null && Number.isFinite(v);
const move = (v: number) => v === 0 ? 'unchanged' : `${v < 0 ? 'down' : 'up'} ${Math.abs(v).toFixed(1)}%`;
export function shortCompanyDescription(text?: string) {
  const sentence = text?.trim().match(/^.*?(?:[.!?](?:\s|$)|$)/)?.[0]?.trim();
  if (!sentence) return 'Company description is not available yet.';
  if (sentence.length <= 90) return sentence;
  return `${sentence.slice(0, 89).replace(/\s+\S*$/, '').replace(/[.,;:]$/, '')}…`;
}
/** Summarize existing verified results only; missing inputs never become a positive claim. */
export function buildShortVersion(i: ShortVersionInput): { text: string; tone: SummaryTone }[] {
  const a = known(i.return3m), b = known(i.return1y);
  const price = a && b ? `The price is ${move(i.return3m!)} over the last 3 months and ${move(i.return1y!)} over the last year.`
    : a ? `The price is ${move(i.return3m!)} over the last 3 months; the yearly return is not available.`
    : b ? `The price is ${move(i.return1y!)} over the last year; the 3-month return is not available.`
    : 'The 3-month and yearly price returns are not available yet.';
  const business = i.businessNotes.length ? `${i.businessNotes.slice(0, 2).map(s => s.replace(/[.!?]$/, '')).join('; ')}.`
    : i.businessAnswer || 'Business data is not available yet, so its health cannot be checked.';
  const rules = !i.signedIn ? known(i.worstDropPct) ? `At its worst drop over the last year, $1,000 would have fallen by $${Math.round(Math.abs(i.worstDropPct!) * 10).toLocaleString('en-US')}.` : 'The worst drop on $1,000 is not available yet.'
    : i.blockers > 0 ? `Buying now is blocked by ${i.blockers} of your own rule${i.blockers === 1 ? '' : 's'}.`
    : i.rulesKnown ? 'Buying this amount fits within your checked limits.' : 'Your limits cannot all be checked yet; some account or market data is missing.';
  return [
    { text: price, tone: a ? i.return3m! < 0 ? 'bad' : i.return3m! > 0 ? 'good' : 'mixed' : 'mixed' },
    { text: business, tone: i.businessStatus === 'unknown' ? 'mixed' : i.businessStatus },
    { text: rules, tone: !i.signedIn || !i.rulesKnown || i.blockers ? 'mixed' : 'good' },
  ];
}