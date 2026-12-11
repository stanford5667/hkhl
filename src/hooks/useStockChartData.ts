import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import type { MinuteIn } from '@/lib/chart/bars';

const iso = (d: Date) => d.toISOString().slice(0, 10);

async function aggs(ticker: string, startDate: string, endDate: string, timespan: 'minute' | 'day') {
  const { data, error } = await supabase.functions.invoke('polygon-aggs', { body: { ticker, startDate, endDate, timespan } });
  if (error || !data?.ok) throw new Error(data?.error ?? error?.message ?? 'Prices unavailable');
  const rows = (data.results ?? []) as MinuteIn[];
  return [...new Map(rows.filter(b => [b.t, b.o, b.h, b.l, b.c].every(Number.isFinite) && b.l > 0 && b.h >= b.l).map(b => [b.t, b])).values()].sort((a, b) => a.t - b.t);
}

/** Minute bars for the last ~8 calendar days (enough for 5 sessions). Null result = not available. */
export function useIntradayBars(ticker: string, enabled: boolean) {
  return useQuery({
    queryKey: ['chart-intraday', ticker], enabled, staleTime: 60_000, retry: 0,
    queryFn: async () => { const end = new Date(), start = new Date(end.getTime() - 9 * 86400_000); return aggs(ticker, iso(start), iso(end), 'minute'); },
  });
}

/** Daily closes for comparison symbols (real Polygon closes only; failures are reported, never filled in). */
export function useCompareBars(symbols: string[], from: string | undefined, to: string | undefined, minute: boolean) {
  return useQuery({
    queryKey: ['chart-compare', symbols.join(','), from, to, minute], enabled: symbols.length > 0 && !!from && !!to, staleTime: 5 * 60_000, retry: 0,
    queryFn: async () => Object.fromEntries(await Promise.all(symbols.map(async s => {
      try { return [s, await aggs(s, from ?? '', to ?? '', minute ? 'minute' : 'day')] as const; } catch { return [s, null] as const; }
    }))) as Record<string, MinuteIn[] | null>,
  });
}

export interface ChartEvent { kind: 'earnings' | 'dividend' | 'split' | 'decision' | 'alert'; date: string; text: string; source: string }

/** Event markers from stored data: earnings dates, Polygon dividends/splits, and the user's own decisions and triggered alerts. */
export function useChartEvents(ticker: string, enabled: boolean) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['chart-events', ticker, user?.id], enabled, staleTime: 30 * 60_000,
    queryFn: async () => {
      const today = iso(new Date());
      const [earn, actions, theses, alerts] = await Promise.all([
        supabase.from('earnings_calendar').select('report_date').eq('symbol', ticker).lte('report_date', today).order('report_date', { ascending: false }).limit(40),
        supabase.functions.invoke('stock-corporate-actions', { body: { ticker } }).catch(() => ({ data: null })),
        user ? supabase.from('ticker_theses').select('decision, created_at, goal').eq('user_id', user.id).eq('ticker', ticker).not('decision', 'is', null).order('created_at') : Promise.resolve({ data: [] as { decision: string | null; created_at: string; goal: string | null }[] }),
        user ? supabase.from('price_alerts').select('kind, price, triggered_at, trigger_close').eq('user_id', user.id).eq('ticker', ticker).eq('status', 'triggered') : Promise.resolve({ data: [] as { kind: string; price: number | null; triggered_at: string | null; trigger_close: number | null }[] }),
      ]);
      const ev: ChartEvent[] = [];
      for (const e of earn.data ?? []) ev.push({ kind: 'earnings', date: e.report_date, text: 'Earnings report', source: 'Earnings calendar' });
      const a = (actions as { data: { dividends?: { date: string; amount: number | null }[]; splits?: { date: string; from: number | null; to: number | null }[] } | null }).data;
      for (const d of a?.dividends ?? []) ev.push({ kind: 'dividend', date: d.date, text: `Dividend${d.amount != null ? ` $${d.amount.toFixed(4).replace(/0+$/, '').replace(/\.$/, '')} per share` : ''} (ex-date)`, source: 'Polygon.io' });
      for (const s of a?.splits ?? []) ev.push({ kind: 'split', date: s.date, text: `Split${s.to && s.from ? ` ${s.to}-for-${s.from}` : ''}`, source: 'Polygon.io' });
      for (const t of theses.data ?? []) ev.push({ kind: 'decision', date: t.created_at.slice(0, 10), text: `You saved "${t.decision}"${t.goal ? ` (${t.goal})` : ''}`, source: 'Your saved decisions' });
      for (const al of alerts.data ?? []) if (al.triggered_at) ev.push({ kind: 'alert', date: al.triggered_at.slice(0, 10), text: `Alert ${al.kind.replace('_', ' ')}${al.price != null ? ` at $${Number(al.price).toFixed(2)}` : ''} triggered${al.trigger_close != null ? ` · close $${Number(al.trigger_close).toFixed(2)}` : ''}`, source: 'Your alerts' });
      return { events: ev, actionsAvailable: !!a && (a as { available?: boolean }).available !== false };
    },
  });
}

/** Most-traded other stock in the same industry, from the local asset universe. */
export function useClosestPeer(ticker: string) {
  return useQuery({
    queryKey: ['chart-peer', ticker], staleTime: 24 * 3600_000,
    queryFn: async () => {
      const { data: me } = await supabase.from('asset_universe').select('industry, sector').eq('ticker', ticker).maybeSingle();
      const field = me?.industry ? 'industry' : null;
      if (!field) return null;
      const { data } = await supabase.from('asset_universe').select('ticker').eq(field, (me as Record<string, string>)[field]).eq('asset_type', 'CS').eq('is_active', true).neq('ticker', ticker).order('avg_daily_dollar_volume', { ascending: false, nullsFirst: false }).limit(1);
      return data?.[0]?.ticker ?? null;
    },
  });
}

/** Creates a one-off "Alert me at $X" price alert (checked after each close like other alerts). */
export function useCreatePriceAlert() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return async (ticker: string, price: number) => {
    if (!user) return { needsAuth: true as const };
    if (!Number.isFinite(price) || price <= 0) return { error: 'Enter a positive price' };
    const { error } = await supabase.from('price_alerts').insert({ user_id: user.id, ticker, kind: 'price_level', price });
    if (!error) qc.invalidateQueries({ queryKey: ['price-alerts'] });
    return { error: error?.message ?? null };
  };
}
