import type { QuestionContext, QuestionView } from './questionSets';
import { pastDropsStudy } from './priceStats';
import { pct, usd } from './format';
import type { AuditStep } from './provenance';
import { tradePercent, tradePercentNumber, type TradePlanResult, type TradeRules } from './tradePlan';
const NA = '— · Not available yet';
export interface RuleResult { label: string; status: 'Pass' | 'Capped' | 'Fails' | 'Unknown'; text: string }
export function tradeRuleResults(p: TradePlanResult, r: TradeRules, account: number | null, t: QuestionView, earnings: string | null) {
  const steps: AuditStep[] = [];
  const rows: RuleResult[] = [];
  const add = (label: string, status: RuleResult['status'], text: string, formula: string, value: unknown) => {
    rows.push({ label, status, text }); steps.push({ label, value: value == null ? '—' : String(value), formula, kind: 'calculated', source: 'Trade plan + Your settings + answer inputs', asOf: p.audit.computedAt });
  };
  add('Loss limit', p.lossPct == null ? 'Unknown' : p.lossPct <= r.riskPct + 1e-9 ? 'Pass' : 'Fails', p.lossPct == null ? NA : `A loss would be ${tradePercentNumber(p.lossPct)}% of your account, ${p.lossPct <= r.riskPct ? 'under or equal to' : 'over'} your ${r.riskPct}% limit.`, `${p.lossPct ?? '—'} ≤ ${r.riskPct}`, p.lossPct);
  const riskWeight = p.riskShares != null && p.prices && account ? p.riskShares * p.prices.entry / account * 100 : null;
  add('Position size', p.shares == null ? 'Unknown' : p.limiting === 'position' || p.limiting === 'rules' ? 'Capped' : 'Pass', p.shares == null ? NA : p.limiting === 'rules' ? `${p.shares} shares: ${p.rulesNote ?? 'set by your rules'}.` : p.limiting === 'position' ? `Limited to ${p.shares} shares: ${p.riskShares} would put ${riskWeight?.toFixed(1)}% of your money in one stock, over your ${r.maxPositionPct}% limit.` : `${p.shares} shares stay within your ${r.maxPositionPct}% position limit.`, `${p.riskShares ?? '—'} × ${p.prices?.entry ?? '—'} ÷ ${account ?? '—'} × 100`, riskWeight);
  if (r.withTrend) add('Price direction rule', t.status === 'unknown' ? 'Unknown' : t.status === 'good' ? 'Pass' : 'Fails', t.status === 'unknown' ? NA : t.status === 'good' ? 'The price is rising, matching your rule to buy only when it is rising.' : `The price is ${t.status === 'bad' ? 'falling' : 'mixed'}, and your rule is to buy only when it is rising.`, 'Latest close above 50-day and available 200-day averages; uses price-direction answer', t.status);
  if (r.noEarnings) add('Earnings rule', !earnings ? 'Unknown' : earnings <= p.exitDate ? 'Fails' : 'Pass', !earnings ? NA : earnings <= p.exitDate ? `Earnings on ${earnings} come before you would sell (${p.exitDate}).` : `No earnings report before you would sell (next: ${earnings}; sell: ${p.exitDate}).`, `${earnings ?? '—'} > ${p.exitDate}; dates inclusive of sell day`, earnings);
  return { rows, steps };
}
export function tradeLossQuestion(c: QuestionContext, trend: QuestionView): QuestionView | null {
  const p = c.tradePlan, r = c.tradeRules;
  if (!p || !r) return null;
  const x = p.prices, bad = c.metrics.bad_two_weeks.value;
  const shown = p.lossPct == null ? p.stopPct : -p.lossPct;
  const result = shown == null ? '—' : `${tradePercent(shown)} of ${p.lossPct == null ? 'stock price' : 'account'}`;
  const answer = !x || p.stopPct == null ? NA : p.lossPct == null ? `If ${c.ticker} falls ${Math.abs(p.stopPct).toFixed(1)}% to ${usd(x.stop, 2)} and you sell, that is ${pct(p.stopPct)} of the stock price. Add your account size to work out shares and account loss.` : `If ${c.ticker} falls ${Math.abs(p.stopPct).toFixed(1)}% to ${usd(x.stop, 2)} and you sell, you lose ${tradePercentNumber(p.lossPct)}% of your account (${usd(p.loss)}).`;
  const rules = tradeRuleResults(p, r, c.accountSize ?? null, trend, c.nextEarnings);
  const steps = [...p.audit.steps, ...(c.metrics.bad_two_weeks.auditSteps ?? []), ...trend.audit.steps, ...rules.steps, { label: 'Next earnings date', value: c.nextEarnings ?? '—', kind: 'provider' as const, source: c.earningsAudit?.source ?? 'Earnings calendar · provider not recorded', asOf: c.earningsAudit?.fetchedAt ?? undefined }, { label: 'Loss shown', value: result, formula: 'Loss divided by account × 100; one decimal, or sell-if / buy − 1 without account', kind: 'calculated' as const, source: 'Trade plan audit above', asOf: p.audit.computedAt }];
  return { id: 'loss', label: c.level === 'pro' ? 'Risk' : 'Loss if wrong', title: 'How much could I lose if I\'m wrong?', short: result, chip: shown == null ? '—' : tradePercent(shown), answer,
    status: p.lossPct == null ? 'unknown' : p.lossPct <= r.riskPct + 1e-9 ? 'good' : 'bad', quality: x ? 'solid' : 'none', horizon: 'short', tiles: [{ label: 'Loss if it hits your sell-if', value: result, secondary: p.loss == null ? undefined : usd(p.loss) }, { label: 'A typical bad 2 weeks', value: bad == null ? NA : `${pct(bad)} of stock price` }], bars: [], evidence: 'Polygon.io daily high, low and close · Your settings', forDecision: 'This assumes you sell at your sell-if price. Gaps, fees and slippage can make the loss larger.', lesson: 'riskBasics', more: { label: 'More in Backtest', tab: 'backtest' }, audit: { ...p.audit, result, rule: answer, steps, rows: [...(p.audit.rows ?? []), ...steps.map(s => ({ label: s.label, value: s.value, kind: s.kind, source: s.source, asOf: s.asOf ?? '', formula: s.formula ?? '' }))] } };
}
export function pastDropsQuestion(c: QuestionContext): QuestionView {
  const s = pastDropsStudy(c.bars, c.tradePlan?.stopPct ?? null), pro = c.level === 'pro';
  const condition = s.todayGap == null ? NA : `Days within 1 percentage point of today's ${(s.todayGap * 100).toFixed(1)}% distance from the 20-day average`;
  const result = s.median == null ? '—' : pct(s.median);
  const steps: AuditStep[] = [...(c.tradePlan?.audit.steps ?? []),
    { label: 'Matching condition', value: condition, formula: '20-day average = sum(last 20 closes) ÷ 20; gap = close ÷ average − 1; abs(historical gap − current gap) ≤ 0.01', kind: 'calculated', source: 'Polygon.io daily closes', asOf: s.last },
    { label: 'Times it happened', value: String(s.n), formula: 'Count eligible matching days with 20 subsequent trading sessions. Events may overlap.', kind: 'calculated', source: 'Polygon.io daily closes', asOf: s.last },
    { label: 'Typical result 20 days later', value: result, formula: `For each event: (20th later close ÷ event close − 1) × 100; sort returns; middle value, or mean of two middle values. Full precision ${s.median ?? '—'}; display one decimal.`, kind: 'calculated', source: 'Polygon.io daily closes', asOf: s.last },
    { label: 'Fell to sell-if first', value: s.stopFirst == null ? '—' : `${s.stopFirst} of ${s.n}`, formula: `For each event: sell-if = event close × (1 + ${c.tradePlan?.stopPct ?? '—'} ÷ 100); count any subsequent low ≤ sell-if in next 20 sessions, before horizon close. Not ordering against take-profit; daily data cannot establish intraday order.`, kind: 'calculated', source: 'Polygon.io daily lows + Your trade plan', asOf: s.last },
    { label: 'Enough history to trust?', value: s.n >= 30 ? '30-case minimum met (not proof)' : `No, only ${s.n}`, formula: `${s.n} ≥ 30; other edge checks still required`, kind: 'calculated', source: 'Minimum-30-cases rule', asOf: s.last }];
  return { id: 'past-drops', label: 'Past drops', title: 'What happened the last times it fell this far', short: result, chip: result, answer: condition, status: 'unknown', quality: s.n >= 30 ? 'solid' : 'thin', tiles: [{ label: pro ? 'Occurrences' : 'Times it happened', value: String(s.n) }, { label: pro ? 'Median 20-day return' : 'Typical result 20 days later', value: result }], bars: [], forDecision: 'We need at least 30 past cases before calling a pattern reliable, so treat this as background only.', evidence: `Calculated by Asset Labs from Polygon.io daily prices, ${s.first?.slice(0, 4) ?? '—'}–${s.last?.slice(0, 4) ?? '—'}`, audit: { result, rule: condition, method: 'Use the same distance-from-average condition as the similar-price study. Check the next 20 sessions. Median uses the middle sorted return (or average of the two middle returns). Stop touches use daily lows, not a simulated fill. Overlapping cases are not independent.', verify: 'Download event rows and paths, redo each return and sell-if threshold and count daily lows below that threshold.', methodVersion: 'v1.0', computedAt: c.computedAt ?? new Date().toISOString(), steps, rows: [...s.rows, ...c.bars.map(b => ({ date: b.date, close: b.close, low: b.low ?? '' }))] } };
}
