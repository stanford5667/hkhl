import { complete } from './answerAudit';
import { tradeLossQuestion } from './tradeAnswers';
import type { TradePlanResult, TradeRules } from './tradePlan';
import type { Audit } from './provenance';
import type { AcademyLessonKey } from '@/data/academyLinks';
import type { ExperienceLevel } from '@/hooks/useExperienceLevel';
import type { FactorScore, MetricScore } from '@/lib/evaluation/scoreFactors';
import type { FitResult } from '@/lib/evaluation/portfolioFit';
import { DEFAULT_LIMITS, type PeerMetric, type PeerStatsResponse } from '@/lib/evaluation/types';
import type { ResolvedMetrics } from '@/lib/metrics/resolveMetrics';
import { EDGE_LABEL, type EdgeResult } from './edgeCheck';
import { amountWithinLimit, swingsVerdict } from './swingsVerdict';
import type { Goal } from './goals';
import type { DrawdownPath, PriceBar, StudyCounts } from './priceStats';
import { pct, shortDate, times, usd } from './format';

export type Status = 'good' | 'mixed' | 'bad' | 'unknown';
export type DataQuality = 'solid' | 'thin' | 'none' | 'example';
export const QUALITY_LABEL: Record<DataQuality, string> = { solid: 'Solid data', thin: 'Thin data', none: 'Not enough data', example: 'Example' };
export type ExplainerId = 'drawdown' | 'volatility' | 'beta' | 'pe';

export interface Tile { label: string; value: string; secondary?: string }
export interface ChartBar { label: string; value: number; display: string; secondary?: string; auditStep?: import('./provenance').AuditStep; tone?: 'limit' | 'stock' | 'neutral' }
export interface QuestionView {
  audit: Audit;
  label: string;
  id: string;
  title: string;
  short: string;
  /** Fixed-width status chip text (≤ 10 chars), shown once seen. */
  chip: string;
  answer: string;
  status: Status;
  quality: DataQuality;
  tiles: [Tile, Tile];
  bars: ChartBar[];
  barsCaption?: string;
  forDecision: string;
  evidence: string;
  lesson?: AcademyLessonKey;
  explainer?: ExplainerId;
  link?: { label: string; tab: string };
  /** Section tab with more data on this question. */
  more?: { label: string; tab: string };
  learn?: { options: [string, string, string]; correct: 0 | 1 | 2 };
  /** Which way this answer leans, for the "evidence disagrees" note. */
  horizon?: 'long' | 'short';
}

export interface QuestionContext {
  tradePlan?: TradePlanResult;
  tradeRules?: TradeRules;
  computedAt?: string;
  settingsUpdatedAt?: string | null;
  amountDefault?: boolean;
  limitDefault?: boolean;
  accountSize?: number | null;
  earningsAudit?: { source: string | null; fetchedAt: string | null; confirmed: boolean | null };
  ticker: string;
  level: ExperienceLevel;
  amount: number;
  limit: number;
  metrics: ResolvedMetrics;
  peer: PeerStatsResponse | null;
  factors: Record<'quality' | 'valuation' | 'growth', FactorScore>;
  ownPeAvg: { avg: number; years: number } | null;
  bars: PriceBar[];
  drawdown: DrawdownPath | null;
  price: number | null;
  fitState: 'guest' | 'empty' | 'loading' | 'ready';
  fit: FitResult | null;
  holding: { shares: number; costPerShare: number | null; since: string | null } | null;
  heldWeight: number | null;
  thesis: { bull_case: string | null; sell_condition: string | null; created_at: string; price_at_decision: number | null } | null;
  nextEarnings: string | null;
  habit: { edge: EdgeResult; counts?: StudyCounts; n: number } | null;
  setup: { edge: EdgeResult; counts?: StudyCounts; n: number; todayGap: number | null } | null;
}

const NA = '—';
const plain = (c: QuestionContext) => c.level !== 'pro';
export const L = (c: Pick<QuestionContext, 'level'>, p: string, pro: string) => (c.level !== 'pro' ? p : pro);
const v = (c: QuestionContext, id: keyof ResolvedMetrics) => c.metrics[id]?.value ?? null;
const fmtPct = (x: number | null, signed = true) => (x == null ? NA : pct(x, 1, signed));
const on = (c: QuestionContext) => `on ${usd(c.amount)}`;
const median = (s: number[]) => { const a = [...s].sort((x, y) => x - y); return a.length ? a[Math.floor(a.length / 2)] : null; };
const peerMedian = (c: QuestionContext, m: PeerMetric) => { const vals = c.peer?.stats?.[m]?.values; return vals?.length ? median(vals) : null; };
const gradeStatus = (f: FactorScore): Status => (!f.grade ? 'unknown' : f.grade <= 'B' ? 'good' : f.grade === 'C' ? 'mixed' : 'bad');
const gradeQuality = (f: FactorScore): DataQuality => (!f.grade ? 'none' : Math.min(...f.metrics.map(m => m.peerCount)) < 20 ? 'thin' : 'solid');
const GRADE_RULE = 'A = favorable for a long-term investor';
const peerEvidence = (c: QuestionContext, f: FactorScore) => {
  const n = f.metrics[0]?.peerCount;
  return `SEC annual filings${c.peer?.fundamentalsYear ? ` FY${c.peer.fundamentalsYear}` : ''}${n ? ` · ${n} ${c.peer?.sector ?? 'sector'} peers` : ''}`;
};
const pickGradeOption = (f: FactorScore): 0 | 1 | 2 => (!f.grade ? 1 : f.grade <= 'B' ? 0 : f.grade === 'C' ? 1 : 2);
const metricOf = (f: FactorScore, m: PeerMetric): MetricScore | undefined => f.metrics.find(x => x.metric === m);

