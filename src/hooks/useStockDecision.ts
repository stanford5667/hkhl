import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useSizedHoldings } from '@/hooks/usePortfolioFit';
import { chooseDefaultGoal, dropLimitFromQuestionnaire, isGoal, recheckDate, type Goal } from '@/lib/decision/goals';
import { DEFAULT_TRADE_RULES, type TradePrices, type TradeRules } from '@/lib/decision/tradePlan';

const GUEST_KEY = 'stock-page-prefs';
interface Prefs { stock_goal: Goal | null; setup_amount_usd: number | null; drop_limit_pct: number | null; account_size_usd?: number | null; updated_at?: string | null; risk_per_trade_pct?: number | null; max_position_pct?: number | null; hold_days?: number | null; rule_with_trend?: boolean | null; rule_no_earnings_in_hold?: boolean | null; trade_rules_updated_at?: string | null }

/** Saved goal and setup values: Cloud for signed-in users, sessionStorage for guests. Prefills the drop limit from the questionnaire. */
export function usePagePreferences() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const key = ['page-prefs', user?.id];
  const q = useQuery({
    queryKey: key,
    staleTime: Infinity,
    queryFn: async () => {
      if (!user) {
        const raw = sessionStorage.getItem(GUEST_KEY);
        return { prefs: (raw ? JSON.parse(raw) : { stock_goal: null, setup_amount_usd: null, drop_limit_pct: null }) as Prefs, horizon: null, tolerance: null };
      }
      const [{ data: prefs }, { data: elite }] = await Promise.all([
        supabase.from('user_page_preferences').select('stock_goal, setup_amount_usd, drop_limit_pct, account_size_usd, updated_at, risk_per_trade_pct, max_position_pct, hold_days, rule_with_trend, rule_no_earnings_in_hold, trade_rules_updated_at').eq('user_id', user.id).maybeSingle(),
        supabase.from('elite_client_profiles').select('time_horizon, max_drawdown_tolerance').eq('user_id', user.id).maybeSingle(),
      ]);
      return {
        prefs: { ...prefs, stock_goal: isGoal(prefs?.stock_goal) ? prefs?.stock_goal ?? null : null, setup_amount_usd: prefs?.setup_amount_usd ?? null, drop_limit_pct: prefs?.drop_limit_pct ?? null } as Prefs,
        horizon: elite?.time_horizon ?? null, tolerance: elite?.max_drawdown_tolerance ?? null,
      };
    },
  });
  const save = useCallback(async (patch: Partial<Prefs>) => {
    const next = { ...(q.data?.prefs ?? { stock_goal: null, setup_amount_usd: null, drop_limit_pct: null }), ...patch, updated_at: new Date().toISOString() };
    qc.setQueryData(key, { ...(q.data ?? { horizon: null, tolerance: null }), prefs: next });
    if (!user) { sessionStorage.setItem(GUEST_KEY, JSON.stringify(next)); return; }
    const { error } = await supabase.from('user_page_preferences').upsert({ user_id: user.id, ...next, updated_at: new Date().toISOString() });
    if (error) throw error;
  }, [q.data, qc, user]); // eslint-disable-line react-hooks/exhaustive-deps
  const prefs = q.data?.prefs;
  return {
    isLoading: q.isLoading,
    savedGoal: prefs?.stock_goal ?? null,
    horizon: q.data?.horizon ?? null,
    amount: prefs?.setup_amount_usd ?? 1000,
    limit: prefs?.drop_limit_pct ?? dropLimitFromQuestionnaire(q.data?.tolerance),
    accountSize: prefs?.account_size_usd ?? null,
    updatedAt: prefs?.updated_at ?? null,
    amountDefault: prefs?.setup_amount_usd == null,
    limitDefault: prefs?.drop_limit_pct == null && q.data?.tolerance == null,
    tradeRules: { riskPct: prefs?.risk_per_trade_pct ?? DEFAULT_TRADE_RULES.riskPct, maxPositionPct: prefs?.max_position_pct ?? DEFAULT_TRADE_RULES.maxPositionPct, holdDays: prefs?.hold_days ?? DEFAULT_TRADE_RULES.holdDays, withTrend: prefs?.rule_with_trend ?? true, noEarnings: prefs?.rule_no_earnings_in_hold ?? true, updatedAt: prefs?.trade_rules_updated_at ?? null } as TradeRules,
    save,
  };
}

/** The holding row for this ticker, when the user owns it. */
export function useHolding(ticker: string) {
  const { user } = useAuth();
  const sized = useSizedHoldings();
  const row = useQuery({
    queryKey: ['holding-row', user?.id, ticker],
    enabled: !!user?.id,
    queryFn: async () => {
      if (!user) return null;
      const { data } = await supabase.from('companies').select('shares_owned, cost_basis, created_at, company_type').eq('user_id', user.id).eq('ticker_symbol', ticker).eq('company_type', 'portfolio').limit(1).maybeSingle();
      return data;
    },
  });
  const sizedShares = sized.data?.holdings.find(h => h.ticker === ticker)?.shares ?? 0;
  const shares = Number(row.data?.shares_owned ?? 0) || sizedShares;
  const holds = !!row.data || sizedShares > 0;
  return {
    isLoading: !!user && (row.isLoading || sized.isLoading),
    holds,
    holding: holds ? { shares, costPerShare: row.data?.cost_basis && shares ? Number(row.data.cost_basis) / shares : null, since: row.data?.created_at?.slice(0, 10) ?? null } : null,
    sized: sized.data?.holdings ?? [],
  };
}

