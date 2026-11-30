import type { CloseBar } from './evaluationMath.ts';

export async function fetchJson(url: string, ms = 9000): Promise<any | null> {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  try {
    const r = await fetch(url, { signal: c.signal });
    if (!r.ok) return null;
    return await r.json();
  } catch { return null; } finally { clearTimeout(t); }
}

export async function fetchDailyCloses(ticker: string, from: string, to: string, apiKey: string): Promise<CloseBar[]> {
  const url = `https://api.polygon.io/v2/aggs/ticker/${encodeURIComponent(ticker)}/range/1/day/${from}/${to}?adjusted=true&sort=asc&limit=50000&apiKey=${apiKey}`;
  const j = await fetchJson(url);
  return (j?.results ?? []).map((b: any) => ({ date: new Date(b.t).toISOString().slice(0, 10), close: Number(b.c) }))
    .filter((b: CloseBar) => b.close > 0);
}

export async function mapLimit<T, R>(items: T[], limit: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) { const idx = i++; out[idx] = await fn(items[idx]); }
  }));
  return out;
}
