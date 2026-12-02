CREATE TABLE public.data_reports (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid,
 ticker text NOT NULL,
 answer_id text NOT NULL,
 value_shown text NOT NULL,
 note text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT INSERT, SELECT ON public.data_reports TO authenticated;
GRANT ALL ON public.data_reports TO service_role;
ALTER TABLE public.data_reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY "People submit their own number reports" ON public.data_reports FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Administrators read number reports" ON public.data_reports FOR SELECT TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')));
CREATE INDEX data_reports_user_created_idx ON public.data_reports(user_id, created_at DESC);
ALTER TABLE public.earnings_calendar ADD COLUMN IF NOT EXISTS data_source text, ADD COLUMN IF NOT EXISTS source_fetched_at timestamptz, ADD COLUMN IF NOT EXISTS date_confirmed boolean;
