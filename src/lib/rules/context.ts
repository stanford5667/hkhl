// Builds the rules engine context from the same holdings/price series Portfolio impact uses.
import { portfolioValues, riskStats } from '@/lib/decision/portfolioImpact';
import type { CloseBar } from '../../../supabase/functions/_shared/evaluationMath';
import type { RuleCtx } from './catalog';

export interface HoldingIn { ticker: string; shares: number; sector: string | null; industry?: string | null; costPerShare?: number | null }
export interface JournalIn { entry: number; stop: number; shares: number; opened_at: string; exit_price: number | null; exited_at: string | null }

const weekdaysBetween = (from: string, to: Date) => { let n = 0; const d = new Date(from); d.setUTCHours(0, 0, 0, 0); while (d < to) { d.setUTCDate(d.getUTCDate() + 1); if (d.getUTCDay() % 6 !== 0 && d <= to) n++; } return n; };
const mondayOf = (now: Date) => { const d = new Date(now); d.setUTCHours(0, 0, 0, 0); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d; };

export function journalTotals(rows: JournalIn[], now = new Date()) {
  const open = rows.filter(r => !r.exited_at);
  const closedWeek = rows.filter(r => r.exited_at && new Date(r.exited_at) >= mondayOf(now) && r.exit_price != null);
  const pnl = closedWeek.reduce((s, r) => s + (Number(r.exit_price) - Number(r.entry)) * Number(r.shares), 0);
  return {
    openRisk: open.reduce((s, r) => s + Math.max(0, Number(r.entry) - Number(r.stop)) * Number(r.shares), 0),
    openCost: open.reduce((s, r) => s + Number(r.entry) * Number(r.shares), 0),
    weekLoss: closedWeek.length ? Math.max(0, -pnl) : null,
    oldestOpenDays: open.length ? Math.max(...open.map(r => weekdaysBetween(r.opened_at, now))) : null,
  };
}

/** Everything except amount/mode/trade; amount is added by the solver or the page. */
export function ruleBase(i: {
  ticker: string; price: number | null; holdings: HoldingIn[]; series: Record<string, CloseBar[]> | null; candSector: string | null; candIndustry: string | null;
  cash: number | null; accountSize: number | null; tradingPct: number; closest: { ticker: string; correlation: number } | null;
  stockWorstDrop1y: number | null; betaStock: number | null; netMargin: number | null; pe: number | null; peAvg5y: number | null; hasExit: boolean;
}): Omit<RuleCtx, 'mode' | 'amount'> {
  const last = (t: string) => (i.series?.[t] ?? []).slice(-1)[0]?.close ?? null;
  const valued = i.holdings.map(h => ({ ...h, value: last(h.ticker) == null ? null : h.shares * last(h.ticker)! }));
  const priced = valued.filter(h => h.value != null);
  const holdingsValue = i.series && priced.length ? priced.reduce((s, h) => s + h.value!, 0) : null;
  const account = holdingsValue != null ? holdingsValue + (i.cash ?? 0) : i.accountSize != null ? i.accountSize : null;
  const held = valued.find(h => h.ticker === i.ticker);
  const sum = (f: (h: typeof priced[number]) => boolean) => holdingsValue == null ? null : priced.filter(f).reduce((s, h) => s + h.value!, 0);
  const spy = i.series?.SPY ?? [];
  const others = i.holdings.filter(h => h.ticker !== i.ticker);
  const before = i.series ? portfolioValues(i.holdings, i.series) : [];
  const yr = before.slice(-252);
  const peak = yr.length ? Math.max(...yr.map(b => b.close)) : null;
  const rb = before.length ? riskStats(before, spy) : null;
  const cache = new Map<number, number | null>();
  const worstDrop3yAt = i.series && i.price && others.length ? (amount: number) => {
    const k = Math.round(amount); if (cache.has(k)) return cache.get(k)!;
    const v = riskStats(portfolioValues([...i.holdings, { ticker: i.ticker, shares: amount / i.price! }], i.series!), spy).worstDrop; cache.set(k, v); return v;
  } : null;
  return {
    account, holdingsValue, cash: i.cash, tradingPct: i.tradingPct, ticker: i.ticker, sectorName: i.candSector, industryName: i.candIndustry,
    heldValue: held?.value ?? 0, heldBelowCost: !!(held && held.costPerShare && i.price != null && i.price < held.costPerShare), holdingsCount: others.length + (held ? 1 : 0),
    sectorValue: i.candSector ? sum(h => h.sector === i.candSector) : null, industryValue: i.candIndustry ? sum(h => h.industry === i.candIndustry) : null,
    closest: i.closest, portfolioDrawdown: peak && yr.length ? yr[yr.length - 1].close / peak - 1 : null, stockWorstDrop1y: i.stockWorstDrop1y,
    betaPortfolio: rb?.beta ?? null, betaStock: i.betaStock, worstDrop3yAt, netMargin: i.netMargin, pe: i.pe, peAvg5y: i.peAvg5y, hasExit: i.hasExit, hasNote: false,
  };
}
