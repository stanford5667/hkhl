import { useCallback, useEffect, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { RULES, PRESET_TRADING_PCT, presetFromProfile, presetSettings, seedSettings, type Preset, type Settings } from '@/lib/rules/catalog';

export interface RulesState { preset: Preset | 'custom'; settings: Settings; tradingPct: number; cash: number | null; updatedAt: string | null; seeded: boolean }
const GUEST_KEY = 'investor-rules-guest';
const toRows = (userId: string, s: Settings) => RULES.map(r => ({ user_id: userId, rule_key: r.key, scope: r.scope, kind: r.kind, enabled: s[r.key]?.enabled ?? r.defaultOn,
  threshold: r.unit === 'range' ? { min: s[r.key]?.min ?? null, max: s[r.key]?.max ?? null } : { value: s[r.key]?.value ?? null }, updated_at: new Date().toISOString() }));

/** Investor rules: owner rows in investor_rules plus preset/trading part/cash on page preferences. First load seeds from the questionnaire and phase-2 trade rules. */
export function useInvestorRules() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const key = ['investor-rules', user?.id];
  const q = useQuery({
    queryKey: key, staleTime: Infinity,
    queryFn: async (): Promise<RulesState> => {
      if (!user) {
        const raw = sessionStorage.getItem(GUEST_KEY);
        return raw ? JSON.parse(raw) : { preset: 'balanced', settings: presetSettings('balanced'), tradingPct: 20, cash: null, updatedAt: null, seeded: false };
      }
      const [{ data: rows, error }, { data: prefs }, { data: plan }, { data: elite }] = await Promise.all([
        supabase.from('investor_rules').select('rule_key, enabled, threshold, updated_at').eq('user_id', user.id),
        supabase.from('user_page_preferences').select('rules_preset, trading_part_pct, cash_usd, risk_per_trade_pct, max_position_pct, hold_days, rule_with_trend, rule_no_earnings_in_hold, trade_rules_updated_at').eq('user_id', user.id).maybeSingle(),
        supabase.from('investment_plans').select('risk_profile').eq('user_id', user.id).order('created_at', { ascending: false }).limit(1).maybeSingle(),
        supabase.from('elite_client_profiles').select('max_drawdown_tolerance').eq('user_id', user.id).maybeSingle(),
      ]);
      if (error) throw error;
      const cash = prefs?.cash_usd == null ? null : Number(prefs.cash_usd);
      if (!rows?.length) {
        const start = presetFromProfile(plan?.risk_profile, elite?.max_drawdown_tolerance == null ? null : Number(elite.max_drawdown_tolerance));
        const seeded = seedSettings(start, prefs ?? {});
        return { preset: seeded.preset, settings: seeded.settings, tradingPct: prefs?.trading_part_pct != null && prefs?.rules_preset ? Number(prefs.trading_part_pct) : PRESET_TRADING_PCT[start], cash, updatedAt: null, seeded: true };
      }
      const settings = presetSettings('balanced');
      for (const r of rows) {
        const t = (r.threshold ?? {}) as { value?: number | null; min?: number | null; max?: number | null };
        settings[r.rule_key] = { enabled: r.enabled, value: t.value ?? null, ...(t.min != null ? { min: t.min } : {}), ...(t.max != null ? { max: t.max } : {}) };
      }
      return { preset: (prefs?.rules_preset as RulesState['preset']) ?? 'custom', settings, tradingPct: Number(prefs?.trading_part_pct ?? 20), cash, updatedAt: rows.map(r => r.updated_at).sort().pop() ?? null, seeded: false };
    },
  });
  // Saves run one after another so a slow first-load seed can never land after a later edit.
  const chain = useRef<Promise<unknown>>(Promise.resolve());
  const save = useCallback((next: Omit<RulesState, 'updatedAt' | 'seeded'>) => {
    qc.setQueryData(key, { ...next, updatedAt: new Date().toISOString(), seeded: false });
    const run = chain.current.catch(() => undefined).then(() => write(next));
    chain.current = run;
    return run;
  }, [qc, user]); // eslint-disable-line react-hooks/exhaustive-deps
  const write = async (next: Omit<RulesState, 'updatedAt' | 'seeded'>) => {
    const state = { ...next, updatedAt: new Date().toISOString(), seeded: false };
    if (!user) { sessionStorage.setItem(GUEST_KEY, JSON.stringify(state)); return; }
    const { error } = await supabase.from('investor_rules').upsert(toRows(user.id, next.settings), { onConflict: 'user_id,rule_key' });
    if (error) throw error;
    const { error: e2 } = await supabase.from('user_page_preferences').upsert({ user_id: user.id, rules_preset: next.preset, trading_part_pct: next.tradingPct, cash_usd: next.cash, updated_at: new Date().toISOString() });
    if (e2) throw e2;
  };
  // Persist the first-load seed once so later edits and the daily monitor read the same rules.
  const seededOnce = useRef(false);
  useEffect(() => {
    if (user && q.data?.seeded && !seededOnce.current) { seededOnce.current = true; void save(q.data).catch(() => { seededOnce.current = false; }); }
  }, [user, q.data, save]);
  return { ...q, rules: q.data ?? null, save };
}
