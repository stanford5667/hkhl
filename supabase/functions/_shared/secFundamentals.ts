// SEC EDGAR XBRL "frames" give one value per company for a calendar period in a single call.
const UA = { 'User-Agent': 'AssetLabsAI research support@assetlabs.ai', 'Accept': 'application/json' };
const TTL = 12 * 3600 * 1000;
const memo = new Map<string, { at: number; value: unknown }>();

async function cached<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const hit = memo.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.value as T;
  const value = await fn();
  memo.set(key, { at: Date.now(), value });
  return value;
}

async function getJson(url: string): Promise<any | null> {
  try { const r = await fetch(url, { headers: UA }); return r.ok ? await r.json() : null; } catch { return null; }
}

export function tickerCikMap(): Promise<Map<string, number>> {
  return cached('cik', async () => {
    const j = await getJson('https://www.sec.gov/files/company_tickers.json');
    const m = new Map<string, number>();
    for (const k of Object.keys(j ?? {})) m.set(String(j[k].ticker).toUpperCase(), Number(j[k].cik_str));
    return m;
  });
}

export async function frame(concept: string, unit: string, period: string): Promise<Map<number, number>> {
  return cached(`${concept}/${period}`, async () => {
    const j = await getJson(`https://data.sec.gov/api/xbrl/frames/us-gaap/${concept}/${unit}/${period}.json`);
    const m = new Map<number, number>();
    for (const d of j?.data ?? []) m.set(Number(d.cik), Number(d.val));
    return m;
  });
}

const merge = (...maps: Map<number, number>[]) => {
  const out = new Map<number, number>();
  for (const m of maps.reverse()) for (const [k, v] of m) out.set(k, v);
  return out;
};

export interface SecYearPair { eps: Map<number, number>; epsPrev: Map<number, number>; rev: Map<number, number>; revPrev: Map<number, number>; ni: Map<number, number>; equity: Map<number, number>; year: number }

/** Latest complete calendar year with broad coverage, and the year before it. */
export async function secYearPair(now = new Date()): Promise<SecYearPair | null> {
  for (const y of [now.getUTCFullYear() - 1, now.getUTCFullYear() - 2]) {
    const epsD = await frame('EarningsPerShareDiluted', 'USD-per-shares', `CY${y}`);
    if (epsD.size < 2000) continue;
    const [epsB, epsDp, epsBp, r1, r2, r1p, r2p, ni, eq] = await Promise.all([
      frame('EarningsPerShareBasic', 'USD-per-shares', `CY${y}`),
      frame('EarningsPerShareDiluted', 'USD-per-shares', `CY${y - 1}`),
      frame('EarningsPerShareBasic', 'USD-per-shares', `CY${y - 1}`),
      frame('Revenues', 'USD', `CY${y}`),
      frame('RevenueFromContractWithCustomerExcludingAssessedTax', 'USD', `CY${y}`),
      frame('Revenues', 'USD', `CY${y - 1}`),
      frame('RevenueFromContractWithCustomerExcludingAssessedTax', 'USD', `CY${y - 1}`),
      frame('NetIncomeLoss', 'USD', `CY${y}`),
      frame('StockholdersEquity', 'USD', `CY${y}Q4I`),
    ]);
    return { eps: merge(epsD, epsB), epsPrev: merge(epsDp, epsBp), rev: merge(r2, r1), revPrev: merge(r2p, r1p), ni, equity: eq, year: y };
  }
  return null;
}

/** Annual diluted EPS from 10-K filings, newest first (for own-history P/E). */
export async function annualEpsHistory(cik: number): Promise<{ end: string; eps: number }[]> {
  const j = await getJson(`https://data.sec.gov/api/xbrl/companyconcept/CIK${String(cik).padStart(10, '0')}/us-gaap/EarningsPerShareDiluted.json`);
  const rows = (j?.units?.['USD/shares'] ?? []).filter((r: any) => r.form === '10-K' && r.fp === 'FY' && r.start && r.end
    && (new Date(r.end).getTime() - new Date(r.start).getTime()) > 300 * 864e5);
  const byEnd = new Map<string, number>();
  for (const r of rows) byEnd.set(r.end, Number(r.val));
  return [...byEnd.entries()].map(([end, eps]) => ({ end, eps })).sort((a, b) => b.end.localeCompare(a.end)).slice(0, 6);
}