function factorAnswer(f: FactorScore, good: string, mid: string, bad: string, c?: Pick<QuestionContext, 'level'>) {
  if (!f.grade) return { short: NA, answer: 'Not available yet' };
  const short = f.grade <= 'B' ? good : f.grade === 'C' ? mid : bad;
  // Standard/Learn describe the comparison; only Pro shows the letter grade.
  if (c && c.level !== 'pro') return { short, answer: `${short.replace(/\bpeers\b/, 'similar companies')}.` };
  return { short, answer: `${short} (grade ${f.grade} of A–F; ${GRADE_RULE}).` };
}

function stockVsMedian(c: QuestionContext, m: PeerMetric, own: number | null, unit: 'pct' | 'x'): ChartBar[] {
  const med = peerMedian(c, m);
  if (own == null || med == null) return [];
  const medV = unit === 'pct' ? med * 100 : med;
  const d = (x: number) => (unit === 'pct' ? pct(x) : times(x));
  return [{ label: c.ticker, value: own, display: d(own), tone: 'stock' }, { label: 'Sector median', value: medV, display: d(medV), tone: 'neutral', auditStep: {
    label: `${m}: sector median`, value: String(medV), formula: `sorted value at index floor(${c.peer?.stats?.[m]?.values.length} ÷ 2), zero-based${unit === 'pct' ? ', × 100 for %' : ''}`,
    kind: 'calculated', source: 'SEC EDGAR sector peer inputs', asOf: c.peer?.stats?.[m]?.asOf,
  } }];
}

// ---------- Own for years ----------
const STRONGBUSINESS_METHOD_VERSION = 'v1.0';
function strongBusiness(c: QuestionContext): QuestionView {
  const f = c.factors.quality;
  const a = factorAnswer(f, 'Stronger than most peers', 'About average', 'Weaker than most peers', c);
  return complete(c, {
    id: 'business', title: 'Is it a strong business?', ...a, chip: !f.grade ? '—' : f.grade <= 'B' ? 'Strong' : f.grade === 'C' ? 'Average' : 'Weak', status: gradeStatus(f), quality: gradeQuality(f), horizon: 'long',
    tiles: [{ label: L(c, 'Profit on owners\' money', 'ROE'), value: fmtPct(v(c, 'roe')) }, { label: L(c, 'Profit per $1 of sales', 'Net margin'), value: fmtPct(v(c, 'net_margin')) }],
    bars: stockVsMedian(c, 'roe', v(c, 'roe'), 'pct'), barsCaption: L(c, 'Profit on owners\' money', 'ROE'),
    forDecision: 'Long-term owners want a business that earns well on its capital.',
    evidence: peerEvidence(c, f), lesson: 'moat',
    learn: { options: ['Stronger than most peers', 'About average', 'Weaker than most peers'], correct: pickGradeOption(f) },
  }, STRONGBUSINESS_METHOD_VERSION, {});
}

const FAIRPRICE_METHOD_VERSION = 'v1.0';
function fairPrice(c: QuestionContext): QuestionView {
  const f = c.factors.valuation;
  const pe = v(c, 'pe');
  const a = pe == null ? { short: NA, answer: 'Profits are near zero or negative, so P/E can\'t judge the price.' } : factorAnswer(f, 'Cheaper than most peers', 'Priced like peers', 'Pricier than most peers', c);
  const bars = stockVsMedian(c, 'pe', pe, 'x');
  if (bars.length && c.ownPeAvg) bars.push({ label: `Own ${c.ownPeAvg.years}-yr avg`, value: c.ownPeAvg.avg, display: times(c.ownPeAvg.avg), tone: 'neutral' });
  return complete(c, {
    id: 'price', title: 'Is the price fair?', ...a, chip: pe == null || !f.grade ? '—' : f.grade <= 'B' ? 'Cheap' : f.grade === 'C' ? 'Fair' : 'Pricey', status: pe == null ? 'unknown' : gradeStatus(f), quality: pe == null ? 'none' : gradeQuality(f), horizon: 'long',
    tiles: [{ label: L(c, 'Price vs. profit', 'P/E'), value: pe == null ? NA : times(pe) }, { label: L(c, 'Its usual level', `Own ${c.ownPeAvg?.years ?? 5}-yr avg P/E`), value: c.ownPeAvg ? times(c.ownPeAvg.avg) : NA }],
    bars, barsCaption: L(c, 'Price vs. profit', 'P/E'),
    forDecision: 'Paying more than peers only works if growth keeps delivering.',
    evidence: peerEvidence(c, f), lesson: 'comparativeAnalysis', explainer: 'pe',
    learn: { options: ['Cheaper than most peers', 'Priced like peers', 'Pricier than most peers'], correct: pe == null ? 1 : pickGradeOption(f) },
  }, FAIRPRICE_METHOD_VERSION, {});
}

