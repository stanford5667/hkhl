import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { z } from 'npm:zod@3';
import { alignedReturns, annualizedVolatility, betaOf, dailyReturns, maxDrawdownFromReturns, periodReturn, secRatios } from '../_shared/evaluationMath.ts';
import { fetchDailyCloses, mapLimit } from '../_shared/polygonBars.ts';
import { annualEpsHistory, secYearPair, tickerCikMap, type SecYearPair } from '../_shared/secFundamentals.ts';

const Body = z.object({ ticker: z.string().regex(/^[A-Z0-9.\-]{1,10}$/) });
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
const METRICS = ['pe', 'revenue_growth', 'eps_growth', 'net_margin', 'roe', 'momentum_6m', 'volatility_1y', 'max_drawdown_1y'] as const;
type Metric = typeof METRICS[number];
type Values = Partial<Record<Metric, number | null>>;
const UNUSABLE = new Set(['', 'Unknown', 'Other']);
const CACHE_MS = 24 * 3600 * 1000;
const PEERS = 30;

async function tickerValues(ticker: string, apiKey: string, from: string, to: string, sec: SecYearPair | null, ciks: Map<string, number>, audit?: Record<string, unknown>): Promise<Values> {
  const bars = await fetchDailyCloses(ticker, from, to, apiKey);
  const rets = dailyReturns(bars);
  const price = bars.at(-1)?.close ?? null;
  const cik = ciks.get(ticker);
  const g = (m?: Map<number, number>) => (cik != null && m?.has(cik) ? m.get(cik)! : null);
  const eps = g(sec?.eps), epsPrev = g(sec?.epsPrev), rev = g(sec?.rev), revPrev = g(sec?.revPrev), ni = g(sec?.ni), eq = g(sec?.equity);
  const growth = (a: number | null, b: number | null) => (a != null && b != null && b > 0 ? a / b - 1 : null);
  if (audit) Object.assign(audit, { source: 'SEC EDGAR XBRL annual frames', period: sec ? `CY${sec.year} annual; equity CY${sec.year}Q4` : null,
    year: sec?.year ?? null, rev, revPrev, ni, equity: eq, eps, epsPrev, price, priceDate: bars.at(-1)?.date ?? null });
  return {
    pe: price && eps && eps > 0 ? price / eps : null,
    ...secRatios({ rev, revPrev, ni, equity: eq }),
    eps_growth: growth(eps, epsPrev),
    momentum_6m: periodReturn(bars, 126),
    volatility_1y: annualizedVolatility(rets),
    max_drawdown_1y: maxDrawdownFromReturns(rets),
  };
}

/** P/E at each recent fiscal year end, using the first close on or after that date. */
async function peHistory(ticker: string, apiKey: string, ciks: Map<string, number>) {
  const cik = ciks.get(ticker);
  if (cik == null) return [];
  const eps = await annualEpsHistory(cik);
  if (eps.length === 0) return [];
  const bars = await fetchDailyCloses(ticker, eps.at(-1)!.end, new Date().toISOString().slice(0, 10), apiKey);
  return eps.map(f => {
    const bar = bars.find(b => b.date >= f.end);
    return bar && f.eps > 0 ? { endDate: f.end, eps: f.eps, price: bar.close, priceDate: bar.date, pe: bar.close / f.eps } : null;
  }).filter(Boolean);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
  const ticker = parsed.data.ticker;
  const apiKey = Deno.env.get('POLYGON_API_KEY');
  if (!apiKey) return json({ available: false, reason: 'Market data provider is not configured.' });
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  const { data: row } = await admin.from('asset_universe').select('sector').eq('ticker', ticker).maybeSingle();
  const sector = row?.sector ?? '';
  const to = new Date().toISOString().slice(0, 10);
  const fromD = new Date(); fromD.setUTCFullYear(fromD.getUTCFullYear() - 1);
  const from = fromD.toISOString().slice(0, 10);

  const [sec, ciks] = await Promise.all([secYearPair(), tickerCikMap()]);
  const fundamentalInputs: Record<string, unknown> = {};
  const fetchedAt = new Date().toISOString();
  const [own, history] = await Promise.all([tickerValues(ticker, apiKey, from, to, sec, ciks, fundamentalInputs), peHistory(ticker, apiKey, ciks)]);
  // Current P/E on the latest fiscal-year EPS, for comparing with the stock's own history.
  const lastClose = (await fetchDailyCloses(ticker, new Date(Date.now() - 10 * 864e5).toISOString().slice(0, 10), to, apiKey)).at(-1)?.close ?? null;
  const latest = history[0] as { eps: number } | undefined;
  const currentPe = lastClose && latest?.eps ? lastClose / latest.eps : null;
  // Beta vs SPY over the past year, from the same verified daily closes.
  const [candBars, spyBars] = await Promise.all([fetchDailyCloses(ticker, from, to, apiKey), fetchDailyCloses('SPY', from, to, apiKey)]);
  const aligned = alignedReturns({ c: candBars, m: spyBars });
  (own as Record<string, number | null>).beta_1y = betaOf(aligned.c ?? [], aligned.m ?? []);
  if (UNUSABLE.has(sector)) {
    return json({ available: false, sector: sector || null, reason: 'This stock has no sector classification in our universe, so peer comparison is unavailable.', own, fundamentalInputs, fetchedAt, peHistory: history, currentPe });
  }

  const { data: cached } = await admin.from('sector_peer_stats').select('metric, peer_count, sorted_values, as_of').eq('sector', sector);
  const fresh = cached && cached.length === METRICS.length && cached.every(c => Date.now() - new Date(c.as_of).getTime() < CACHE_MS);
  let stats: Record<string, { peerCount: number; values: number[]; asOf: string }> = {};
  if (fresh) {
    for (const c of cached!) stats[c.metric] = { peerCount: c.peer_count, values: c.sorted_values as number[], asOf: c.as_of };
  } else {
    const { data: peers } = await admin.from('asset_universe').select('ticker').eq('sector', sector).eq('asset_type', 'CS').eq('is_active', true)
      .not('avg_daily_dollar_volume', 'is', null).order('avg_daily_dollar_volume', { ascending: false }).limit(PEERS);
    const list = (peers ?? []).map(p => p.ticker);
    const vals = await mapLimit(list, 6, t => tickerValues(t, apiKey, from, to, sec, ciks));
    const asOf = new Date().toISOString();
    const rows = METRICS.map(m => {
      const values = vals.map(x => x[m]).filter((x): x is number => x != null && Number.isFinite(x)).sort((a, b) => a - b);
      stats[m] = { peerCount: values.length, values, asOf };
      return { sector, metric: m, peer_count: values.length, sorted_values: values, as_of: asOf };
    });
    await admin.from('sector_peer_stats').upsert(rows, { onConflict: 'sector,metric' });
  }
  return json({ available: true, sector, own, fundamentalInputs, fetchedAt, peHistory: history, currentPe, stats, fundamentalsYear: sec?.year ?? null });
});
