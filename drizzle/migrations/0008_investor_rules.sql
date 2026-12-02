CREATE TABLE public.investor_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  rule_key text NOT NULL,
  scope text NOT NULL CHECK (scope IN ('shared','core','trading')),
  enabled boolean NOT NULL DEFAULT true,
  threshold jsonb NOT NULL DEFAULT '{}'::jsonb,
  kind text NOT NULL CHECK (kind IN ('gate','size','monitor','process')),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, rule_key)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.investor_rules TO authenticated;
GRANT ALL ON public.investor_rules TO service_role;
ALTER TABLE public.investor_rules ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners read rules" ON public.investor_rules FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "Owners add rules" ON public.investor_rules FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Owners change rules" ON public.investor_rules FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Owners remove rules" ON public.investor_rules FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

ALTER TABLE public.user_page_preferences
  ADD COLUMN rules_preset text CHECK (rules_preset IN ('conservative','balanced','growth','custom')),
  ADD COLUMN trading_part_pct numeric NOT NULL DEFAULT 20 CHECK (trading_part_pct >= 0 AND trading_part_pct <= 30),
  ADD COLUMN cash_usd numeric CHECK (cash_usd >= 0);

ALTER TABLE public.user_notifications ADD COLUMN dedupe_key text;
CREATE UNIQUE INDEX user_notifications_dedupe_idx ON public.user_notifications (user_id, dedupe_key) WHERE dedupe_key IS NOT NULL;