const GROWING_METHOD_VERSION = 'v1.0';
function growing(c: QuestionContext): QuestionView {
  const f = c.factors.growth;
  const a = factorAnswer(f, 'Growing faster than peers', 'Growing like peers', 'Growing slower than peers', c);
  return complete(c, {
    id: 'growth', title: 'Is it growing?', ...a,
    chip: (v(c, 'revenue_growth') ?? 0) < 0 ? 'Shrinking' : !f.grade ? '—' : f.grade <= 'B' ? 'Growing' : 'Slow', status: gradeStatus(f), quality: gradeQuality(f), horizon: 'long',
    tiles: [{ label: L(c, 'Sales growth', 'Revenue growth'), value: fmtPct(v(c, 'revenue_growth')) }, { label: L(c, 'Profit growth', 'EPS growth'), value: fmtPct(v(c, 'eps_growth')) }],
    bars: stockVsMedian(c, 'revenue_growth', v(c, 'revenue_growth'), 'pct'), barsCaption: L(c, 'Sales growth', 'Revenue growth'),
    forDecision: 'Growth is what lets a company grow into its price over the years.',
    evidence: peerEvidence(c, f), lesson: 'findingGrowth',
    learn: { options: ['Growing faster than peers', 'Growing like peers', 'Growing slower than peers'], correct: pickGradeOption(f) },
  }, GROWING_METHOD_VERSION, {});
}

const SWINGSQUESTION_METHOD_VERSION = 'v1.0';
export function swingsQuestion(c: QuestionContext): QuestionView {
  const dd = v(c, 'max_drawdown_1y');
  const month = v(c, 'bad_month');
  const base = { id: 'swings', title: 'Can I live with the swings?', lesson: 'riskBasics' as const, explainer: 'drawdown' as const, horizon: 'long' as const,
    forDecision: 'There is not enough price history to compare its drops with your limit.',
    evidence: `Polygon daily closes · past 12 months`, learn: { options: ['Within my limit', 'Up to 2.5× my limit', 'More than 2.5× my limit'] as [string, string, string], correct: 1 as 0 | 1 | 2 } };
  const limitLoss = -(c.amount * c.limit) / 100;
  if (dd == null) {
    return complete(c, { ...base, short: NA, chip: '—', answer: 'Not enough price history to measure its worst drop.', status: 'unknown', quality: 'none',
      tiles: [{ label: `Worst drop last year, ${on(c)}`, value: NA }, { label: `Your limit (${c.limit}%), ${on(c)}`, value: `${pct(-c.limit)} of position`, secondary: usd(limitLoss) }], bars: [] }, SWINGSQUESTION_METHOD_VERSION, { dd, limitLoss });
  }
  const s = swingsVerdict(dd / 100, c.limit);
  const ddLoss = (c.amount * dd) / 100;
  const accountLoss = c.accountSize ? ddLoss / c.accountSize * 100 : null;
  const answer = s.ratio <= 1
    ? `Its worst drop last year was ${pct(Math.abs(dd), 0, false)}, within the ${c.limit}% you said you could hold through.`
    : `Its worst drop last year was ${s.ratio.toFixed(1)}× the ${c.limit}% you said you could hold through.`;
  const keep = amountWithinLimit(c.amount, c.limit, dd / 100);
  const forDecision = s.ratio <= 1
    ? `At ${usd(c.amount)}, the worst drop stays inside your limit.`
    : `The amount that keeps the worst drop inside your limit is ${usd(keep)} (${Math.round((keep / c.amount) * 100)}% of ${usd(c.amount)}).`;
  const bars: ChartBar[] = [{ label: 'Your limit', value: limitLoss, display: `${pct(-c.limit)} · ${usd(limitLoss)}`, tone: 'limit' }];
  if (month != null) bars.push({ label: 'A typical bad month', value: (c.amount * month) / 100, display: `${pct(month)} · ${usd((c.amount * month) / 100)}`, tone: 'neutral' });
  bars.push({ label: 'Worst drop', value: ddLoss, display: `${pct(dd)} · ${usd(ddLoss)}`, tone: 'stock' });
  return complete(c, {
    ...base, forDecision, short: s.ratio <= 1 ? 'Within your limit' : `${s.ratio.toFixed(1)}× your limit`, chip: s.ratio <= 1 ? 'Within' : `${s.ratio.toFixed(1)}× limit`, answer, status: s.verdict === 'yes' ? 'good' : s.verdict === 'smaller' ? 'mixed' : 'bad', quality: 'solid',
    tiles: [{ label: `Worst drop last year, ${on(c)}`, value: `${pct(dd)} of position`, secondary: usd(ddLoss) }, { label: `Your limit (${c.limit}%), ${on(c)}`, value: `${pct(-c.limit)} of position`, secondary: usd(limitLoss) }],
    bars, barsCaption: `On ${usd(c.amount)} invested`,
    learn: { ...base.learn, correct: s.verdict === 'yes' ? 0 : s.verdict === 'smaller' ? 1 : 2 },
  }, SWINGSQUESTION_METHOD_VERSION, { dd, ddLoss, limitLoss, ratio: s.ratio, keep, accountLoss });
}

