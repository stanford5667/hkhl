CREATE TABLE public.stock_themes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scope text NOT NULL CHECK (scope IN ('company','industry')),
  theme_key text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  model text,
  generated_at timestamptz NOT NULL DEFAULT now(),
  source_ids text[] NOT NULL DEFAULT '{}',
  UNIQUE (scope, theme_key)
);
GRANT SELECT ON public.stock_themes TO anon, authenticated;
GRANT ALL ON public.stock_themes TO service_role;
ALTER TABLE public.stock_themes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read cited stock themes" ON public.stock_themes FOR SELECT TO anon, authenticated USING (true);