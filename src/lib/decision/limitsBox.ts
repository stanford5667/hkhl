import { DEFAULT_LIMITS } from '@/lib/evaluation/types';
import { amountWithinLimit, swingsVerdict } from './swingsVerdict';
import { pct, usd } from './format';

export type RuleStatus = 'pass' | 'capped' | 'fails' | 'info' | 'unknown';
export interface BoxTile { label: string; value: string; secondary?: string; audit: string }
export interface BoxRule { status: RuleStatus; text: string; audit: string }
export const RULE_MARK: Record<RuleStatus, string> = { pass: '✓ Pass', capped: '! Capped', fails: '✕ Fails', info: 'ⓘ Info', unknown: '— Unknown' };

const NA = '— · Not available yet';

/** "Your limits" box for Own/Learn: same inputs as the swings and fit answers, so numbers match their audits. */
export function limitsBox(i: {
  amount: number; limit: number; drawdownPct: number | null; sectorName: string;
  fit: { totalValue: number; sectorWeightBefore: number; sectorWeightAfter: number } | null;
}): { tiles: BoxTile[]; rules: BoxRule[] } {
  const total = i.fit ? i.fit.totalValue + i.amount : null;
  const weight = total ? i.amount / total : null;
  const dd = i.drawdownPct;
  const single = DEFAULT_LIMITS.single * 100, sectorLim = DEFAULT_LIMITS.sector * 100;
  const tiles: BoxTile[] = [
    { label: 'Amount to invest', value: usd(i.amount), secondary: weight == null ? 'Add holdings to see % of portfolio' : `${pct(weight * 100, 1, false)} of your portfolio`, audit: 'fit' },
    { label: 'Worst drop last year on that amount', value: dd == null ? NA : pct(dd, 0), secondary: dd == null ? undefined : usd((i.amount * dd) / 100), audit: 'swings' },
    { label: `${i.sectorName} after adding`, value: i.fit ? `${pct(i.fit.sectorWeightAfter * 100, 0, false)} of portfolio` : NA, audit: 'fit' },
  ];
  const rules: BoxRule[] = [];
  rules.push(weight == null
    ? { status: 'unknown', text: `One-stock limit (${single}%): add holdings with share counts to check.`, audit: 'fit' }
    : weight * 100 <= single
      ? { status: 'pass', text: `${usd(i.amount)} would be ${pct(weight * 100, 1, false)} of your portfolio, inside your ${single}% one-stock limit.`, audit: 'fit' }
      : { status: 'fails', text: `${usd(i.amount)} would be ${pct(weight * 100, 1, false)} of your portfolio, above your ${single}% one-stock limit.`, audit: 'fit' });
  if (!i.fit) rules.push({ status: 'unknown', text: `Sector limit (${sectorLim}%): add holdings with share counts to check.`, audit: 'fit' });
  else {
    const before = i.fit.sectorWeightBefore * 100, after = i.fit.sectorWeightAfter * 100;
    rules.push(before > sectorLim
      ? { status: 'fails', text: `${i.sectorName} is already ${pct(before, 0, false)} of your portfolio, above your ${sectorLim}% limit.`, audit: 'fit' }
      : after > sectorLim
        ? { status: 'fails', text: `${i.sectorName} would be ${pct(after, 0, false)} of your portfolio after adding, above your ${sectorLim}% limit.`, audit: 'fit' }
        : { status: 'pass', text: `${i.sectorName} would be ${pct(after, 0, false)} of your portfolio, inside your ${sectorLim}% limit.`, audit: 'fit' });
  }
  if (dd == null) rules.push({ status: 'unknown', text: `Drop limit (${i.limit}%): not enough price history.`, audit: 'swings' });
  else {
    const s = swingsVerdict(dd / 100, i.limit);
    rules.push(s.ratio <= 1
      ? { status: 'pass', text: `Its worst drop last year was ${pct(Math.abs(dd), 0, false)}, within the ${i.limit}% you said you could hold through.`, audit: 'swings' }
      : { status: s.ratio <= 2.5 ? 'capped' : 'fails', text: `Its worst drop last year was ${s.ratio.toFixed(1)}× the ${i.limit}% you said you could hold through.`, audit: 'swings' });
    rules.push({ status: 'info', text: `Suggested amount to stay inside your drop limit: ${usd(amountWithinLimit(i.amount, i.limit, dd / 100))}`, audit: 'swings' });
  }
  return { tiles, rules };
}

/** "Your position" box for Keep holding. */
export function positionBox(i: {
  shares: number; costPerShare: number | null; price: number | null; heldWeight: number | null; limit: number; sellCondition: string | null;
}): { tiles: BoxTile[]; rules: BoxRule[] } {
  const value = i.price != null ? i.shares * i.price : null;
  const gain = i.costPerShare && i.price != null ? (i.price / i.costPerShare - 1) * 100 : null;
  const single = DEFAULT_LIMITS.single * 100;
  const w = i.heldWeight != null ? i.heldWeight * 100 : null;
  const tiles: BoxTile[] = [
    { label: 'Shares · cost', value: `${i.shares.toLocaleString('en-US')} shares`, secondary: i.costPerShare ? `${usd(i.costPerShare, 2)} each` : 'Cost not recorded', audit: 'size' },
    { label: 'Value now', value: value == null ? NA : usd(value), secondary: gain == null ? undefined : `${pct(gain)} since buying`, audit: 'sell' },
    { label: 'Share of portfolio', value: w == null ? NA : pct(w, 1, false), audit: 'size' },
  ];
  const rules: BoxRule[] = [
    i.sellCondition ? { status: 'info', text: `Your sell condition: "${i.sellCondition}"`, audit: 'sell' } : { status: 'unknown', text: 'No sell condition saved yet.', audit: 'sell' },
    gain == null ? { status: 'unknown', text: `Drop limit (${i.limit}%): cost not recorded.`, audit: 'sell' }
      : gain >= -i.limit ? { status: 'pass', text: `${pct(gain)} since buying, inside your ${i.limit}% drop limit.`, audit: 'sell' }
      : { status: 'fails', text: `${pct(gain)} since buying, beyond your ${i.limit}% drop limit.`, audit: 'sell' },
    w == null ? { status: 'unknown', text: `One-stock limit (${single}%): add share counts to check.`, audit: 'size' }
      : w <= single ? { status: 'pass', text: `${pct(w, 1, false)} of your portfolio, inside your ${single}% one-stock limit.`, audit: 'size' }
      : { status: 'fails', text: `${pct(w, 1, false)} of your portfolio, above your ${single}% one-stock limit.`, audit: 'size' },
  ];
  return { tiles, rules };
}