const FITS_METHOD_VERSION = 'v1.0';
function fits(c: QuestionContext): QuestionView {
  const base = { id: 'fit', title: 'Does it fit what I own?', lesson: 'riskConstraints' as const, horizon: 'long' as const,
    forDecision: `Fit compares it with your holdings against the default ${DEFAULT_LIMITS.single * 100}% per stock and ${DEFAULT_LIMITS.sector * 100}% per sector limits.`,
    learn: { options: ['Fits within my limits', 'Fits at a small size', 'Adds too much of one sector'] as [string, string, string], correct: 1 as 0 | 1 | 2 } };
  if (c.fitState !== 'ready' || !c.fit) {
    const answer = c.fitState === 'guest' ? 'Sign in and add holdings to see how it fits.' : c.fitState === 'loading' ? 'Checking your holdings…' : 'Add holdings with share counts to see how it fits.';
    return complete(c, { ...base, short: NA, chip: '—', answer, status: 'unknown', quality: 'none', evidence: 'Your holdings',
      tiles: [{ label: 'Suggested size', value: NA }, { label: 'Sector after adding', value: NA }], bars: [] }, FITS_METHOD_VERSION, {});
  }
  const f = c.fit;
  const over = f.warnings.length > 0;
  const sector = c.peer?.sector ?? 'Sector';
  const corr = f.correlationToPortfolio;
  const close = corr != null && corr >= 0.5;
  const who = f.sectorWeightBefore > 0 ? `your ${sector} holdings` : 'your holdings';
  const answer = corr == null ? (over ? f.warnings[0] : f.sizingNote)
    : close ? `Moves closely with ${who} (${corr.toFixed(2)} correlation).`
    : corr >= 0.3 ? `Moves somewhat with ${who} (${corr.toFixed(2)} correlation).`
    : `Moves differently from ${who} (${corr.toFixed(2)} correlation).`;
  const meaning = close ? 'It adds more of what you already own rather than something different.'
    : corr != null && corr < 0.3 ? 'It adds something that moves differently from what you own.' : base.forDecision;
  return complete(c, {
    ...base, forDecision: over ? `${meaning} ${f.warnings[0]}` : meaning,
    short: over ? 'Over a default limit' : close ? 'Overlaps what you own' : 'Within default limits', chip: over ? 'Over limit' : close ? 'Overlap' : 'Fits', answer,
    status: over || close ? 'bad' : 'good', quality: f.missingPrices.length ? 'thin' : 'solid',
    tiles: [{ label: 'Suggested size', value: pct(f.suggestedWeight * 100, 1, false) }, { label: `${sector} after adding`, value: pct(f.sectorWeightAfter * 100, 0, false) }],
    bars: [
      { label: `${sector} now`, value: f.sectorWeightBefore * 100, display: pct(f.sectorWeightBefore * 100, 0, false), tone: 'neutral' },
      { label: 'After adding', value: f.sectorWeightAfter * 100, display: pct(f.sectorWeightAfter * 100, 0, false), tone: 'stock' },
      { label: 'Sector limit (default)', value: DEFAULT_LIMITS.sector * 100, display: pct(DEFAULT_LIMITS.sector * 100, 0, false), tone: 'limit' },
    ],
    barsCaption: 'Share of your portfolio',
    evidence: `Your ${f.holdingsUsed.length} sized holdings · 1 year of daily closes`,
    learn: { ...base.learn, correct: over ? 2 : f.suggestedWeight < DEFAULT_LIMITS.single / 2 ? 1 : 0 },
  }, FITS_METHOD_VERSION, {});
}

// ---------- Trade now ----------
const TREND_METHOD_VERSION = 'v1.0';
function trend(c: QuestionContext): QuestionView {
  const s50 = v(c, 'sma50'), s200 = v(c, 'sma200'), p = c.price ?? c.bars[c.bars.length - 1]?.close ?? null;
  const g50 = p && s50 ? (p / s50 - 1) * 100 : null, g200 = p && s200 ? (p / s200 - 1) * 100 : null;
  const up = g50 != null && g50 > 0, up200 = g200 != null && g200 > 0;
  const status: Status = g50 == null ? 'unknown' : up && (g200 == null || up200) ? 'good' : !up && g200 != null && !up200 ? 'bad' : 'mixed';
  const short = status === 'good' ? 'Rising' : status === 'bad' ? 'Falling' : status === 'mixed' ? 'Mixed direction' : NA;
  return complete(c, {
    id: 'trend', title: L(c, 'Which way is the price moving?', 'Which way is the trend?'), short, chip: status === 'good' ? L(c, 'Rising', 'Up') : status === 'bad' ? L(c, 'Falling', 'Down') : status === 'mixed' ? 'Mixed' : '—', horizon: 'short',
    answer: g50 == null ? 'Not enough price history.' : `Price is ${pct(g50)} vs its 50-day average${g200 != null ? ` and ${pct(g200)} vs its 200-day` : ''}.`,
    status, quality: s200 ? 'solid' : s50 ? 'thin' : 'none',
    tiles: [{ label: L(c, 'vs 50-day average', 'vs SMA50'), value: fmtPct(g50) }, { label: L(c, 'vs 200-day average', 'vs SMA200'), value: fmtPct(g200) }],
    bars: p != null && s50 != null && s200 != null ? [
      { label: 'Price', value: p, display: usd(p, 2), tone: 'stock' },
      { label: '50-day avg', value: s50, display: usd(s50, 2), tone: 'neutral' },
      { label: '200-day avg', value: s200, display: usd(s200, 2), tone: 'neutral' },
    ] : [], barsCaption: 'Share price',
    forDecision: 'This compares the latest close with its recent average prices; it is not a forecast.',
    evidence: 'Polygon daily closes · 200 sessions', lesson: 'buyTheDip',
  }, TREND_METHOD_VERSION, { p, s50, s200, g50, g200 });
}

