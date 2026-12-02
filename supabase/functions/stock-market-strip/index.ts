import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
const Body = z.object({
  sectorTicker: z
    .enum(["SMH", "XLK", "XLF", "XLV", "XLE", "XLY", "XLI"])
    .nullable()
    .optional(),
});
Deno.serve(async (req) => {
  const reply = (x: unknown, status = 200) =>
    new Response(JSON.stringify(x), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  if (req.method === "OPTIONS") return reply({});
  const p = Body.safeParse(await req.json().catch(() => ({})));
  if (!p.success) return reply({ error: "Invalid sector fund" }, 400);
  try {
    const polygon = Deno.env.get("POLYGON_API_KEY"),
      fred = Deno.env.get("FRED_API_KEY"),
      url = Deno.env.get("SUPABASE_URL"),
      key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !key) return reply({ error: "Market data unavailable" }, 503);
    const db = createClient(url, key),
      today = new Date().toISOString().slice(0, 10),
      from = new Date(Date.now() - 14 * 86400000).toISOString().slice(0, 10);
    const quotes = await Promise.all(
      ["SPY", ...(p.data.sectorTicker ? [p.data.sectorTicker] : [])].map(
        async (ticker) => {
          const { data: cache } = await db
            .from("market_daily_bars")
            .select("close,bar_date")
            .eq("ticker", ticker)
            .order("bar_date", { ascending: false })
            .limit(2);
          let bars = (cache ?? []).map((b) => ({
            close: Number(b.close),
            date: b.bar_date,
          }));
          // Use verified local bars first; refresh if not through the last completed weekday.
          const expected = new Date();
          expected.setUTCDate(expected.getUTCDate() - 1);
          while ([0, 6].includes(expected.getUTCDay()))
            expected.setUTCDate(expected.getUTCDate() - 1);
          if (
            (bars.length < 2 ||
              bars[0].date < expected.toISOString().slice(0, 10)) &&
            polygon
          ) {
            const res = await fetch(
              `https://api.polygon.io/v2/aggs/ticker/${ticker}/range/1/day/${from}/${today}?adjusted=true&sort=desc&limit=10&apiKey=${polygon}`,
            );
            if (res.ok) {
              const j = await res.json();
              bars = (j.results ?? [])
                .slice(0, 2)
                .map((b: { c: number; t: number }) => ({
                  close: b.c,
                  date: new Date(b.t).toISOString().slice(0, 10),
                }));
            }
          }
          const current = bars[0],
            previous = bars[1];
          return {
            ticker,
            close: current?.close ?? null,
            previous: previous?.close ?? null,
            asOf: current?.date ?? null,
            previousAsOf: previous?.date ?? null,
            change:
              current && previous && previous.close > 0
                ? (current.close / previous.close - 1) * 100
                : null,
            source: "Polygon.io",
          };
        },
      ),
    );
    let vix: { value: number; asOf: string; source: string } | null = null;
    if (fred) {
      const res = await fetch(
        `https://api.stlouisfed.org/fred/series/observations?series_id=VIXCLS&api_key=${fred}&file_type=json&sort_order=desc&limit=10`,
      );
      if (res.ok) {
        const j = await res.json();
        const b = j.observations?.find(
          (o: { value: string }) =>
            o.value !== "." && Number.isFinite(Number(o.value)),
        );
        if (b)
          vix = {
            value: Number(b.value),
            asOf: b.date,
            source: "FRED · VIXCLS",
          };
      }
    }
    return reply({ quotes, vix });
  } catch {
    return reply({ quotes: [], vix: null });
  }
});
