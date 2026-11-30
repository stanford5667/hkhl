import { useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';

/** Persists coach answers: Cloud for signed-in users, sessionStorage otherwise. */
export function useCoachSession(ticker: string) {
  const { user } = useAuth();
  return useCallback(async (step: number, answers: Record<string, string>, completed: boolean) => {
    if (!user) {
      sessionStorage.setItem(`coach:${ticker}`, JSON.stringify({ step, answers, completed }));
      return;
    }
    const { data: existing } = await supabase.from('coach_sessions').select('id').eq('user_id', user.id).eq('ticker', ticker)
      .is('completed_at', null).order('created_at', { ascending: false }).limit(1).maybeSingle();
    const row = { step, answers, completed_at: completed ? new Date().toISOString() : null };
    if (existing) await supabase.from('coach_sessions').update(row).eq('id', existing.id);
    else await supabase.from('coach_sessions').insert({ user_id: user.id, ticker, ...row });
  }, [user, ticker]);
}
