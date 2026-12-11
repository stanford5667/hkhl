import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3.25.76";

// Public corporate-action dates (dividends, splits) from Polygon; returns no user data.
const Body = z.object({ ticker: z.string().trim().toUpperCase().regex(/^[A-Z.\-]{1,10}$/) });
const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
  const key = Deno.env.get("POLYGON_API_KEY");
  if (!key) return json({ dividends: [], splits: [], available: false, reason: "Price provider not configured" });
  const t = encodeURIComponent(parsed.data.ticker);
  const get = async (path: string) => {
    const r = await fetch(`https://api.polygon.io${path}&apiKey=${key}`);
    if (!r.ok) throw new Error(`Polygon ${r.status}`);
    return (await r.json()).results ?? [];
  };
  try {
    const [div, spl] = await Promise.all([
      get(`/v3/reference/dividends?ticker=${t}&limit=200&order=desc&sort=ex_dividend_date`),
      get(`/v3/reference/splits?ticker=${t}&limit=50&order=desc&sort=execution_date`),
    ]);
    return json({
      available: true,
      fetchedAt: new Date().toISOString(),
      dividends: div.filter((d: any) => d.ex_dividend_date).map((d: any) => ({ date: d.ex_dividend_date, amount: d.cash_amount ?? null, frequency: d.frequency ?? null })),
      splits: spl.filter((s: any) => s.execution_date).map((s: any) => ({ date: s.execution_date, from: s.split_from ?? null, to: s.split_to ?? null })),
    });
  } catch (e) {
    return json({ dividends: [], splits: [], available: false, reason: String((e as Error).message) });
  }
});