/** Goal lives in the URL (?goal=) so the header switch and the flow share it; defaults follow chooseDefaultGoal. */
export function useStockGoal(ticker: string) {
  const [params, setParams] = useSearchParams();
  const prefs = usePagePreferences();
  const { holds, isLoading } = useHolding(ticker);
  const fromUrl = params.get('goal');
  const urlGoal = isGoal(fromUrl) && (fromUrl !== 'hold' || holds) ? fromUrl : null;
  const goal: Goal = urlGoal ?? chooseDefaultGoal({ saved: prefs.savedGoal, holdsTicker: holds, horizon: prefs.horizon });
  const setGoal = useCallback((g: Goal) => {
    setParams(p => { const n = new URLSearchParams(p); n.set('goal', g); return n; }, { replace: true });
    void prefs.save({ stock_goal: g });
  }, [setParams, prefs]);
  return { goal, setGoal, holds, ready: !prefs.isLoading && !isLoading };
}

export function useNextEarnings(ticker: string) {
  return useQuery({
    queryKey: ['next-earnings', ticker],
    staleTime: 6 * 3600 * 1000,
    queryFn: async () => {
      const today = new Date().toISOString().slice(0, 10);
      const { data } = await supabase.from('earnings_calendar').select('report_date, data_source, source_fetched_at, date_confirmed, updated_at').eq('symbol', ticker).gte('report_date', today).order('report_date').limit(1).maybeSingle();
      return data ?? null;
    },
  });
}

export function useLatestDecision(ticker: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['ticker-thesis', user?.id, ticker],
    enabled: !!user?.id,
    queryFn: async () => {
      if (!user) return null;
      const { data, error } = await supabase.from('ticker_theses').select('*').eq('user_id', user.id).eq('ticker', ticker).order('created_at', { ascending: false }).limit(1).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

export interface DecisionInput {
  goal: Goal; decision: string; reasons: { id: string; question: string; short: string; status: string; reviewed: boolean }[];
  amount: number; limit: number; price: number | null; nextEarnings: string | null;
  notes?: { bull_case: string; bear_case: string; sell_condition: string };
  tradePlan?: TradePrices & { shares: number | null };
  withTrend?: boolean | null;
}

export function useSaveDecision(ticker: string) {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (i: DecisionInput) => {
      if (!user) throw new Error('Sign in to save your decision');
      const clean = (s?: string) => s?.trim() || null;
      const { data, error } = await supabase.from('ticker_theses').insert({
        user_id: user.id, ticker, goal: i.goal, decision: i.decision, reasons: i.reasons, amount_usd: i.amount, drop_limit_pct: i.limit,
        price_at_decision: i.price, recheck_at: recheckDate(i.nextEarnings),
        target_type: i.goal === 'hold' || i.decision === 'buy' || i.decision === 'take' ? 'portfolio' : 'watchlist',
        bull_case: clean(i.notes?.bull_case), bear_case: clean(i.notes?.bear_case), sell_condition: clean(i.notes?.sell_condition),
        ...(i.goal === 'trade' && i.tradePlan ? { trade_entry: i.tradePlan.entry, trade_stop: i.tradePlan.stop, trade_target: i.tradePlan.target, trade_shares: i.tradePlan.shares, trade_with_trend: i.withTrend ?? null } : {}),
      }).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: async () => { await Promise.all([qc.invalidateQueries({ queryKey: ['ticker-thesis', user?.id, ticker] }), qc.invalidateQueries({ queryKey: ['price-alerts', user?.id, ticker] }), qc.invalidateQueries({ queryKey: ['trade-journal', user?.id] })]); },
  });
}

/** Stores Just-learning guesses with coach progress (Cloud when signed in). */
export function useSaveGuesses(ticker: string) {
  const { user } = useAuth();
  const [rowId, setRowId] = useState<string | null>(null);
  useEffect(() => setRowId(null), [ticker, user?.id]);
  return useCallback(async (guesses: Record<string, number>, step: number) => {
    if (!user) { sessionStorage.setItem(`coach-guesses:${ticker}`, JSON.stringify(guesses)); return; }
    if (rowId) { await supabase.from('coach_sessions').update({ guesses, step }).eq('id', rowId); return; }
    const { data } = await supabase.from('coach_sessions').insert({ user_id: user.id, ticker, goal: 'learn', guesses, step, answers: {} }).select('id').single();
    if (data) setRowId(data.id);
  }, [user, ticker, rowId]);
}
