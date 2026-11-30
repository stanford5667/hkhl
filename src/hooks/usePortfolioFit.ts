import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { computePortfolioFit, type Holding } from '@/lib/evaluation/portfolioFit';
import type { CloseBar } from '../../supabase/functions/_shared/evaluationMath';

/** Sized holdings: manual portfolio rows with a share count plus synced brokerage positions. */
export function useSizedHoldings() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['sized-holdings', user?.id],
    enabled: !!user?.id,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const [{ data: companies }, { data: synced }, ] = await Promise.all([
        supabase.from('companies').select('ticker_symbol, shares_owned, company_type').eq('user_id', user!.id).not('ticker_symbol', 'is', null),
        supabase.from('synced_positions').select('symbol, quantity').eq('user_id', user!.id),
      ]);
      const shares = new Map<string, number>();
      let unsized = 0;
      for (const c of companies ?? []) {
        if (c.company_type !== 'portfolio') continue;
        const t = String(c.ticker_symbol).toUpperCase();
        if (Number(c.shares_owned) > 0) shares.set(t, (shares.get(t) ?? 0) + Number(c.shares_owned)); else unsized++;
      }
      for (const p of synced ?? []) if (Number(p.quantity) > 0) shares.set(p.symbol.toUpperCase(), (shares.get(p.symbol.toUpperCase()) ?? 0) + Number(p.quantity));
      const tickers = [...shares.keys()].slice(0, 29);
      const { data: sectors } = tickers.length
        ? await supabase.from('asset_universe').select('ticker, sector').in('ticker', tickers)
        : { data: [] as { ticker: string; sector: string | null }[] };
      const sectorOf = new Map((sectors ?? []).map(s => [s.ticker, s.sector]));
      const holdings: Holding[] = tickers.map(t => ({ ticker: t, shares: shares.get(t)!, sector: sectorOf.get(t) ?? null }));
      return { holdings, unsized };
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
      const { data, error } = await supabase.functions.invoke('ticker-returns-batch', { body: { tickers } });
      if (error) throw error;
      const series = (data?.series ?? {}) as Record<string, CloseBar[]>;
      return computePortfolioFit(holdings, { ticker, sector: sector ?? null }, series);
    },
  });
  return { holdings, unsized: held?.unsized ?? 0, fit: fit.data ?? null, isLoading: holdingsLoading || fit.isLoading, error: fit.error };
}