const EDGEVIEW_METHOD_VERSION = 'v1.0';
function edgeView(id: string, title: string, s: { edge: EdgeResult; counts?: StudyCounts; n: number } | null, labels: [string, string], c: QuestionContext): QuestionView {
  const e = s?.edge;
  const quality: DataQuality = !s || s.n < 10 ? 'none' : s.n < 30 ? 'thin' : 'solid';
  const status: Status = !e || quality === 'none' ? 'unknown' : e.verdict === 'real' ? 'good' : e.verdict === 'weak' ? 'mixed' : 'bad';
  const r = e?.rate != null ? e.rate * 100 : null, b = e?.baseRate != null ? e.baseRate * 100 : null;
  const chanceRange = s?.n ? 1.96 * Math.sqrt(0.25 / s.n) * 100 : null;
  const comparison = r != null && b != null && chanceRange != null && Math.abs(r - b) <= chanceRange ? 'about the same as any week' : 'compared with any week';
  return complete(c, {
    id, title, short: status === 'unknown' ? NA : e?.verdict === 'real' ? 'Reliable pattern' : e?.verdict === 'weak' ? 'Uncertain' : 'No reliable pattern', chip: status === 'unknown' ? '—' : e?.verdict === 'real' ? 'Yes' : e?.verdict === 'weak' ? 'Unclear' : 'No', horizon: 'short',
    answer: status === 'unknown' ? 'Not available yet' : `After ${id === 'habit' ? 'a 2% drop' : 'similar price conditions'}, ${c.ticker} was higher a week later ${r?.toFixed(0)}% of the time, ${comparison} (${b?.toFixed(0)}%), across ${s?.n} events. ${e?.verdict === 'real' ? 'It passed all reliability checks.' : 'There is no established pattern here you could count on.'}`,
    status, quality,
    tiles: [{ label: labels[0], value: r == null ? NA : pct(r, 0, false) }, { label: labels[1], value: b == null ? NA : pct(b, 0, false) }],
    bars: r != null && b != null ? [{ label: labels[0], value: r, display: pct(r, 0, false), tone: 'stock' }, { label: labels[1], value: b, display: pct(b, 0, false), tone: 'neutral' }] : [],
    barsCaption: 'Share of weeks that ended higher',
    forDecision: 'A pattern that fails the reliability checks could be luck rather than something you can count on.',
    evidence: L(c, 'Polygon.io daily closes · 5 years · adjusted because several patterns were tested', 'Polygon daily closes · 5 years · corrected for testing several patterns'), lesson: 'decisionFramework',
    link: { label: L(c, 'See the full pattern test', 'Full Edge check'), tab: 'quant-lab' },
  }, EDGEVIEW_METHOD_VERSION, { difference: r != null && b != null ? r - b : null, chanceRange: s?.n ? 1.96 * Math.sqrt(0.25 / s.n) * 100 : null });
}

const CATALYST_METHOD_VERSION = 'v1.0';
function catalyst(c: QuestionContext): QuestionView {
  const days = c.nextEarnings ? Math.round((Date.parse(c.nextEarnings + 'T00:00:00Z') - Date.parse(c.computedAt ?? new Date().toISOString())) / 864e5) : null;
  const soon = days != null && (c.tradePlan ? !!c.nextEarnings && c.nextEarnings <= c.tradePlan.exitDate : days <= 21);
  const typ = v(c, 'typical_day'), big = v(c, 'biggest_day_1y');
  const typDollars = typ == null ? null : c.amount * typ / 100;
  const bigDollars = big == null ? null : c.amount * big / 100;
  return complete(c, {
    id: 'catalyst', title: L(c, 'Big news soon?', 'Is a catalyst coming?'), horizon: 'short',
    short: days == null ? NA : L(c, shortDate(c.nextEarnings ?? ''), soon ? `Earnings in ${days} days` : 'No earnings soon'), chip: days == null ? '—' : L(c, shortDate(c.nextEarnings ?? '').replace(/, \d{4}$/, ''), `${days} days`),
    answer: days == null ? 'Not available yet' : c.tradePlan ? `Earnings on ${shortDate(c.nextEarnings ?? '')}, ${soon ? 'before' : 'after'} you would sell (${shortDate(c.tradePlan.exitDate)}).` : soon ? `Earnings on ${shortDate(c.nextEarnings ?? '')}: moves around reports are often larger.` : `Next earnings on ${shortDate(c.nextEarnings ?? '')}.`,
    status: days == null ? 'unknown' : soon ? 'mixed' : 'good', quality: days == null ? 'none' : c.earningsAudit?.source ? 'solid' : 'thin',
    tiles: [{ label: 'Next earnings', value: c.nextEarnings ? shortDate(c.nextEarnings) : NA }, { label: 'Days away', value: days == null ? NA : String(days) }],
    bars: typ != null && big != null && typDollars != null && bigDollars != null ? [
      { label: 'A typical day', value: typDollars, display: `${pct(typ, 1, false)} of stock price · ${usd(typDollars)}`, tone: 'neutral' },
      { label: 'Biggest day last year', value: bigDollars, display: `${pct(big, 1, false)} of stock price · ${usd(bigDollars)}`, tone: 'stock' },
    ] : [], barsCaption: `Size of a move, on ${usd(c.amount)} invested`,
    forDecision: 'Holding through a report means accepting a bigger, less predictable move.',
    evidence: 'Earnings calendar · Polygon daily closes', lesson: 'earningsAnalysis',
  }, CATALYST_METHOD_VERSION, { days, typ, big, typDollars, bigDollars }, c.tradePlan ? [...c.tradePlan.audit.steps.filter(s => ['Hold trading days', 'Entry date', 'Planned sell date'].includes(s.label)), { label: 'Earnings before planned sell', value: c.nextEarnings ? String(soon) : '—', formula: `${c.nextEarnings ?? '—'} ≤ ${c.tradePlan.exitDate}`, kind: 'calculated', source: 'Earnings calendar + Your settings', asOf: c.earningsAudit?.fetchedAt ?? undefined }] : []);
}

