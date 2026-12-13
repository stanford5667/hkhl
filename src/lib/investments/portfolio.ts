import type { Position, SimTrade } from '@/components/sim-trading/SimPortfolioDetail';
export type Allocation = { ticker: string; weight: number };
export type InvestmentStatus = 'draft' | 'tracking' | 'closed';
export const TEMPLATES = [
  { name: 'Classic 60/40', mix: [{ ticker: 'VOO', weight: 60 }, { ticker: 'BND', weight: 40 }] },
  { name: 'All-weather lite', mix: [{ ticker: 'VOO', weight: 30 }, { ticker: 'BND', weight: 40 }, { ticker: 'GLD', weight: 15 }, { ticker: 'VNQ', weight: 15 }] },
  { name: 'Growth tilt', mix: [{ ticker: 'VOO', weight: 50 }, { ticker: 'QQQ', weight: 30 }, { ticker: 'VXUS', weight: 20 }] },
];
export function portfolioStatus(status: string): InvestmentStatus { return status === 'draft' ? 'draft' : status === 'closed' ? 'closed' : 'tracking'; }
export function readAllocations(value: unknown): Allocation[] {
  if (!Array.isArray(value)) return [];
  return value.map(a => ({ ticker: String(a.ticker ?? a.symbol ?? '').toUpperCase(), weight: Number(a.weight) })).filter(a => a.ticker && Number.isFinite(a.weight) && a.weight > 0);
}
export function validMix(mix: Allocation[]) { return mix.length > 0 && mix.length <= 30 && mix.every(a => /^[A-Z0-9.:-]{1,20}$/.test(a.ticker) && Number.isFinite(a.weight) && a.weight > 0) && new Set(mix.map(a => a.ticker)).size === mix.length && Math.abs(mix.reduce((s, a) => s + a.weight, 0) - 100) <= .01; }
export function paperPositions(mix: Allocation[], capital: number, prices: Record<string, number>) {
  if (!validMix(mix) || !Number.isFinite(capital) || capital <= 0) throw new Error('Allocate all 100% and enter a starting amount.');
  const positions = mix.map(a => {
    const price = prices[a.ticker];
    if (!Number.isFinite(price) || price <= 0) throw new Error(`No current price for ${a.ticker}. Nothing has been bought.`);
    const quantity = Math.floor(capital * a.weight / 100 / price);
    return { ticker: a.ticker, price, quantity, cost: quantity * price };
  });
  if (!positions.some(p => p.quantity > 0)) throw new Error('The starting amount cannot buy one share.');
  return { positions: positions.filter(p => p.quantity > 0), cash: capital - positions.reduce((s, p) => s + p.cost, 0), unbought: positions.filter(p => !p.quantity).map(p => p.ticker) };
}
/** Historical CAGR is a scenario, not a forecast. Calendar days; signed returns are preserved. */
export function expectedByNow(capital: number, annualPct: number | null, started: string | null, now = new Date()) {
  if (annualPct == null || !Number.isFinite(annualPct) || annualPct <= -100 || !Number.isFinite(capital) || capital <= 0 || !started) return null;
  const elapsed = (now.getTime() - new Date(started).getTime()) / 86400000;
  if (!Number.isFinite(elapsed) || elapsed < 0) return null;
  return { days: Math.floor(elapsed), value: capital * Math.pow(1 + annualPct / 100, elapsed / 365.25) };
}
export function allocationStatus(total: number) { const n = Math.round(Math.abs(100 - total) * 10) / 10; return Math.abs(100 - total) <= .01 ? 'All 100% allocated — ready to go' : total < 100 ? `${n}% of your money is still unassigned` : `Over by ${n}% — lower a slider or tap Split evenly`; }
/** Same weighted-average convention as the existing simulation account, including short positions. */
export function openLots(trades: SimTrade[]): Position[] {
  const lots = new Map<string, Position>();
  for (const t of [...trades].sort((a,b) => a.executed_at.localeCompare(b.executed_at))) {
    const key = t.instrument_type === 'option' ? `${t.ticker}-${t.option_type}-${t.strike_price}-${t.expiration_date}` : t.ticker;
    const multiplier = t.instrument_type === 'option' ? t.contract_multiplier : 1;
    const qty = Number(t.quantity), price = Number(t.price_at_execution), delta = t.action === 'buy' ? qty : -qty;
    let p = lots.get(key);
    if (!p) { p = { ticker: t.ticker, instrument_type: t.instrument_type, option_type: t.option_type, strike_price: t.strike_price, expiration_date: t.expiration_date, quantity: delta, avg_cost: price, total_cost: Math.abs(delta)*price*multiplier, contract_multiplier: multiplier, current_price: null, current_value: null, pnl: null, pnl_pct: null }; lots.set(key,p); continue; }
    const old = p.quantity;
    if (old * delta >= 0) p.avg_cost = (p.avg_cost*Math.abs(old)+price*qty)/(Math.abs(old)+qty);
    else if (Math.abs(delta)>Math.abs(old)) p.avg_cost=price;
    p.quantity += delta; p.total_cost=p.avg_cost*Math.abs(p.quantity)*multiplier;
  }
  return [...lots.values()].filter(p => p.quantity !== 0);
}
export function accountValue(cash: number, positions: Position[]) { return positions.some(p => p.current_value == null) ? null : cash + positions.reduce((s,p) => s + p.current_value!,0); }
export const money = (n: number | null | undefined) => n == null || !Number.isFinite(n) ? '—' : new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n);
export const signedMoney = (n: number | null) => n == null ? '—' : `${Math.round(n) >= 0 ? '+' : '−'}${money(Math.abs(n))}`;
export function optionPayoff(spot: number, future: number, shares: number, strike: number, premium: number, contracts: number, intent: 'hedge'|'income'|'growth') {
  const holding = (future-spot)*shares;
  const option = intent === 'hedge' ? (Math.max(strike-future,0)-premium)*contracts*100 : intent === 'income' ? (premium-Math.max(future-strike,0))*contracts*100 : (Math.max(future-strike,0)-premium)*contracts*100;
  return { holding, combined: intent === 'growth' ? option : holding+option };
}
