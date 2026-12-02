import { alignedReturns, annualizedVolatility, correlation, maxDrawdownFromReturns, type CloseBar } from '../../../supabase/functions/_shared/evaluationMath';
import type { AuditStep } from '@/lib/decision/provenance';
import { DEFAULT_LIMITS } from './types';

export interface Holding { ticker: string; shares: number; sector: string | null }

export interface FitResult {
  totalValue: number;
  auditSteps?: AuditStep[];
  auditRows?: Record<string, string | number>[];
  holdingsUsed: { ticker: string; weight: number }[];
  missingPrices: string[];
  correlationToPortfolio: number | null;
  topCorrelations: { ticker: string; correlation: number }[];
  sectorWeightBefore: number;
  sectorWeightAfter: number;
  suggestedWeight: number;
  sizingNote: string;
  volBefore: number | null;
  volAfter: number | null;
  mddBefore: number | null;
  mddAfter: number | null;
  warnings: string[];
}

const blend = (series: number[][], weights: number[]) =>
  series[0].map((_, t) => series.reduce((s, r, i) => s + r[t] * weights[i], 0));

export function computePortfolioFit(
  holdings: Holding[],
  candidate: { ticker: string; sector: string | null },
  closes: Record<string, CloseBar[]>,
  limits: { single: number; sector: number } = DEFAULT_LIMITS,
): FitResult | null {
  const priced = holdings.filter(h => h.ticker !== candidate.ticker && h.shares > 0 && (closes[h.ticker]?.length ?? 0) > 60);
  const missingPrices = holdings.filter(h => !priced.includes(h) && h.ticker !== candidate.ticker).map(h => h.ticker);
  if (priced.length === 0 || (closes[candidate.ticker]?.length ?? 0) < 60) return null;

  const values = priced.map(h => h.shares * closes[h.ticker][closes[h.ticker].length - 1].close);
  const totalValue = values.reduce((a, b) => a + b, 0);
  const weights = values.map(v => v / totalValue);

  const subset: Record<string, CloseBar[]> = { [candidate.ticker]: closes[candidate.ticker] };
  priced.forEach(h => { subset[h.ticker] = closes[h.ticker]; });
  const rets = alignedReturns(subset);
  const candRets = rets[candidate.ticker];
  if (!candRets || candRets.length < 60) return null;
  const portRets = blend(priced.map(h => rets[h.ticker]), weights);

  const volBefore = annualizedVolatility(portRets);
  const candVol = annualizedVolatility(candRets);
  const sameSector = (s: string | null) => !!candidate.sector && s === candidate.sector;
  const sectorWeightBefore = priced.reduce((s, h, i) => s + (sameSector(h.sector) ? weights[i] : 0), 0);

  // Inverse-volatility sizing: give the new holding about the risk of an average position.
  let suggested = volBefore && candVol ? (1 / (priced.length + 1)) * (volBefore / candVol) : 1 / (priced.length + 1);
  const initialWeight = suggested;
  let sectorRoom: number | null = null;
  let sizingNote = 'Sized so its swings add about as much risk as an average holding.';
  if (suggested > limits.single) { suggested = limits.single; sizingNote = `Capped at the ${pct(limits.single)} single-position limit.`; }
  // sector weight after adding w: (sb*(1-w) + w) ≤ limit  →  w ≤ (limit - sb) / (1 - sb)
  if (candidate.sector && sectorWeightBefore < 1) {
    const room = Math.max(0, (limits.sector - sectorWeightBefore) / (1 - sectorWeightBefore));
    sectorRoom = room;
    if (suggested > room) { suggested = room; sizingNote = `Reduced so ${candidate.sector} stays within the ${pct(limits.sector)} sector limit.`; }
  }

  const after = blend([...priced.map(h => rets[h.ticker]), candRets], [...weights.map(w => w * (1 - suggested)), suggested]);
  const sectorWeightAfter = sectorWeightBefore * (1 - suggested) + (candidate.sector ? suggested : 0);
  const warnings: string[] = [];
  if (sectorWeightBefore >= limits.sector) warnings.push(`${candidate.sector} is already ${pct(sectorWeightBefore)} of your portfolio, above the ${pct(limits.sector)} sector limit.`);
  if (suggested === 0) warnings.push('There is no room for this position without breaching your limits.');
  const largest = Math.max(...weights);
  if (largest > limits.single) warnings.push(`${priced[weights.indexOf(largest)].ticker} is already ${pct(largest)} of your portfolio, above the ${pct(limits.single)} single-position limit.`);

  const together = correlation(candRets, portRets);
  return {
    totalValue,
    auditRows: Object.entries(subset).flatMap(([ticker, bars]) => bars.map(b => ({ ticker, date: b.date, close: b.close, shares: priced.find(h => h.ticker === ticker)?.shares ?? 'Candidate' }))),
    auditSteps: [
      ...priced.flatMap((h, i): AuditStep[] => [
        { label: `${h.ticker} shares`, value: String(h.shares), kind: 'user', source: 'Your holdings' },
        { label: `${h.ticker} close`, value: String(closes[h.ticker].slice(-1)[0]?.close), kind: 'provider', source: 'Polygon.io', asOf: closes[h.ticker].slice(-1)[0]?.date },
        { label: `${h.ticker} value`, formula: `${h.shares} × ${closes[h.ticker].slice(-1)[0]?.close}`, value: String(values[i]), kind: 'calculated', source: 'Your holdings × Polygon.io closes' },
        { label: `${h.ticker} weight`, formula: `${values[i]} ÷ ${totalValue} × 100`, value: `${weights[i] * 100}%`, kind: 'calculated', source: 'Holding values' },
      ]),
      { label: 'Total holdings value', formula: values.join(' + '), value: String(totalValue), kind: 'calculated', source: 'Holding values' },
      { label: 'Portfolio yearly movement', value: String(volBefore), kind: 'calculated', source: 'Polygon.io aligned daily returns', formula: 'sqrt(sum((return − mean)²) ÷ (n − 1)) × sqrt(252)' },
      { label: 'Candidate yearly movement', value: String(candVol), kind: 'calculated', source: 'Polygon.io aligned daily returns', formula: 'sqrt(sum((return − mean)²) ÷ (n − 1)) × sqrt(252)' },
      { label: 'Initial position share', value: `${initialWeight * 100}%`, kind: 'calculated', source: 'Daily returns and holding count', formula: volBefore && candVol ? `1 ÷ (${priced.length} + 1) × (${volBefore} ÷ ${candVol}) × 100` : `1 ÷ (${priced.length} + 1) × 100 (equal-weight rule; movement unavailable)` },
      { label: 'Default stock limit', value: `${limits.single * 100}%`, kind: 'calculated', source: 'Default evaluation policy (not your settings)' },
      { label: 'Default sector limit', value: `${limits.sector * 100}%`, kind: 'calculated', source: 'Default evaluation policy (not your settings)' },
      { label: 'Sector share before', value: `${sectorWeightBefore * 100}%`, kind: 'calculated', source: 'Holdings in the same asset-universe sector', formula: 'sum(same-sector holding weights) × 100' },
      { label: 'Sector room', value: sectorRoom == null ? '—' : `${sectorRoom * 100}%`, kind: 'calculated', source: 'Sector share and default policy', formula: sectorRoom == null ? undefined : `max(0, (${limits.sector} − ${sectorWeightBefore}) ÷ (1 − ${sectorWeightBefore})) × 100` },
      { label: 'Position share after caps', value: `${suggested * 100}%`, kind: 'calculated', source: 'Initial share, default stock limit and sector room', formula: 'min(initial share, stock limit, sector room when known) × 100' },
      { label: 'Sector share after', value: `${sectorWeightAfter * 100}%`, kind: 'calculated', source: 'Sector share before and capped position share', formula: `(${sectorWeightBefore} × (1 − ${suggested}) + ${candidate.sector ? suggested : 0}) × 100` },
      { label: 'Movement together', value: String(together ?? '—'), kind: 'calculated', source: 'Polygon.io aligned daily returns weighted by holdings', formula: 'sum((stock − mean stock) × (portfolio − mean portfolio)) ÷ sqrt(sum(stock deviations²) × sum(portfolio deviations²))' },
    ],
    holdingsUsed: priced.map((h, i) => ({ ticker: h.ticker, weight: weights[i] })),
    missingPrices,
    correlationToPortfolio: together,
    topCorrelations: priced.map(h => ({ ticker: h.ticker, correlation: correlation(candRets, rets[h.ticker]) }))
      .filter((c): c is { ticker: string; correlation: number } => c.correlation != null)
      .sort((a, b) => b.correlation - a.correlation).slice(0, 3),
    sectorWeightBefore,
    sectorWeightAfter,
    suggestedWeight: suggested,
    sizingNote,
    volBefore,
    volAfter: annualizedVolatility(after),
    mddBefore: maxDrawdownFromReturns(portRets),
    mddAfter: maxDrawdownFromReturns(after),
    warnings,
  };
}

const pct = (x: number) => `${Math.round(x * 100)}%`;