const LOSSIFWRONG_METHOD_VERSION = 'v1.0';
function lossIfWrong(c: QuestionContext): QuestionView {
  const bad = v(c, 'bad_two_weeks'), worst = v(c, 'worst_two_weeks');
  const limitLoss = -(c.amount * c.limit) / 100;
  if (bad == null) return complete(c, { id: 'loss', title: 'How much could I lose if I\'m wrong?', short: NA, chip: '—', answer: 'Not enough price history.', status: 'unknown', quality: 'none', horizon: 'short',
    tiles: [{ label: `A bad 2 weeks, ${on(c)}`, value: NA }, { label: `Your limit, ${on(c)}`, value: `${pct(-c.limit)} of position`, secondary: usd(limitLoss) }], bars: [], forDecision: 'Without enough history, the size of a normal bad stretch is unknown.', evidence: 'Polygon daily closes · 5 years', lesson: 'riskBasics' }, LOSSIFWRONG_METHOD_VERSION, { bad, limitLoss });
  const s = swingsVerdict(bad / 100, c.limit);
  const badLoss = (c.amount * bad) / 100;
  const accountLoss = c.accountSize ? badLoss / c.accountSize * 100 : null;
  const bars: ChartBar[] = [{ label: 'Your limit', value: limitLoss, display: `${pct(-c.limit)} · ${usd(limitLoss)}`, tone: 'limit' }, { label: 'A bad 2 weeks', value: badLoss, display: `${pct(bad)} · ${usd(badLoss)}`, tone: 'neutral' }];
  if (worst != null) bars.push({ label: 'Worst 2 weeks', value: (c.amount * worst) / 100, display: `${pct(worst)} · ${usd((c.amount * worst) / 100)}`, tone: 'stock' });
  return complete(c, {
    id: 'loss', title: 'How much could I lose if I\'m wrong?', horizon: 'short',
    short: `${pct(accountLoss ?? bad)} of ${c.accountSize ? 'account' : 'position'} in a bad 2 weeks`, chip: pct(accountLoss ?? bad),
    answer: `Loss if wrong: ${pct(accountLoss ?? bad)} of ${c.accountSize ? 'account' : 'position'} · ${usd(badLoss)} in a historically bad two weeks (${pct(bad)} of stock price).`,
    status: s.verdict === 'yes' ? 'good' : s.verdict === 'smaller' ? 'mixed' : 'bad', quality: 'solid',
    tiles: [{ label: `A bad 2 weeks, ${on(c)}`, value: `${pct(accountLoss ?? bad)} of ${c.accountSize ? 'account' : 'position'}`, secondary: usd(badLoss) }, { label: `Your limit, ${on(c)}`, value: `${pct(-c.limit)} of position`, secondary: usd(limitLoss) }],
    bars, barsCaption: `On ${usd(c.amount)} invested`,
    forDecision: s.ratio <= 1 ? `A normal bad stretch stays inside your ${c.limit}% limit.` : `A normal bad stretch is ${s.ratio.toFixed(1)}× your ${c.limit}% limit.`, evidence: 'Polygon daily closes · 5 years', lesson: 'riskBasics', explainer: 'volatility',
  }, LOSSIFWRONG_METHOD_VERSION, { bad, badLoss, limitLoss, ratio: s.ratio, accountLoss });
}

// ---------- Keep holding ----------
const REASONCHANGED_METHOD_VERSION = 'v1.0';
function reasonChanged(c: QuestionContext): QuestionView {
  const bull = c.thesis?.bull_case;
  const g = v(c, 'revenue_growth'), nm = v(c, 'net_margin');
  const weaker = g == null && nm == null ? null : (g != null && g < 0) || (nm != null && nm < 0);
  return complete(c, {
    id: 'reason', title: 'Has my reason for buying changed?', horizon: 'long',
    short: weaker == null ? (bull ? 'Compare with today' : 'No reason saved') : weaker ? 'Sales or profit shrinking' : 'Sales and profit holding',
    chip: weaker == null ? '—' : weaker ? 'Weaker' : 'Holding',
    answer: bull ? `You wrote: "${bull}"` : 'You didn\'t save a reason when you bought. Save one with this review.',
    status: weaker == null ? 'unknown' : weaker ? 'bad' : 'good', quality: bull ? 'thin' : 'none',
    tiles: [{ label: L(c, 'Sales growth now', 'Revenue growth'), value: fmtPct(g) }, { label: L(c, 'Profit per $1 of sales', 'Net margin'), value: fmtPct(v(c, 'net_margin')) }],
    bars: stockVsMedian(c, 'revenue_growth', g, 'pct'), barsCaption: L(c, 'Sales growth', 'Revenue growth'),
    forDecision: 'If the reason you bought no longer holds, the price you paid doesn\'t matter.',
    evidence: peerEvidence(c, c.factors.growth), lesson: 'decisionFramework',
  }, REASONCHANGED_METHOD_VERSION, {});
}

