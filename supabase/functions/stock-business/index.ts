import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { z } from 'npm:zod@3';
import { annualSeries, firstAvailable, freeCashFlow, median, ratio, shareChange, type YearValue } from '../_shared/businessMath.ts';
import { frame, tickerCikMap } from '../_shared/secFundamentals.ts';

const Body = z.object({ ticker: z.string().regex(/^[A-Z0-9.\-]{1,10}$/) });
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
const UA = { 'User-Agent': 'AssetLabsAI research support@assetlabs.ai', 'Accept': 'application/json' };
const getJson = async (url: string) => { try { const r = await fetch(url, { headers: UA }); return r.ok ? await r.json() : null; } catch { return null; } };
const METHOD = 'business-v1';

const C = {
  revenue: ['Revenues', 'RevenueFromContractWithCustomerExcludingAssessedTax', 'SalesRevenueNet'],
  gross: ['GrossProfit'], cost: ['CostOfRevenue', 'CostOfGoodsAndServicesSold'], op: ['OperatingIncomeLoss'],
  ocf: ['NetCashProvidedByUsedInOperatingActivities', 'NetCashProvidedByOperatingActivities'],
  capex: ['PaymentsToAcquirePropertyPlantAndEquipment', 'CapitalExpenditures'],
  rnd: ['ResearchAndDevelopmentExpense', 'ResearchAndDevelopmentExpenseExcludingAcquiredInProcessCost'],
  shares: ['WeightedAverageNumberOfDilutedSharesOutstanding'],
  debt: ['LongTermDebt', 'LongTermDebtNoncurrent'], equity: ['StockholdersEquity'],
} as const;

function pick(facts: any, names: readonly string[], instant = false): YearValue[] {
  return firstAvailable(names.map(n => {
    const units = facts?.[n]?.units ?? {};
    return annualSeries(units.USD ?? units.shares ?? [], n, instant);
  }));
}

