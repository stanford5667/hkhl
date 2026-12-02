import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { z } from 'npm:zod@3';
import { streamResponse, GatewayError } from 'npm:@lovable.dev/ai-gateway@0.1.21';
import type {} from '../_shared/ai-gateway/models.d.ts';
import { tickerCikMap } from '../_shared/secFundamentals.ts';
import { mentionCount, validateThemes, type Theme } from '../_shared/themeValidation.ts';

const Body = z.object({ ticker: z.string().regex(/^[A-Z0-9.\-]{1,10}$/), refresh: z.boolean().optional() });
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
const UA = { 'User-Agent': 'AssetLabsAI research support@assetlabs.ai' };
const MODEL = 'openai/gpt-6.1-sol';
const DAY = 864e5;

interface Source { id: string; source_type: '10-K' | '10-Q' | 'news'; title: string; url: string; date: string; text: string; scope: 'company' | 'industry' }

const strip = (html: string) => html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<ix:header[\s\S]*?<\/ix:header>/gi, ' ')
  .replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/&#8217;|&rsquo;/g, "'").replace(/&#\d+;/g, ' ').replace(/\s+/g, ' ');

/** Longest stretch between a start heading and an end heading (skips the table of contents). */
function section(text: string, start: RegExp, end: RegExp, max: number) {
  let best = '';
  for (const m of text.matchAll(start)) {
    const rest = text.slice(m.index!);
    const e = rest.slice(200).search(end);
    const chunk = e < 0 ? rest.slice(0, max * 2) : rest.slice(0, e + 200);
    if (chunk.length > best.length) best = chunk;
  }
  return best.slice(0, max);
}

/** Excerpt for the model (risk factors + MD&A) and the full text for deterministic mention counts. */
async function filingText(url: string, kind: '10-K' | '10-Q'): Promise<{ excerpt: string; full: string }> {
  try {
    const r = await fetch(url, { headers: UA });
    if (!r.ok) return { excerpt: '', full: '' };
    const t = strip(await r.text());
    const mdna = (max: number) => section(t, /management.s\s+discussion\s+and\s+analysis/gi, /quantitative\s+and\s+qualitative\s+disclosures/i, max);
    const risk = kind === '10-K' ? section(t, /item\s*1a\.?\s*risk\s*factors|risk\s+factors/gi, /item\s*1b|unresolved\s+staff\s+comments/i, 14000) : '';
    const excerpt = [risk, mdna(kind === '10-K' ? 9000 : 14000)].filter(Boolean).join(' … ');
    return { excerpt: excerpt.length > 2000 ? excerpt : t.slice(Math.floor(t.length * 0.15), Math.floor(t.length * 0.15) + 14000), full: kind === '10-Q' ? t.slice(0, 300000) : '' };
  } catch { return { excerpt: '', full: '' }; }
}

async function news(ticker: string, key: string, limit: number, scope: 'company' | 'industry', prefix: string): Promise<Source[]> {
  const since = new Date(Date.now() - 30 * DAY).toISOString().slice(0, 10);
  try {
    const r = await fetch(`https://api.polygon.io/v2/reference/news?ticker=${ticker}&published_utc.gte=${since}&order=desc&limit=${limit}&apiKey=${key}`);
    const j = r.ok ? await r.json() : null;
    return (j?.results ?? []).filter((n: any) => n.article_url && n.title).map((n: any, i: number) => ({ id: `${prefix}${i + 1}`, source_type: 'news', scope,
      title: `${n.title}${n.publisher?.name ? ` (${n.publisher.name})` : ''}`, url: n.article_url, date: String(n.published_utc).slice(0, 10), text: String(n.description ?? '').slice(0, 400) }));
  } catch { return []; }
}