function sinceBars(c: QuestionContext) { const s = c.holding?.since ?? c.thesis?.created_at?.slice(0, 10); return s ? c.bars.filter(b => b.date >= s.slice(0, 10)) : []; }

const SELLCONDITION_METHOD_VERSION = 'v1.0';
function sellCondition(c: QuestionContext): QuestionView {
  const cond = c.thesis?.sell_condition;
  const since = sinceBars(c);
  const entry = c.thesis?.price_at_decision ?? c.holding?.costPerShare ?? since[0]?.close ?? null;
  const p = c.price ?? c.bars[c.bars.length - 1]?.close ?? null;
  const chg = entry && p ? (p / entry - 1) * 100 : null;
  let worst: number | null = null;
  if (since.length > 1) { let peak = since[0].close; worst = 0; for (const b of since) { peak = Math.max(peak, b.close); worst = Math.min(worst, (b.close / peak - 1) * 100); } }
  const s200 = v(c, 'sma200');
  const checks = [chg != null && chg < -c.limit, worst != null && worst < -c.limit, p != null && s200 != null && p < s200];
  const known = chg != null || worst != null;
  const hit = checks.filter(Boolean).length;
  return complete(c, {
    id: 'sell', title: 'Has my sell condition been hit?', horizon: 'short',
    short: known ? `${hit} of 3 price checks hit` : 'No decision price', chip: known ? `${hit} of 3` : '—',
    answer: `${cond ? `You said you'd sell if: "${cond}". ` : 'No sell condition saved. '}${known ? `${hit} of 3 price checks hit: down more than ${c.limit}% since, a drop beyond ${c.limit}%, below the 200-day average.` : ''}`.trim(),
    status: 'unknown', quality: cond ? 'thin' : 'none',
    tiles: [{ label: 'Since you decided', value: fmtPct(chg) }, { label: 'Worst drop since', value: fmtPct(worst) }],
    bars: entry && p ? [{ label: 'Buy at', value: entry, display: usd(entry, 2), tone: 'neutral' }, { label: 'Now', value: p, display: usd(p, 2), tone: 'stock' }] : [],
    barsCaption: 'Share price', forDecision: 'Price checks only flag a move; your own condition says whether it matters.', evidence: 'Your saved thesis · Polygon daily closes', lesson: 'riskConstraints',
  }, SELLCONDITION_METHOD_VERSION, { entry, p, chg, worst, hit: known ? hit : null, checkFormula: checks.map(x => x ? '1' : '0').join(' + ') });
}

const TOOBIG_METHOD_VERSION = 'v1.0';
function tooBig(c: QuestionContext): QuestionView {
  const w = c.heldWeight != null ? c.heldWeight * 100 : null;
  const lim = DEFAULT_LIMITS.single * 100;
  return complete(c, {
    id: 'size', title: 'Has it grown too big in my portfolio?', horizon: 'long',
    short: w == null ? NA : w > lim ? 'Above the default limit' : 'Within the default limit', chip: w == null ? '—' : pct(w, 0, false),
    answer: w == null ? 'Add share counts to your holdings to measure this.' : `It is ${pct(w, 1, false)} of your sized holdings.`,
    status: w == null ? 'unknown' : w > lim ? 'bad' : 'good', quality: w == null ? 'none' : 'solid',
    tiles: [{ label: 'Your weight', value: w == null ? NA : pct(w, 1, false) }, { label: 'Limit (default)', value: pct(lim, 0, false) }],
    bars: w == null ? [] : [{ label: 'Your weight', value: w, display: pct(w, 1, false), tone: 'stock' }, { label: 'Limit (default)', value: lim, display: pct(lim, 0, false), tone: 'limit' }],
    barsCaption: 'Share of your portfolio', forDecision: w != null && w > lim ? `It is above the default ${lim}% limit, so it has more say in your results than the rest.` : 'At or under the limit, no single stock decides your year.',
    evidence: 'Your holdings · latest closes', lesson: 'optimization',
  }, TOOBIG_METHOD_VERSION, { w, lim });
}

const WHATCHANGED_METHOD_VERSION = 'v1.0';
function whatChanged(c: QuestionContext): QuestionView {
  const since = sinceBars(c);
  const rSince = since.length > 1 ? (since[since.length - 1].close / since[0].close - 1) * 100 : null;
  const r3 = v(c, 'return_3m');
  const m1 = c.bars.length > 22 ? (c.bars[c.bars.length - 1].close / c.bars[c.bars.length - 22].close - 1) * 100 : null;
  const sinceLabel = since[0] ? `Since ${shortDate(since[0].date)}` : 'Since you decided';
  const bars: ChartBar[] = ([[sinceLabel, rSince], ['Last 3 months', r3], ['Last month', m1]] as [string, number | null][])
    .filter((row): row is [string, number] => row[1] != null).map(([label, x]) => ({ label, value: x, display: pct(x), tone: label === sinceLabel ? 'stock' : 'neutral' }));
  const s200 = v(c, 'sma200'), p = c.price ?? c.bars[c.bars.length - 1]?.close ?? null, g = v(c, 'revenue_growth');
  const changes = rSince == null ? null : [Math.abs(rSince) > 10, p != null && s200 != null && p < s200, g != null && g < 0].filter(Boolean).length;
  return complete(c, {
    id: 'changed', title: 'What changed since I decided?', horizon: 'short', chip: changes == null ? '—' : `${changes} change${changes === 1 ? '' : 's'}`,
    short: rSince == null ? NA : `${pct(rSince)} since then`, answer: rSince == null ? 'No decision date on file.' : `The price moved ${pct(rSince)} since you decided${c.nextEarnings ? `; next earnings ${shortDate(c.nextEarnings)}` : ''}.`,
    status: 'unknown', quality: rSince == null ? 'none' : 'solid',
    tiles: [{ label: sinceLabel, value: fmtPct(rSince) }, { label: 'Next earnings', value: c.nextEarnings ? shortDate(c.nextEarnings) : NA }],
    bars, barsCaption: 'Price change', forDecision: 'Check whether the news changed the story or only the price.', evidence: 'Polygon daily closes · earnings calendar', lesson: 'earningsAnalysis',
  }, WHATCHANGED_METHOD_VERSION, { rSince, m1, changes, sinceStart: since[0]?.close, sinceEnd: since.slice(-1)[0]?.close, checkFormula: 'Count(|since-date change| >10%, close <200-day average, sales growth <0%)' });
}

