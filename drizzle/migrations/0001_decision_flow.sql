ALTER TABLE public.ticker_theses
  ADD COLUMN IF NOT EXISTS goal text,
  ADD COLUMN IF NOT EXISTS decision text,
  ADD COLUMN IF NOT EXISTS reasons jsonb,
  ADD COLUMN IF NOT EXISTS amount_usd numeric,
  ADD COLUMN IF NOT EXISTS drop_limit_pct numeric,
  ADD COLUMN IF NOT EXISTS price_at_decision numeric,
  ADD COLUMN IF NOT EXISTS recheck_at timestamptz;
ALTER TABLE public.ticker_theses ADD CONSTRAINT ticker_theses_goal_chk CHECK (goal IS NULL OR goal IN ('own','trade','hold','learn'));
ALTER TABLE public.ticker_theses ADD CONSTRAINT ticker_theses_decision_chk CHECK (decision IS NULL OR decision IN ('buy','watch','pass','take','keep','trim','sell'));
CREATE INDEX IF NOT EXISTS ticker_theses_user_recheck_idx ON public.ticker_theses (user_id, recheck_at);

CREATE TABLE public.user_page_preferences (
  user_id uuid PRIMARY KEY,
  stock_goal text CHECK (stock_goal IS NULL OR stock_goal IN ('own','trade','hold','learn')),
  setup_amount_usd numeric,
  drop_limit_pct numeric,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_page_preferences TO authenticated;
GRANT ALL ON public.user_page_preferences TO service_role;
ALTER TABLE public.user_page_preferences ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read own page prefs" ON public.user_page_preferences FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "Users insert own page prefs" ON public.user_page_preferences FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Users update own page prefs" ON public.user_page_preferences FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Users delete own page prefs" ON public.user_page_preferences FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

ALTER TABLE public.coach_sessions
  ADD COLUMN IF NOT EXISTS guesses jsonb,
  ADD COLUMN IF NOT EXISTS goal text;