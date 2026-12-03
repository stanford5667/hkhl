import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { computePortfolioFit, type Holding } from '@/lib/evaluation/portfolioFit';
import type { PortfolioLot } from '@/lib/decision/myPortfolio';
import type { CloseBar } from '../../supabase/functions/_shared/evaluationMath';

/** Sized holdings: manual portfolio rows with a share count plus synced brokerage positions. */
export function useSizedHoldings() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['sized-holdings', user?.id],
    enabled: !!user?.id,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      if (!user) return { holdings: [], lots: [] as PortfolioLot[], unsized: 0, unsizedTickers: [] as string[] };
      const [{ data: companies, error: companyError }, { data: synced, error: syncedError }, ] = await Promise.all([
        supabase.from('companies').select('ticker_symbol, shares_owned, company_type, name, cost_basis, updated_at').eq('user_id', user.id).not('ticker_symbol', 'is', null),
        supabase.from('synced_positions').select('symbol, quantity, name, cost_basis, cost_per_share, purchase_date, updated_at').eq('user_id', user.id),
      ]);
      if (companyError || syncedError) throw companyError ?? syncedError;
      const shares = new Map<string, number>();
      const lots: PortfolioLot[] = [];
      const unsizedTickers: string[] = [];
      let unsized = 0;
      for (const c of companies ?? []) {
        if (c.company_type !== 'portfolio') continue;
        const t = String(c.ticker_symbol).toUpperCase();
        if (Number(c.shares_owned) > 0) shares.set(t, (shares.get(t) ?? 0) + Number(c.shares_owned)); else { unsized++; unsizedTickers.push(t); }
        if (Number(c.shares_owned) > 0) lots.push({ ticker: t, shares: Number(c.shares_owned), cost: c.cost_basis, kind: 'long-term', name: c.name, asOf: c.updated_at });
      }
      for (const p of synced ?? []) if (Number(p.quantity) > 0) {
        const t = p.symbol.toUpperCase();
        shares.set(t, (shares.get(t) ?? 0) + Number(p.quantity));
        lots.push({ ticker: t, shares: Number(p.quantity), cost: p.cost_basis ?? (p.cost_per_share == null ? null : p.cost_per_share * p.quantity), kind: 'long-term', name: p.name, start: p.purchase_date, asOf: p.updated_at });
      }
      const tickers = [...shares.keys()];
      const { data: sectors } = tickers.length
        ? await supabase.from('asset_universe').select('ticker, sector').in('ticker', tickers)
        : { data: [] as { ticker: string; sector: string | null }[] };
      const sectorOf = new Map((sectors ?? []).map(s => [s.ticker, s.sector]));
      const holdings: Holding[] = tickers.map(t => ({ ticker: t, shares: shares.get(t) ?? 0, sector: sectorOf.get(t) ?? null }));
      return { holdings, lots, unsized, unsizedTickers };
    },
  });
}

export function usePortfolioFit(ticker: string, sector: string | null | undefined) {
  const { data: held, isLoading: holdingsLoading } = useSizedHoldings();
  const holdings = held?.holdings ?? [];
  const tickers = [...new Set([ticker, ...holdings.map(h => h.ticker)])].sort();
  const fit = useQuery({
    queryKey: ['portfolio-fit', ticker, tickers.join(','), sector],
    enabled: holdings.filter(h => h.ticker !== ticker).length > 0,
    staleTime: 30 * 60 * 1000,
    queryFn: async () => {
      const series: Record<string, CloseBar[]> = {};
      for (let i = 0; i < tickers.length; i += 30) {
        const { data, error } = await supabase.functions.invoke('ticker-returns-batch', { body: { tickers: tickers.slice(i, i + 30) } });
        if (error) throw error;
        Object.assign(series, data?.series ?? {});
      }
      return computePortfolioFit(holdings, { ticker, sector: sector ?? null }, series);
    },
  });
  return { holdings, unsized: held?.unsized ?? 0, fit: fit.data ?? null, isLoading: holdingsLoading || fit.isLoading, error: fit.error };
}