/** "Is this setup better than a normal day?": three checks — trend with you, a real edge, risk inside your limit. */
const SETUPCHECKS_METHOD_VERSION = 'v1.0';
export function setupChecks(c: QuestionContext, t: QuestionView, l: QuestionView): QuestionView {
  const e = edgeView('setup', 'How many checks passed?', c.setup, ['Up a week later, similar days', 'Up a week later, any day'], c);
  const parts = [
    { name: 'price direction', met: t.status === 'good', text: t.status === 'good' ? 'price rising' : 'price not rising' },
    { name: 'pattern', met: e.status === 'good', text: e.status === 'good' ? 'pattern reliable' : 'pattern not established' },
    { name: 'loss limit', met: l.status === 'good', text: l.status === 'good' ? 'loss within limit' : 'loss above limit' },
  ];
  const met = parts.filter(x => x.met);
  const names = met.map(x => x.name);
  const forDecision = met.length === 3 ? 'All three checks are in place.' : met.length === 0 ? 'None of the three checks is in place.'
    : `Only the ${names.join(' and ')} side${met.length > 1 ? 's' : ''} of the checks ${met.length > 1 ? 'are' : 'is'} in place.`;
  const known = t.status !== 'unknown' && l.status !== 'unknown' && e.status !== 'unknown';
  return complete(c, {
    ...e, chip: known ? `${met.length} of 3` : 'Unknown', short: known ? `${met.length} of 3 checks passed` : NA,
    answer: known ? `${met.length} of 3 checks passed: ${parts.map(x => x.text).join(', ')}.` : 'Not enough data to complete the checks.',
    status: !known ? 'unknown' : met.length === 3 ? 'good' : met.length === 0 ? 'bad' : 'mixed', forDecision,
  }, SETUPCHECKS_METHOD_VERSION, { passed: known ? met.length : null, checkFormula: parts.map(x => x.met ? '1' : '0').join(' + '), difference: e.audit.steps.find(x => x.label === 'Difference (percentage points)')?.value, chanceRange: e.audit.steps.find(x => x.label === 'Chance range (percentage points)')?.value }, [...t.audit.steps, ...l.audit.steps]);
}

const MORE: Record<string, string> = {
  business: 'financials', price: 'financials', growth: 'financials', swings: 'backtest', fit: 'backtest',
  trend: 'backtest', habit: 'quant-lab', catalyst: 'news', loss: 'backtest', setup: 'quant-lab',
  reason: 'financials', sell: 'news', size: 'backtest', changed: 'news',
};
export const TAB_LABEL: Record<string, string> = { financials: 'Financials', news: 'News', sec: 'Filings', backtest: 'Backtest', 'quant-lab': 'Trading Lab' };
const withMore = (qs: QuestionView[]) => qs.map(q => (MORE[q.id] ? { ...q, more: { tab: MORE[q.id], label: `More in ${TAB_LABEL[MORE[q.id]]}` } } : q));

export function buildQuestions(goal: Goal, c: QuestionContext): QuestionView[] {
  switch (goal) {
    case 'trade':
    {
      const t = trend(c), l = tradeLossQuestion(c, t) ?? lossIfWrong(c);
      return withMore([t,
        edgeView('habit', L(c, 'Does it follow a pattern you can count on?', 'Does it have a repeatable habit?'), c.habit, ['Up a week after a 2% drop', 'Up in a normal week'], c),
        catalyst(c), l, setupChecks(c, t, l)]);
    }
    case 'hold':
      return withMore([reasonChanged(c), sellCondition(c), tooBig(c), whatChanged(c)]);
    case 'learn':
    case 'own':
    default:
      return withMore([strongBusiness(c), fairPrice(c), growing(c), swingsQuestion(c), fits(c)]);
  }
}

/** Long-term answers lean one way while the trend leans the other. */
export function evidenceDisagrees(qs: QuestionView[], trendStatus: Status | null): string | null {
  const long = qs.filter(q => q.horizon === 'long' && q.status !== 'unknown' && q.id !== 'fit');
  if (!trendStatus || trendStatus === 'unknown' || trendStatus === 'mixed' || long.length < 2) return null;
  const goods = long.filter(q => q.status === 'good').length, bads = long.filter(q => q.status === 'bad').length;
  if (goods > bads && trendStatus === 'bad') return 'The business looks solid, but the price direction is down. Long-term and short-term evidence disagree.';
  if (bads > goods && trendStatus === 'good') return 'The price direction is up, but the business evidence is weak. Momentum and fundamentals disagree.';
  return null;
}
