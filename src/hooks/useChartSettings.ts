import { useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { DEFAULT_CHART_SETTINGS, sanitizeSettings, type ChartSettings } from '@/lib/chart/settings';

const LOCAL = 'stock-chart-settings';

/** Chart settings shared across stocks: signed-in users in their preferences row, guests in this browser only. */
export function useChartSettings() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const key = ['chart-settings', user?.id ?? 'guest'];
  const q = useQuery({
    queryKey: key, staleTime: Infinity,
    queryFn: async () => {
      if (!user) { try { return sanitizeSettings(JSON.parse(localStorage.getItem(LOCAL) ?? 'null')); } catch { return DEFAULT_CHART_SETTINGS; } }
      const { data } = await supabase.from('user_page_preferences').select('chart_settings').eq('user_id', user.id).maybeSingle();
      return data?.chart_settings ? sanitizeSettings(data.chart_settings) : DEFAULT_CHART_SETTINGS;
    },
  });
  const save = useCallback((next: ChartSettings) => {
    qc.setQueryData(key, next);
    if (!user) { localStorage.setItem(LOCAL, JSON.stringify(next)); return; }
    void supabase.from('user_page_preferences').upsert({ user_id: user.id, chart_settings: next as never, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, qc]);
  return { settings: q.data ?? DEFAULT_CHART_SETTINGS, ready: !q.isLoading, save };
}
