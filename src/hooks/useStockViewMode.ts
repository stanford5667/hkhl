import { useCallback, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

export type StockViewMode = 'simple' | 'detailed';
const LOCAL = 'stock-view-mode';
export function useStockViewMode() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const pending = useRef<Promise<void>>(Promise.resolve());
  const key = ['stock-view-mode', user?.id ?? 'guest'];
  const q = useQuery({ queryKey: key, staleTime: Infinity, queryFn: async (): Promise<StockViewMode> => {
    if (!user) { try { return localStorage.getItem(LOCAL) === 'detailed' ? 'detailed' : 'simple'; } catch { return 'simple'; } }
    const { data, error } = await supabase.from('user_page_preferences').select('stock_view_mode').eq('user_id', user.id).maybeSingle();
    if (error) throw error;
    return data?.stock_view_mode === 'detailed' ? 'detailed' : 'simple';
  } });
  const setMode = useCallback((mode: StockViewMode) => {
    qc.setQueryData(['stock-view-mode', user?.id ?? 'guest'], mode);
    if (!user) { try { localStorage.setItem(LOCAL, mode); } catch { toast.error('Your display choice could not be saved on this device.'); } return; }
    const uid = user.id;
    pending.current = pending.current.catch(() => {}).then(async () => {
      const { error } = await supabase.from('user_page_preferences').upsert({ user_id: uid, stock_view_mode: mode, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
      if (error) toast.error('Your display choice could not be saved. Please try again.');
    });
  }, [user, qc]);
  return { mode: q.data ?? 'simple', setMode };
}