const THEME_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['company', 'industry'],
  properties: Object.fromEntries(['company', 'industry'].map(k => [k, { type: 'array', maxItems: 3, items: {
    type: 'object', additionalProperties: false, required: ['title', 'direction', 'what', 'watch_for', 'keyword', 'evidence'],
    properties: { title: { type: 'string' }, direction: { type: 'string', enum: ['tailwind', 'headwind', 'mixed'] }, what: { type: 'string' }, watch_for: { type: 'string' }, keyword: { type: 'string' },
      evidence: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['source_type', 'title', 'url', 'date', 'quote'],
        properties: { source_type: { type: 'string' }, title: { type: 'string' }, url: { type: 'string' }, date: { type: 'string' }, quote: { type: 'string' } } } } } } }])),
};

async function askModel(ticker: string, name: string, industry: string, sources: Source[]) {
  const listing = sources.map(s => `[${s.id}] ${s.source_type} · ${s.scope} · ${s.date} · ${s.title}\nURL: ${s.url}\n${s.text}`).join('\n\n');
  const stream = await streamResponse({
    model: MODEL,
    instructions: 'You summarise what drives a stock for a retail investor, in plain words (no jargon). Use ONLY the numbered sources given. Every theme needs at least 2 evidence items from 2 DIFFERENT source URLs (for example the 10-Q plus a news story, or the 10-K plus the 10-Q), each copying a URL exactly from the sources, its date, and a quote of at most 25 words taken from that source. Do not recommend buying or selling. If the sources do not support a theme, return fewer themes.',
    input: [{ role: 'user', content: `Company: ${name} (${ticker}). SEC industry: ${industry}.\nReturn up to 3 company-specific themes (things particular to this company) and up to 3 industry-wide themes (affecting most companies in this industry). For each: title (≤6 plain words), direction (tailwind/headwind/mixed for the stock), what (1–2 sentences: what it means for the stock), watch_for (one concrete thing to check, e.g. a number in the next earnings report), keyword (a 1–3 word phrase likely to appear verbatim in the filings), evidence.\n\nSOURCES\n${listing}` }],
    text: { format: { type: 'json_schema', name: 'stock_themes', schema: THEME_SCHEMA, strict: true } },
  });
  let out = '';
  for await (const ev of stream) if (ev.type === 'response.output_text.delta') out += ev.delta;
  return JSON.parse(out);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
  const { ticker } = parsed.data;
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data: me } = await admin.from('asset_universe').select('name, industry').eq('ticker', ticker).maybeSingle();
  const industry = me?.industry ?? null;
  const { data: rows } = await admin.from('stock_themes').select('scope, theme_key, payload, model, generated_at')
    .or(`and(scope.eq.company,theme_key.eq.${ticker})${industry ? `,and(scope.eq.industry,theme_key.eq."${industry.replace(/"/g, '')}")` : ''}`);
  const company = rows?.find(r => r.scope === 'company');
  const age = company ? Date.now() - new Date(company.generated_at).getTime() : Infinity;
  // Empty results are retried sooner than full ones.
  if (company && age < (((company.payload as any)?.themes?.length ?? 0) > 0 ? DAY : DAY / 4)) {
    const ind = rows?.find(r => r.scope === 'industry');
    return json({ ...(company.payload as object), industryThemes: (ind?.payload as any)?.themes ?? (company.payload as any).industryThemes ?? [], cached: true });
  }

  // Generation costs AI credits: only signed-in users may trigger it; guests get cached results or the source list.
  const auth = req.headers.get('Authorization');
  let signedIn = false;
  if (auth?.startsWith('Bearer ')) {
    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } });
    const { data } = await sb.auth.getClaims(auth.slice(7));
    signedIn = !!data?.claims?.sub && data.claims.role === 'authenticated';
  }

  const polygon = Deno.env.get('POLYGON_API_KEY') ?? '';
  const ciks = await tickerCikMap();
  const cik = ciks.get(ticker);
  const sources: Source[] = [];
  const texts: Record<string, string> = {};
  if (cik != null) {
    const subs = await fetch(`https://data.sec.gov/submissions/CIK${String(cik).padStart(10, '0')}.json`, { headers: UA }).then(r => r.ok ? r.json() : null).catch(() => null);
    const rec = subs?.filings?.recent ?? {};
    for (const form of ['10-K', '10-Q'] as const) {
      const i = (rec.form ?? []).indexOf(form);
      if (i < 0) continue;
      const url = `https://www.sec.gov/Archives/edgar/data/${cik}/${String(rec.accessionNumber[i]).replace(/-/g, '')}/${rec.primaryDocument[i]}`;
      const { excerpt: text, full } = await filingText(url, form);
      texts[form] = full;
      sources.push({ id: form === '10-K' ? 'K1' : 'Q1', source_type: form, scope: 'company', title: `${me?.name ?? ticker} ${form} for period ending ${rec.reportDate[i]}`, url, date: rec.filingDate[i], text: text || '(text could not be read)' });
    }
  }
  sources.push(...await news(ticker, polygon, 25, 'company', 'N'));
  if (industry) {
    const { data: peers } = await admin.from('asset_universe').select('ticker').eq('industry', industry).eq('asset_type', 'CS').eq('is_active', true).neq('ticker', ticker)
      .order('avg_daily_dollar_volume', { ascending: false, nullsFirst: false }).limit(4);
    const lists = await Promise.all((peers ?? []).map((p, i) => news(p.ticker, polygon, 6, 'industry', `P${i + 1}-`)));
    const seen = new Set(sources.map(s => s.url));
    for (const s of lists.flat()) if (!seen.has(s.url)) { seen.add(s.url); sources.push(s); }
  }
  const evidenceList = sources.map(({ text: _t, ...s }) => s);
  const filings = sources.filter(s => s.source_type !== 'news').length, newsCount = sources.length - filings;
  const base = { ticker, industry, sourcesUsed: { filings, news: newsCount }, evidence: evidenceList };
  const thin = filings === 0 || sources.length < 4;
  if (!signedIn || thin || !Deno.env.get('LOVABLE_API_KEY')) {
    return json({ ...base, themes: null, industryThemes: null, reason: thin ? 'Too few sources to write themes.' : !signedIn ? 'Sign in to generate themes.' : 'Theme writer is not configured.' });
  }

  try {
    const started = Date.now();
    const raw = await askModel(ticker, me?.name ?? ticker, industry ?? 'unknown', sources);
    const allowed = new Set(sources.map(s => s.url));
    const filingText = texts['10-Q'] || sources.find(x => x.source_type === '10-K')?.text || '';
    const filingLabel = texts['10-Q'] ? '10-Q' : '10-K excerpt';
    const enrich = (t: Theme) => {
      const mentions = mentionCount(filingText, t.keyword);
      const stories = sources.filter(s => s.source_type === 'news' && mentionCount(`${s.title} ${s.text}`, t.keyword) > 0).length;
      return { ...t, mentions, mentionsIn: filingLabel, stories };
    };
    const c = validateThemes(raw?.company, allowed), ind = validateThemes(raw?.industry, allowed);
    const payload = { ...base, themes: c.themes.map(enrich), industryThemes: ind.themes.map(enrich), rejected: [...c.rejected, ...ind.rejected], model: MODEL, generatedAt: new Date().toISOString(), latencyMs: Date.now() - started };
    const ids = sources.map(s => s.url);
    await admin.from('stock_themes').upsert({ scope: 'company', theme_key: ticker, payload, model: MODEL, generated_at: payload.generatedAt, source_ids: ids }, { onConflict: 'scope,theme_key' });
    if (industry && ind.themes.length) await admin.from('stock_themes').upsert({ scope: 'industry', theme_key: industry, payload: { themes: payload.industryThemes, generatedAt: payload.generatedAt }, model: MODEL, generated_at: payload.generatedAt, source_ids: ids }, { onConflict: 'scope,theme_key' });
    return json(payload);
  } catch (e) {
    console.error('stock-themes generation failed', e instanceof GatewayError ? { code: e.code, status: e.httpStatus, ids: e.ids } : e);
    return json({ ...base, themes: null, industryThemes: null, reason: 'Themes could not be written right now.' });
  }
});
