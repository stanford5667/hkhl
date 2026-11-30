import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';

export interface ThesisInput {
  bull_case: string;
  bear_case: string;
  sell_condition: string;
  target_type: 'watchlist' | 'portfolio';
  watchlist_id?: string | null;
  company_id?: string | null;
}

export function useTickerThesis(ticker: string) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const key = ['ticker-thesis', user?.id, ticker];
  const query = useQuery({
    queryKey: key,
    enabled: !!user?.id,
    queryFn: async () => {
      const { data, error } = await supabase.from('ticker_theses').select('*').eq('user_id', user!.id).eq('ticker', ticker)
        .order('created_at', { ascending: false }).limit(1).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const save = useMutation({
    mutationFn: async (input: ThesisInput) => {
      if (!user) throw new Error('Sign in to save a thesis');
      const clean = (s: string) => s.trim() || null;
      const { data, error } = await supabase.from('ticker_theses').insert({
        user_id: user.id, ticker, bull_case: clean(input.bull_case), bear_case: clean(input.bear_case), sell_condition: clean(input.sell_condition),
        target_type: input.target_type, watchlist_id: input.watchlist_id ?? null, company_id: input.company_id ?? null,
      }).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: key }),
  });
  return { thesis: query.data ?? null, isLoading: query.isLoading, save };
}
