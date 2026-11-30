export type RoleTier = 'core' | 'satellite';
export type RoleStyle = 'growth' | 'value' | 'income' | 'defensive' | 'cyclical' | 'blend';

export interface RoleInput {
  marketCap: number | null | undefined;
  beta: number | null | undefined;
  pe: number | null | undefined;
  netMargin: number | null | undefined; // percent, e.g. 25 = 25%
  revenueGrowth: number | null | undefined; // percent
  epsGrowth: number | null | undefined; // percent
  sector: string | null | undefined;
}

export interface RoleResult {
  tier: RoleTier | null;
  style: RoleStyle | null;
  reasons: string[];
  missing: string[];
}

const DEFENSIVE = ['utilities', 'consumer staples', 'healthcare', 'health care'];
const CYCLICAL = ['financials', 'industrials', 'materials', 'energy', 'consumer discretionary', 'mining', 'construction', 'transportation', 'manufacturing', 'real estate'];
const CORE_MIN_CAP = 10e9;
const CORE_MAX_BETA = 1.2;

export function classifyRole(i: RoleInput): RoleResult {
  const missing: string[] = [];
  if (i.marketCap == null) missing.push('market cap');
  if (i.beta == null) missing.push('beta');
  const profitable = i.netMargin != null ? i.netMargin > 0 : i.pe != null ? i.pe > 0 : null;
  if (profitable == null) missing.push('profitability');

  const reasons: string[] = [];
  let tier: RoleTier | null = null;
  if (missing.length === 0) {
    const big = i.marketCap! >= CORE_MIN_CAP;
    const calm = i.beta! <= CORE_MAX_BETA;
    tier = big && calm && profitable ? 'core' : 'satellite';
    reasons.push(big ? 'large, established company' : 'smaller company, so more business risk');
    reasons.push(calm ? `moves roughly with the market (beta ${i.beta!.toFixed(2)})` : `swings more than the market (beta ${i.beta!.toFixed(2)})`);
    reasons.push(profitable ? 'currently profitable' : 'not yet profitable');
  }

  const sector = (i.sector ?? '').toLowerCase();
  let style: RoleStyle | null = null;
  const growth = (i.revenueGrowth ?? -Infinity) >= 15 || (i.epsGrowth ?? -Infinity) >= 20;
  if (DEFENSIVE.includes(sector) && i.beta != null && i.beta < 0.9) {
    style = 'defensive'; reasons.push('steady-demand sector with low market sensitivity');
  } else if (growth) {
    style = 'growth'; reasons.push('revenue or earnings growing fast');
  } else if (i.pe != null && i.pe > 0 && i.pe < 15) {
    style = 'value'; reasons.push(`priced modestly at ${i.pe.toFixed(1)}× earnings`);
  } else if (CYCLICAL.includes(sector)) {
    style = 'cyclical'; reasons.push('results tend to follow the economic cycle');
  } else if (i.revenueGrowth != null || i.pe != null) {
    style = 'blend'; reasons.push('no single style dominates');
  } else {
    missing.push('growth and valuation');
  }
  return { tier, style, reasons, missing };
}
