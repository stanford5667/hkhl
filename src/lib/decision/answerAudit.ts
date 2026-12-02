import type { QuestionContext, QuestionView } from './questionSets';
import type { AuditStep } from './provenance';
import { pct, usd } from './format';

type Draft = Omit<QuestionView, 'audit' | 'label'>;
type Scalars = Record<string, number | string | boolean | null | undefined>;
const METRICS: Record<string, (keyof QuestionContext['metrics'])[]> = {
  business: ['roe', 'net_margin'], price: ['pe'], growth: ['revenue_growth', 'eps_growth'],
  swings: ['max_drawdown_1y', 'bad_month'], trend: ['sma50', 'sma200'],
  catalyst: ['typical_day', 'biggest_day_1y'], loss: ['bad_two_weeks', 'worst_two_weeks'],
  reason: ['revenue_growth', 'net_margin'], sell: ['sma200'], changed: ['return_3m', 'sma200', 'revenue_growth'],
};

/** Record the builder's already-computed scalars and formatted outputs; never run the answer calculation again. */
export function complete(c: QuestionContext, q: Draft, version: string, scalars: Scalars = {}, inherited: AuditStep[] = []): QuestionView {
  const last = c.bars.slice(-1)[0];
  const steps: AuditStep[] = [...inherited];
  const add = (label: string, value: unknown, formula?: string, source = 'Polygon.io verified closes', kind: AuditStep['kind'] = 'calculated', asOf: string | null | undefined = last?.date) => {
    steps.push({ label, value: value == null ? '—' : String(value), formula, source, kind, asOf: asOf ?? undefined });
  };
  const settings = () => {
    add('Position amount', c.amount, undefined, c.amountDefault ? 'Default example amount (editable; not your saved account)' : 'Your settings', c.amountDefault ? 'calculated' : 'user', c.settingsUpdatedAt ?? undefined);
    add('Drop limit (%)', c.limit, undefined, c.limitDefault ? 'Default 20% drop limit (editable)' : 'Your settings', c.limitDefault ? 'calculated' : 'user', c.settingsUpdatedAt ?? undefined);
    if (c.accountSize) add('Whole account size', c.accountSize, undefined, 'Your settings', 'user', c.settingsUpdatedAt ?? undefined);
  };
  for (const id of METRICS[q.id] ?? []) {
    const m = c.metrics[id];
    steps.push(...(m.auditSteps ?? [{ label: id.replace(/_/g, ' '), value: m.value == null ? '—' : String(m.value), kind: 'calculated', source: m.source, asOf: 'asOf' in m ? m.asOf ?? undefined : undefined }]));
  }
  const factor = q.id === 'business' ? c.factors.quality : q.id === 'price' ? c.factors.valuation : q.id === 'growth' ? c.factors.growth : null;
  const peerRows: Record<string, string | number>[] = [];
  if (factor) {
    for (const m of factor.metrics) {
      const stat = c.peer?.stats?.[m.metric];
      const values = stat?.values ?? [];
      add(`${m.metric}: stock input (fraction)`, m.value, undefined, `${c.peer?.fundamentalInputs?.source ?? 'SEC EDGAR XBRL annual frames'} · ${c.peer?.fundamentalInputs?.period ?? 'period not supplied'}`, 'provider', c.peer?.fetchedAt);
      steps.push(...(m.auditSteps ?? []));
      values.forEach((value, index) => peerRows.push({ metric: m.metric, index, value, stock_value: m.value }));
    }
    add('Combined comparison score', factor.goodness, factor.metrics.length ? `(${factor.metrics.map(m => m.goodness).join(' + ')}) ÷ ${factor.metrics.length}` : undefined, 'Available sector comparison scores', 'calculated', c.peer?.fetchedAt);
    add('Grade', factor.grade, 'A ≥80; B ≥60; C ≥40; D ≥20; F <20. At least 10 peers per included metric.', 'Combined comparison score', 'calculated', c.peer?.fetchedAt);
  }
  if (q.id === 'price') {
    const prior = (c.peer?.peHistory ?? []).slice(1, 6).filter(h => Number.isFinite(h.pe) && h.pe > 0);
    for (const h of prior) {
      add('Annual earnings per share', h.eps, undefined, `SEC 10-K · FY ending ${h.endDate}`, 'provider', c.peer?.fetchedAt);
      add('Year-end price', h.price, undefined, 'Polygon.io first close on or after fiscal year end', 'provider', h.priceDate);
      add('Historical price / profit', h.pe, h.price != null ? `${h.price} ÷ ${h.eps}` : 'Price input not supplied by older response', `SEC 10-K annual earnings + Polygon.io · FY ending ${h.endDate}`, 'calculated', h.endDate);
    }
    add('Usual price / profit', c.ownPeAvg?.avg, prior.length ? `(${prior.map(h => h.pe).join(' + ')}) ÷ ${prior.length}; minimum 3 years` : undefined, 'Historical annual price / profit ratios');
  }
  if (q.id === 'swings' || q.id === 'loss') {
    settings();
    const change = q.id === 'swings' ? scalars.dd : scalars.bad;
    add('Position loss in dollars', scalars.ddLoss ?? scalars.badLoss, change == null ? undefined : `${c.amount} × (${change} ÷ 100)`, 'Position amount × verified stock price change');
    add('Limit loss in dollars', scalars.limitLoss, `−${c.amount} × (${c.limit} ÷ 100)`, 'Position amount × your drop limit');
    add('Drop / limit ratio', scalars.ratio, change == null ? undefined : `abs(${change}) ÷ ${c.limit}`, 'Verified price change ÷ drop limit');
    if (q.id === 'swings') add('Amount inside the limit', scalars.keep, change == null ? undefined : `min(${c.amount}, ${c.amount} × ${c.limit} ÷ abs(${change})); displayed dollars rounded to nearest whole dollar`, 'Position amount, drop limit, worst stock drop');
    if (c.accountSize) add('Loss as % of whole account', scalars.accountLoss, `position loss dollars ÷ ${c.accountSize} × 100`, 'Position loss ÷ your saved account size');
  }
  if (q.id === 'trend') {
    add('Latest close', scalars.p, undefined, 'Polygon.io', 'provider');
    add('Price vs 50-day average (%)', scalars.g50, `(${scalars.p} ÷ ${scalars.s50} − 1) × 100`);
    add('Price vs 200-day average (%)', scalars.g200, `(${scalars.p} ÷ ${scalars.s200} − 1) × 100`);
  }
  if (q.id === 'habit' || q.id === 'setup') {
    const study = q.id === 'habit' ? c.habit : c.setup, counts = study?.counts, e = study?.edge;
    add('Trading days checked', counts?.baseN, undefined, 'Polygon.io', 'provider');
    add('Matching events', counts?.n, q.id === 'habit' ? 'Daily close ÷ previous close − 1 ≤ −0.02' : 'Distance from 20-day average within ±1 percentage point of today');
    add('Events higher after 5 trading days', counts?.wins, 'Count(close after 5 trading days > event close)');
    add('Event chance (%)', e?.rate == null ? null : e.rate * 100, `${counts?.wins} ÷ ${counts?.n} × 100`);
    add('Normal weeks higher', counts?.baseWins, 'Count(close after 5 trading days > close), all eligible sessions');
    add('Normal chance (%)', e?.baseRate == null ? null : e.baseRate * 100, `${counts?.baseWins} ÷ ${counts?.baseN} × 100`);
    add('Difference (percentage points)', scalars.difference, `${e?.rate ?? '—'} × 100 − ${e?.baseRate ?? '—'} × 100`);
    add('Chance range (percentage points)', scalars.chanceRange, `±1.96 × sqrt(0.25 ÷ ${study?.n}) × 100; approximate, not a guarantee`);
    add('Minimum cases', e ? e.checks.enoughCases ? 'Met' : 'Not met' : null, `${study?.n ?? '—'} ≥ 30`);
    add('Past-year matching events / higher', counts ? `${counts.recentN} / ${counts.recentWins}` : null, 'Last 252 sessions; need ≥5 cases and recent chance above baseline');
    add('Raw chance probability', e?.p, 'One-sided normal approximation with continuity correction: z = (wins − 0.5 − n × baseRate) ÷ sqrt(n × baseRate × (1 − baseRate)); probability = 1 − normalCDF(z)');
    add('Chance after multiple-test correction', e?.adjustedP, 'Benjamini–Hochberg across the two studies: min(raw p × number of tests ÷ rank, next adjusted p, 1)');
    add('Reliable pattern checks', e ? Object.entries(e.checks).map(([k, v]) => `${k}: ${v ? 'met' : 'not met'}`).join('; ') : null, 'Need ≥30 events; ≥5 percentage-point lift; still true in past year; corrected chance <0.05');
    if (q.id === 'setup') add('Checks passed', scalars.passed, scalars.checkFormula as string | undefined, 'Price direction, reliable pattern, loss limit');
  }
  if (q.id === 'catalyst' || q.id === 'changed') {
    const earnings = c.earningsAudit;
    add('Next earnings date', c.nextEarnings, undefined, earnings?.source ?? 'Earnings calendar · provider not recorded', 'provider', earnings?.fetchedAt ?? null);
    add('Date confirmation', earnings?.confirmed == null ? 'Not supplied by provider' : earnings.confirmed ? 'Confirmed' : 'Estimated', undefined, earnings?.source ?? 'Earnings calendar · provider not recorded', 'provider', earnings?.fetchedAt ?? null);
    if (q.id === 'catalyst') add('Days until earnings', scalars.days, `round((earnings date at 00:00 UTC − ${c.computedAt ?? 'calculation time'}) ÷ 86,400,000)`, earnings?.source ?? 'Earnings calendar · provider not recorded', 'calculated', earnings?.fetchedAt ?? null);
    if (q.id === 'catalyst') {
      settings();
      add('Typical position move in dollars', scalars.typDollars, `${c.amount} × ${scalars.typ} ÷ 100`, 'Position amount × Polygon.io daily moves');
      add('Biggest position move in dollars', scalars.bigDollars, `${c.amount} × ${scalars.big} ÷ 100`, 'Position amount × Polygon.io daily moves');
    }
  }
  if (q.id === 'fit') steps.push(...(c.fit?.auditSteps ?? [{ label: 'Holdings', value: '—', kind: 'user', source: 'Not available yet — add sized holdings' }]));
  if (['reason', 'sell', 'changed', 'size'].includes(q.id)) {
    add('Saved decision date', c.thesis?.created_at ?? c.holding?.since, undefined, 'Your saved decision / holdings', 'user', c.thesis?.created_at);
    if (q.id === 'reason') add('Saved reason', c.thesis?.bull_case, undefined, 'Your saved decision', 'user', c.thesis?.created_at);
    if (q.id === 'sell') {
      settings();
      add('Saved sell condition', c.thesis?.sell_condition, undefined, 'Your saved decision', 'user', c.thesis?.created_at);
      add('Decision / purchase price', scalars.entry, undefined, c.thesis?.price_at_decision != null || c.holding?.costPerShare != null ? 'Your saved decision / holdings' : 'Polygon.io first close since holding date (not purchase price)', c.thesis?.price_at_decision != null || c.holding?.costPerShare != null ? 'user' : 'provider', c.thesis?.created_at);
      add('Latest close', scalars.p, undefined, 'Polygon.io', 'provider');
      add('Change since purchase (%)', scalars.chg, `(${scalars.p} ÷ ${scalars.entry} − 1) × 100`);
      add('Worst drop since (%)', scalars.worst, 'Track the running highest close; smallest (close ÷ running high − 1) × 100');
      add('Price checks hit', scalars.hit, scalars.checkFormula as string | undefined, 'Change since, worst drop since, 200-day average');
    }
    if (q.id === 'changed') {
      add('Since-date starting close', scalars.sinceStart, undefined, 'Polygon.io', 'provider');
      add('Since-date ending close', scalars.sinceEnd, undefined, 'Polygon.io', 'provider');
      add('Since-date change (%)', scalars.rSince, `(${scalars.sinceEnd} ÷ ${scalars.sinceStart} − 1) × 100`);
      add('Last 21-session change (%)', scalars.m1, `(${last?.close} ÷ ${c.bars.slice(-22)[0]?.close} − 1) × 100`);
      add('Changes flagged', scalars.changes, scalars.checkFormula as string | undefined, 'Since-date return, 200-day average, revenue growth');
    }
    if (q.id === 'size') {
      add('Shares held', c.holding?.shares, undefined, 'Your holdings', 'user');
      add('Latest close', last?.close, undefined, 'Polygon.io', 'provider');
      add('Other priced holdings value', c.fit?.totalValue ?? (c.heldWeight === 1 ? 0 : null), undefined, 'Your sized holdings × Polygon.io closes');
      add('Stock share of portfolio (%)', scalars.w, `(${c.holding?.shares} × ${last?.close}) ÷ (other holdings value + ${c.holding?.shares} × ${last?.close}) × 100`, 'Your sized holdings × Polygon.io closes');
      add('Default stock limit (%)', scalars.lim, undefined, 'Default evaluation policy (not your settings)');
    }
  }
  const source = [...new Set(steps.filter(s => s.kind === 'provider' && s.value !== '—').map(s => s.source))].join(' · ') || steps.find(s => s.kind === 'user' && s.value !== '—')?.source || 'Not available yet';
  // These are the exact displayed values, including their rounding, not another calculation.
  for (const tile of q.tiles) {
    add(tile.label, tile.value, 'Display of the corresponding input / calculation above; percentages rounded to the shown decimal places, dollars to the shown cents or whole dollar.', source);
    if (tile.secondary) add(`${tile.label} · dollars`, tile.secondary, 'Position amount × stock price change ÷ 100; rounded to the shown precision.', source);
  }
  for (const bar of q.bars) {
    if (bar.auditStep) steps.push(bar.auditStep);
    add(bar.label, bar.display, `Unrounded plotted value: ${bar.value}; rounded for display`, source);
  }
  add('Answer shown', q.short, q.answer, source);
  const method = q.id === 'habit' || q.id === 'setup'
    ? 'Check every eligible historical day, allowing overlapping events. Compare the 5-session chance with all eligible sessions. The chance range is ±1.96·√(0.25/n); overlapping events may make it optimistic. All four reliability checks must pass.'
    : factor ? 'Compare only available metrics with at least 10 sector peers. Count values below the stock plus half of ties. Average the comparison scores, then apply the grade thresholds. No missing metric is replaced with a value.'
    : q.id === 'fit' ? 'Value sized holdings at their latest closes, align shared trading dates, weight daily returns by holding value, then apply movement-based sizing and the labelled default concentration limits.'
    : 'Use the inputs above at full precision, apply the formulas in order, and round only the displayed result. Percentages of the stock price, position, and whole account are labelled separately. Historical moves are not forecasts.';
  return { ...q, label: answerLabel(q.id, c.level === 'pro'), audit: { result: q.short, rule: q.answer, method,
    verify: q.id === 'catalyst' || q.id === 'changed' ? `Check ${c.ticker}'s investor relations site for the earnings date. Compare the dated closes with a public historical quote site.` : factor ? 'Compare the annual revenue, net income and shareholders equity with the SEC annual filing for the named period. Download the peer inputs to repeat the rank calculation.' : 'Download the dated close prices, compare them with a public historical quote site, and use a calculator or spreadsheet to repeat the formulas. Check your saved amounts where labelled You.',
    methodVersion: version, computedAt: c.computedAt ?? new Date().toISOString(), steps,
    rows: [...steps.map(s => ({ label: s.label, value: s.value, formula: s.formula ?? '', kind: s.kind, source: s.source, asOf: s.asOf ?? '' })), ...peerRows, ...(q.id === 'fit' ? c.fit?.auditRows ?? [] : c.bars.map(b => ({ date: b.date, close: b.close, ...(b.volume != null ? { volume: b.volume } : {}), ...(b.open != null ? { open: b.open } : {}), ...(b.high != null ? { high: b.high } : {}), ...(b.low != null ? { low: b.low } : {}) })))],
  } };
}
/** Short labels shared by the answer navigation and its provenance-bearing answers. */
export function answerLabel(id: string, pro: boolean): string {
  const labels: Record<string, [string, string]> = {
    trend: ['Price direction', 'Trend'], habit: ['Reliable pattern?', 'Edge'], catalyst: ['Big news soon?', 'Catalyst'], loss: ['Loss if wrong', 'Risk'], setup: ['Checks passed', 'Setup'],
    business: ['Strong business?', 'Quality'], price: ['Fair price?', 'Valuation'], growth: ['Growing?', 'Growth'], swings: ['Swings OK?', 'Drawdown'], fit: ['Fits my portfolio?', 'Fit'],
    reason: ['Reason still true?', 'Reason still true?'], sell: ['Sell rule hit?', 'Sell rule hit?'], size: ['Too big?', 'Too big?'], changed: ['What changed?', 'What changed?'],
  };
  return labels[id]?.[pro ? 1 : 0] ?? id;
}
