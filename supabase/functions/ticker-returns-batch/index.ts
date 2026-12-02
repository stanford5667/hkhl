import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { z } from 'npm:zod@3';
import { fetchDailyCloses, mapLimit } from '../_shared/polygonBars.ts';

const Body = z.object({ tickers: z.array(z.string().regex(/^[A-Z0-9.\-:]{1,15}$/)).min(1).max(30), years: z.number().int().min(1).max(3).optional(), riskFree: z.boolean().optional() });
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const auth = req.headers.get('Authorization');
  if (!auth?.startsWith('Bearer ')) return json({ error: 'Unauthorized' }, 401);
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } });
  const { data: claims, error } = await sb.auth.getClaims(auth.slice(7));
  if (error || !claims?.claims?.sub) return json({ error: 'Unauthorized' }, 401);

  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
  const apiKey = Deno.env.get('POLYGON_API_KEY');
  if (!apiKey) return json({ error: 'Price data unavailable' }, 503);

  const to = new Date();
  const from = new Date(to); from.setUTCFullYear(from.getUTCFullYear() - (parsed.data.years ?? 1));
  const tickers = [...new Set(parsed.data.tickers)];
  const results = await mapLimit(tickers, 8, t => fetchDailyCloses(t, from.toISOString().slice(0, 10), to.toISOString().slice(0, 10), apiKey));
  const series: Record<string, { date: string; close: number }[]> = {};
  tickers.forEach((t, i) => { series[t] = results[i]; });
  // 3-month Treasury yield (FRED DGS3MO, percent) for Sharpe ratios when asked.
  let riskFree: { date: string; value: number }[] | null = null;
  const fred = Deno.env.get('FRED_API_KEY');
  if (parsed.data.riskFree && fred) {
    try {
      const r = await fetch(`https://api.stlouisfed.org/fred/series/observations?series_id=DGS3MO&api_key=${fred}&file_type=json&observation_start=${from.toISOString().slice(0, 10)}`);
      const j = r.ok ? await r.json() : null;
      riskFree = (j?.observations ?? []).filter((o: { value: string }) => o.value !== '.' && Number.isFinite(Number(o.value))).map((o: { date: string; value: string }) => ({ date: o.date, value: Number(o.value) }));
    } catch { riskFree = null; }
  }
  return json({ series, riskFree });
});
