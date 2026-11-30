CREATE TABLE public.ticker_theses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  ticker text NOT NULL,
  bull_case text,
  bear_case text,
  sell_condition text,
  target_type text NOT NULL DEFAULT 'watchlist' CHECK (target_type IN ('watchlist','portfolio')),
  watchlist_id uuid,
  company_id uuid,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ticker_theses_user_ticker_idx ON public.ticker_theses (user_id, ticker, created_at DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ticker_theses TO authenticated;
GRANT ALL ON public.ticker_theses TO service_role;
ALTER TABLE public.ticker_theses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners read theses" ON public.ticker_theses FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "Owners insert theses" ON public.ticker_theses FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Owners update theses" ON public.ticker_theses FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Owners delete theses" ON public.ticker_theses FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);
CREATE TRIGGER ticker_theses_updated_at BEFORE UPDATE ON public.ticker_theses FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TABLE public.sector_peer_stats (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sector text NOT NULL,
  metric text NOT NULL,
  peer_count integer NOT NULL DEFAULT 0,
  sorted_values jsonb NOT NULL DEFAULT '[]'::jsonb,
  as_of timestamptz NOT NULL DEFAULT now(),
  UNIQUE (sector, metric)
);
GRANT SELECT ON public.sector_peer_stats TO anon, authenticated;
GRANT ALL ON public.sector_peer_stats TO service_role;
ALTER TABLE public.sector_peer_stats ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone reads peer stats" ON public.sector_peer_stats FOR SELECT TO anon, authenticated USING (true);

CREATE TABLE public.coach_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  ticker text NOT NULL,
  step integer NOT NULL DEFAULT 0,
  answers jsonb NOT NULL DEFAULT '{}'::jsonb,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX coach_sessions_user_ticker_idx ON public.coach_sessions (user_id, ticker, created_at DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.coach_sessions TO authenticated;
GRANT ALL ON public.coach_sessions TO service_role;
ALTER TABLE public.coach_sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners read coach sessions" ON public.coach_sessions FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "Owners insert coach sessions" ON public.coach_sessions FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Owners update coach sessions" ON public.coach_sessions FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Owners delete coach sessions" ON public.coach_sessions FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);
CREATE TRIGGER coach_sessions_updated_at BEFORE UPDATE ON public.coach_sessions FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();