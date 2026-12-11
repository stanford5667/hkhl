import { useCallback, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { DEFAULT_CHART_SETTINGS, sanitizeSettings, type ChartSettings } from '@/lib/chart/settings';

const LOCAL = 'stock-chart-settings';

/** Serialized preference-only writes: never alter the user's goal, account or reading level. */
export function useChartSettings() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const pending = useRef<Promise<void>>(Promise.resolve());
  const key = ['chart-settings', user?.id ?? 'guest'];
  const q = useQuery({
    queryKey: key, staleTime: Infinity,
    queryFn: async () => {
      if (!user) { try { return sanitizeSettings(JSON.parse(localStorage.getItem(LOCAL) ?? 'null')); } catch { return DEFAULT_CHART_SETTINGS; } }
      const { data, error } = await supabase.from('user_page_preferences').select('chart_settings').eq('user_id', user.id).maybeSingle();
      if (error) throw error;
      return data?.chart_settings ? sanitizeSettings(data.chart_settings) : DEFAULT_CHART_SETTINGS;
    },
  });
  const save = useCallback((value: ChartSettings) => {
    const next = sanitizeSettings(value);
    qc.setQueryData(['chart-settings', user?.id ?? 'guest'], next);
    if (!user) { localStorage.setItem(LOCAL, JSON.stringify(next)); return; }
    const uid = user.id;
    pending.current = pending.current.catch(() => {}).then(async () => {
      const { error } = await supabase.from('user_page_preferences').upsert({ user_id: uid, chart_settings: next as never, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
      if (error) toast.error("Chart settings couldn't be saved. Try again.");
    });
  }, [user, qc]);
  return { settings: q.data ?? DEFAULT_CHART_SETTINGS, ready: !q.isLoading && !q.isError, save };
}