async function peerFrames(year: number) {
  const mergeFrames = async (names: readonly string[], unit: string, p: string) => {
    const maps = await Promise.all(names.map(n => frame(n, unit, p)));
    const out = new Map<number, number>();
    for (const m of [...maps].reverse()) for (const [k, v] of m) out.set(k, v);
    return out;
  };
  const y = `CY${year}`, yp = `CY${year - 1}`, inst = `CY${year}Q4I`;
  const [rev, revPrev, gross, cost, op, ocf, capex, rnd, sh, shPrev, debt, eq] = await Promise.all([
    mergeFrames(C.revenue, 'USD', y), mergeFrames(C.revenue, 'USD', yp), mergeFrames(C.gross, 'USD', y), mergeFrames(C.cost, 'USD', y),
    mergeFrames(C.op, 'USD', y), mergeFrames(C.ocf, 'USD', y), mergeFrames(C.capex, 'USD', y), mergeFrames(C.rnd, 'USD', y),
    mergeFrames(C.shares, 'shares', y), mergeFrames(C.shares, 'shares', yp), mergeFrames(C.debt, 'USD', inst), mergeFrames(C.equity, 'USD', inst),
  ]);
  return { rev, revPrev, gross, cost, op, ocf, capex, rnd, sh, shPrev, debt, eq };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
  const ticker = parsed.data.ticker;
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  try {
    const ciks = await tickerCikMap();
    const cik = ciks.get(ticker);
    if (cik == null) return json({ available: false, reason: 'No SEC filer found for this ticker.' });
    const pad = String(cik).padStart(10, '0');
    const subs = await getJson(`https://data.sec.gov/submissions/CIK${pad}.json`);
    const recent = subs?.filings?.recent ?? {};
    const filing = (form: string) => { const i = (recent.form ?? []).indexOf(form); return i < 0 ? null : { form, accn: recent.accessionNumber[i], filed: recent.filingDate[i], period: recent.reportDate[i],
      url: `https://www.sec.gov/Archives/edgar/data/${cik}/${String(recent.accessionNumber[i]).replace(/-/g, '')}/${recent.primaryDocument[i]}` }; };
    const tenK = filing('10-K'), tenQ = filing('10-Q');
    const cacheKey = `stock-business:${ticker}:${tenK?.accn ?? 'none'}:${tenQ?.accn ?? 'none'}`;
    const { data: hit } = await admin.from('cached_api_data').select('data, expires_at').eq('cache_key', cacheKey).maybeSingle();
    if (hit && new Date(hit.expires_at).getTime() > Date.now()) return json({ ...(hit.data as object), cached: true });

    const facts = (await getJson(`https://data.sec.gov/api/xbrl/companyfacts/CIK${pad}.json`))?.facts?.['us-gaap'];
    if (!facts) return json({ available: false, reason: 'SEC company facts are not available for this company.' });
    const s = Object.fromEntries(Object.entries(C).map(([k, names]) => [k, pick(facts, names, k === 'debt' || k === 'equity')])) as Record<keyof typeof C, YearValue[]>;
    const ends = s.revenue.map(v => v.end).slice(-6);
    const at = (k: keyof typeof C, end: string) => s[k].find(v => v.end === end) ?? null;
    const years = ends.map((end, i) => {
      const rev = at('revenue', end), prev = i > 0 ? at('revenue', ends[i - 1]) : null;
      const gp = at('gross', end)?.value ?? (rev && at('cost', end) ? rev.value - at('cost', end)!.value : null);
      const ocf = at('ocf', end)?.value ?? null, capex = at('capex', end)?.value ?? null, sh = at('shares', end)?.value ?? null;
      const shPrev = i > 0 ? at('shares', ends[i - 1])?.value ?? null : null;
      const debt = at('debt', end)?.value ?? null, eq = at('equity', end)?.value ?? null;
      const fcf = freeCashFlow(ocf, capex);
      return { end, fy: new Date(end).getUTCMonth() < 5 ? new Date(end).getUTCFullYear() - 1 : new Date(end).getUTCFullYear(), accn: rev?.accn ?? null, filed: rev?.filed ?? null,
        inputs: { revenue: rev?.value ?? null, revenuePrev: prev?.value ?? null, grossProfit: gp, operatingIncome: at('op', end)?.value ?? null, operatingCashFlow: ocf, capex,
          rnd: at('rnd', end)?.value ?? null, dilutedShares: sh, dilutedSharesPrev: shPrev, longTermDebt: debt, equity: eq },
        concepts: Object.fromEntries((Object.keys(C) as (keyof typeof C)[]).map(k => [k, at(k, end)?.concept ?? null])),
        values: {
          revenue: rev?.value ?? null, revenue_growth: rev && prev && prev.value > 0 ? rev.value / prev.value - 1 : null,
          gross_margin: ratio(gp, rev?.value ?? null), operating_margin: ratio(at('op', end)?.value ?? null, rev?.value ?? null),
          fcf, fcf_margin: ratio(fcf, rev?.value ?? null), capex_pct: ratio(capex != null ? Math.abs(capex) : null, rev?.value ?? null),
          debt_equity: eq != null && eq > 0 ? ratio(debt, eq) : null, share_change: shareChange(sh, shPrev), rnd_pct: ratio(at('rnd', end)?.value ?? null, rev?.value ?? null),
        } };
    }).slice(-5);

    // Peers: same SEC industry (SIC description) in our universe; medians from SEC annual frames.
    const { data: me } = await admin.from('asset_universe').select('industry').eq('ticker', ticker).maybeSingle();
    const industry = me?.industry ?? subs?.sicDescription ?? null;
    let peer: Record<string, { median: number | null; count: number }> = {}, peerCount = 0, peerYear: number | null = null;
    if (industry) {
      const { data: peers } = await admin.from('asset_universe').select('ticker').eq('industry', industry).eq('asset_type', 'CS').eq('is_active', true)
        .neq('ticker', ticker).order('avg_daily_dollar_volume', { ascending: false, nullsFirst: false }).limit(60);
      const peerCiks = [...new Set((peers ?? []).map(p => ciks.get(p.ticker)).filter((c): c is number => c != null))];
      const lastEnd = years.at(-1)?.end;
      peerYear = lastEnd ? new Date(lastEnd).getUTCFullYear() - (new Date(lastEnd).getUTCMonth() < 5 ? 1 : 0) : null;
      if (peerYear && peerCiks.length) {
        const f = await peerFrames(peerYear);
        const g = (m: Map<number, number>, c: number) => (m.has(c) ? m.get(c)! : null);
        const per = peerCiks.map(c => {
          const rev = g(f.rev, c), gp = g(f.gross, c) ?? (rev != null && g(f.cost, c) != null ? rev - g(f.cost, c)! : null);
          const fcf = freeCashFlow(g(f.ocf, c), g(f.capex, c)); const eq = g(f.eq, c);
          return { revenue: rev, revenue_growth: rev != null && g(f.revPrev, c) ? rev / g(f.revPrev, c)! - 1 : null, gross_margin: ratio(gp, rev), operating_margin: ratio(g(f.op, c), rev),
            fcf: fcf, fcf_margin: ratio(fcf, rev), capex_pct: ratio(g(f.capex, c) != null ? Math.abs(g(f.capex, c)!) : null, rev),
            debt_equity: eq != null && eq > 0 ? ratio(g(f.debt, c), eq) : null, share_change: shareChange(g(f.sh, c), g(f.shPrev, c)), rnd_pct: ratio(g(f.rnd, c), rev) };
        }).filter(p => p.revenue != null);
        peerCount = per.length;
        for (const k of Object.keys(per[0] ?? {})) {
          const vals = per.map(p => (p as Record<string, number | null>)[k]).filter((v): v is number => v != null && Number.isFinite(v));
          peer[k] = { median: vals.length >= 5 ? median(vals) : null, count: vals.length };
        }
      }
    }
    const out = { available: years.length > 0, ticker, cik, name: subs?.name ?? null, industry, sic: subs?.sic ?? null, years, peer, peerCount, peerYear,
      filings: { tenK, tenQ }, methodVersion: METHOD, source: 'SEC EDGAR companyfacts (10-K annual) · peers: SEC XBRL calendar-year frames', fetchedAt: new Date().toISOString(),
      segments: null, segmentsNote: 'Segment breakdowns are not published in SEC companyfacts, so the segments row is hidden.' };
    await admin.from('cached_api_data').upsert({ cache_key: cacheKey, cache_type: 'stock_business', data: out, fetched_at: out.fetchedAt, expires_at: new Date(Date.now() + 7 * 864e5).toISOString() }, { onConflict: 'cache_key' });
    return json(out);
  } catch (e) {
    console.error('stock-business failed', e);
    return json({ available: false, reason: 'SEC data could not be loaded right now.' });
  }
});
