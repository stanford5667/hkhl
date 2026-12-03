import { useMemo } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useSizedHoldings } from './usePortfolioFit';
import { useTradeJournal } from './useTradeJournal';
import { useImpactData } from './useStockResearchTabs';
import { combineLots, portfolioView, type PortfolioLot } from '@/lib/decision/myPortfolio';
import type { RulesState } from './useInvestorRules';

/** Share Portfolio impact's price cache, adding journal-only tickers when needed. */
export function useMyPortfolio(ticker: string, open: boolean, rules: RulesState | null) {
  const { user } = useAuth();
  const holdings = useSizedHoldings();
  const journal = useTradeJournal();
  const trades = journal.open;
  const prices = useImpactData(ticker, open && !!user, trades.map(t => t.ticker));
  const rows = useMemo(() => {
    const lots: PortfolioLot[] = [...(holdings.data?.lots ?? []), ...trades.map(t => ({ ticker: t.ticker, shares: t.shares, cost: t.entry * t.shares, kind: 'trade' as const, start: t.opened_at.slice(0, 10), asOf: t.opened_at }))];
    return combineLots(lots.map(l => ({ ...l, sector: prices.data?.meta.get(l.ticker)?.sector ?? null, industry: prices.data?.meta.get(l.ticker)?.industry ?? null })));
  }, [holdings.data, journal.data, prices.data]);
  const view = useMemo(() => {
    const v = portfolioView(rows, prices.data?.series ?? {}, ticker, rules?.cash ?? null, rules?.tradingPct ?? 20);
    const unsized = new Set(holdings.data?.unsizedTickers ?? []);
    if (!unsized.size) return v;
    return { ...v, invested: null, account: null, daily: null, longInvested: null, trades: null, longCash: null, tradingCash: null, risk: null, drawdown: null, values: [], historyInputs: [],
      rows: v.rows.map(r => ({ ...r, weight: null, ...(unsized.has(r.ticker) ? { value: null, longValue: null, tradeValue: null, gain: null, cost: null } : {}) })) };
  }, [rows, prices.data, ticker, rules?.cash, rules?.tradingPct, holdings.data]);
  const tickers = new Set([...rows.map(r => r.ticker), ...(holdings.data?.unsizedTickers ?? [])]);
  return { ...view, count: tickers.size, tradesCount: new Set(trades.map(t => t.ticker)).size, series: prices.data?.series ?? {},
    candidateSector: prices.data?.meta.get(ticker)?.sector ?? null, unsizedTickers: holdings.data?.unsizedTickers ?? [],
    loading: holdings.isLoading || journal.isLoading || (open && prices.isLoading), error: holdings.error ?? journal.error ?? prices.error,
    retry: () => { void holdings.refetch(); void journal.refetch(); void prices.refetch(); } };
}