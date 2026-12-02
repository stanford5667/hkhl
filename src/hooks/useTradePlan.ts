import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { validPrices, type TradePrices } from '@/lib/decision/tradePlan';
import { toast } from 'sonner';
export function useTradePlan(ticker: string, enabled: boolean) {
  const { user } = useAuth(), qc = useQueryClient();
  const key = ['trade-plan', user?.id, ticker];
  const q = useQuery({ queryKey: key, enabled: enabled && !!user, queryFn: async () => {
    if (!user) return null;
    const { data, error } = await supabase.from('trade_plans').select('entry, stop, target, updated_at').eq('user_id', user.id).eq('ticker', ticker).maybeSingle();
    if (error) throw error; return data;
  } });
  const [local, setLocal] = useState<(TradePrices & { updated_at: string }) | null>(null);
  const [saving, setSaving] = useState(false);
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flush = useRef<(() => void) | null>(null);
  const chain = useRef(Promise.resolve());
  useEffect(() => { setLocal(null); return () => { if (pending.current) clearTimeout(pending.current); flush.current?.(); flush.current = null; }; }, [ticker, user?.id]);
  const change = (prices: TradePrices) => {
    if (!validPrices(prices)) return;
    const next = { ...prices, updated_at: new Date().toISOString() }; setLocal(next);
    if (!user) return;
    setSaving(true);
    if (pending.current) clearTimeout(pending.current);
    const persist = () => {
      flush.current = null;
      chain.current = chain.current.then(async () => {
        const { error } = await supabase.from('trade_plans').upsert({ ...next, user_id: user.id, ticker }, { onConflict: 'user_id,ticker' });
        if (error) { toast.error('Your plan could not be saved. Change a price to retry.'); return; }
        qc.setQueryData(key, next);
      }).catch(() => { toast.error('Your plan could not be saved.'); }).finally(() => setSaving(false));
    };
    flush.current = persist;
    pending.current = setTimeout(persist, 500);
  };
  return { edited: local ?? q.data ?? null, loading: enabled && !!user && q.isLoading, error: q.isError, saving, change };
}
