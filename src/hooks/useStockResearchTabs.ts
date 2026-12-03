import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useSizedHoldings } from '@/hooks/usePortfolioFit';
import type { CloseBar } from '../../supabase/functions/_shared/evaluationMath';
import type { RatePoint } from '@/lib/decision/portfolioImpact';

export interface BusinessYear { end: string; fy: number; accn: string | null; filed: string | null; inputs: Record<string, number | null>; concepts: Record<string, string | null>; values: Record<string, number | null> }
export interface Filing { form: string; accn: string; filed: string; period: string; url: string }
export interface BusinessData { available: boolean; reason?: string; name: string | null; industry: string | null; years: BusinessYear[]; peer: Record<string, { median: number | null; count: number }>;
  peerCount: number; peerYear: number | null; filings: { tenK: Filing | null; tenQ: Filing | null }; methodVersion: string; source: string; fetchedAt: string }

export function useStockBusiness(ticker: string, enabled = true) {
  return useQuery({ queryKey: ['stock-business', ticker], enabled, staleTime: 6 * 3600e3, queryFn: async () => {
    const { data, error } = await supabase.functions.invoke('stock-business', { body: { ticker } });
    if (error) throw error; return data as BusinessData;
  } });
}

export interface ThemeEvidence { source_type: string; title: string; url: string; date: string; quote: string }
export interface StockTheme { title: string; direction: 'tailwind' | 'headwind' | 'mixed'; what: string; watch_for: string; keyword: string; evidence: ThemeEvidence[]; mentions: number; mentionsIn: string; stories: number }
export interface ThemesData { ticker: string; industry: string | null; themes: StockTheme[] | null; industryThemes: StockTheme[] | null; evidence: (Omit<ThemeEvidence, 'quote'> & { id: string; scope: string })[];
  sourcesUsed: { filings: number; news: number }; model?: string; generatedAt?: string; reason?: string; rejected?: { title: string; reason: string }[] }

export function useStockThemes(ticker: string, enabled = true) {
  const { user } = useAuth();
  return useQuery({ queryKey: ['stock-themes', ticker, !!user], enabled, staleTime: 3600e3, retry: false, queryFn: async () => {
    const { data, error } = await supabase.functions.invoke('stock-themes', { body: { ticker } });
    if (error) throw error; return data as ThemesData;
  } });
}

/** Holdings with sector + industry, plus up to 3 years of closes for holdings, the candidate and SPY. */
export function useImpactData(ticker: string, enabled = true, extraTickers: string[] = []) {
  const held = useSizedHoldings();
  const holdings = held.data?.holdings ?? [];
  const tickers = [...new Set([ticker, 'SPY', ...holdings.map(h => h.ticker), ...extraTickers])].sort();
  const q = useQuery({ queryKey: ['impact-data', tickers.join(',')], enabled: enabled && (holdings.length > 0 || extraTickers.length > 0), staleTime: 30 * 60e3, queryFn: async () => {
    const [{ data, error }, { data: inds }] = await Promise.all([
      (async () => {
        const series: Record<string, CloseBar[]> = {};
        let riskFree: RatePoint[] | null = null;
        for (let i = 0; i < tickers.length; i += 30) {
          const result = await supabase.functions.invoke('ticker-returns-batch', { body: { tickers: tickers.slice(i, i + 30), years: 3, riskFree: i === 0 } });
          if (result.error) throw result.error;
          Object.assign(series, result.data?.series ?? {});
          if (result.data?.riskFree) riskFree = result.data.riskFree;
        }
        return { data: { series, riskFree }, error: null };
      })(),
      supabase.from('asset_universe').select('ticker, sector, industry').in('ticker', tickers),
    ]);
    if (error) throw error;
    return { series: (data?.series ?? {}) as Record<string, CloseBar[]>, riskFree: (data?.riskFree ?? null) as RatePoint[] | null,
      meta: new Map((inds ?? []).map(r => [r.ticker, { sector: r.sector, industry: r.industry }])), fetchedAt: new Date().toISOString() };
  } });
  return { holdings, holdingsLoading: held.isLoading, ...q };
}
