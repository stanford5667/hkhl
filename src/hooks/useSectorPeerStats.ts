import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { PeerStatsResponse } from '@/lib/evaluation/types';

export function useSectorPeerStats(ticker: string | undefined) {
  return useQuery({
    queryKey: ['sector-peer-stats', ticker],
    enabled: !!ticker,
    staleTime: 6 * 3600 * 1000,
    retry: 1,
    queryFn: async (): Promise<PeerStatsResponse> => {
      const { data, error } = await supabase.functions.invoke('sector-peer-stats', { body: { ticker } });
      if (error) throw error;
      return data as PeerStatsResponse;
    },
  });
}
