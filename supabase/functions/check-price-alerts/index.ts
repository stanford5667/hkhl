import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { authenticateCronRequest } from "../_shared/cron-auth.ts";
import {
  alertTrigger,
  type AlertBar,
  type AlertKind,
} from "../_shared/priceAlertMath.ts";
const Body = z.object({
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  dryRun: z.boolean().default(false),
  ticker: z
    .string()
    .regex(/^[A-Z0-9.\-]{1,10}$/)
    .optional(),
});
Deno.serve(async (req) => {
  const reply = (data: unknown, status = 200) =>
    new Response(JSON.stringify(data), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  if (req.method === "OPTIONS") return reply({});
  try {
    const parsed = Body.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) return reply({ error: "Invalid date or ticker" }, 400);
    const { dryRun, ticker } = parsed.data;
    const url = Deno.env.get("SUPABASE_URL"),
      key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),
      polygon = Deno.env.get("POLYGON_API_KEY");
    if (!url || !key || !polygon)
      return reply({ error: "Daily price service not configured" }, 503);
    const admin = createClient(url, key);
    const cronError = authenticateCronRequest(req);
    let callerId: string | null = null;
    if (cronError) {
      const token = req.headers.get("authorization")?.replace(/^Bearer /, "");
      if (!token) return reply({ error: "Sign in required" }, 401);
      const {
        data: { user },
        error,
      } = await admin.auth.getUser(token);
      if (error || !user) return reply({ error: "Sign in required" }, 401);
      // Manual runs are scoped to the caller; scheduled runs check all active alerts.
      callerId = user.id;
    }
    const yesterday = new Date(Date.now() - 86400000)
      .toISOString()
      .slice(0, 10);
    const date =
      parsed.data.date ??
      (dryRun || callerId
        ? yesterday
        : new Intl.DateTimeFormat("en-CA", {
            timeZone: "America/New_York",
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
          }).format(new Date()));
    if (
      (callerId && date > yesterday) ||
      date > new Date().toISOString().slice(0, 10) ||
      Number.isNaN(Date.parse(date))
    )
      return reply({ error: "Invalid check date" }, 400);
    let query = admin.from("price_alerts").select("*").eq("status", "active");
    if (callerId) query = query.eq("user_id", callerId);
    const { data: alerts, error } = await query;
    if (error) throw error;
    const tickers = ticker
      ? [ticker]
      : [...new Set((alerts ?? []).map((a) => a.ticker))];
    let triggered = 0;
    const results: unknown[] = [];
    for (const symbol of tickers) {
      const from = new Date(Date.parse(date + "T00:00:00Z") - 110 * 86400000)
        .toISOString()
        .slice(0, 10);
      const { data: cached, error: cacheError } = await admin.from('market_daily_bars')
        .select('bar_date,close,high,low').eq('ticker', symbol).lte('bar_date', date)
        .order('bar_date', { ascending: false }).limit(51);
      if (cacheError) throw cacheError;
      let bars: AlertBar[] = (cached ?? []).map(b => ({ date: b.bar_date, close: Number(b.close), high: Number(b.high), low: Number(b.low) })).reverse();
      if (bars.length < 51 || bars[bars.length - 1]?.date !== date || (cached ?? []).some(b => b.high == null || b.low == null)) {
        const response = await fetch(
          `https://api.polygon.io/v2/aggs/ticker/${encodeURIComponent(symbol)}/range/1/day/${from}/${date}?adjusted=true&sort=asc&limit=500&apiKey=${polygon}`,
        );
        if (!response.ok) {
          results.push({ ticker: symbol, error: `Polygon daily bars unavailable (${response.status})` });
          continue;
        }
        const data = await response.json();
        bars = (data.results ?? [])
        .map((b: { t: number; c: number; h: number; l: number }) => ({
          date: new Date(b.t).toISOString().slice(0, 10),
          close: b.c,
          high: b.h,
          low: b.l,
        }))
        .filter((b: AlertBar) =>
          [b.close, b.high, b.low].every(Number.isFinite),
        );
      }
      const last = bars.at(-1);
      if (!last || last.date !== date) {
        results.push({
          ticker: symbol,
          date,
          skipped: "No completed trading bar for date",
        });
        continue;
      }
      // Fixed after-close schedule is later than both EST and EDT regular closes.
      const at = date + "T21:00:00Z";
      const own = (alerts ?? []).filter(
        (a) =>
          a.ticker === symbol &&
          a.created_at.slice(0, 10) <= date &&
          Date.parse(a.created_at) < Date.parse(at),
      );
      for (const a of own) {
        const check = alertTrigger(
          a.kind as AlertKind,
          a.price == null ? null : Number(a.price),
          bars,
        );
        if (!check.triggered) continue;
        const audit = {
          result: check.formula,
          rule: "Daily range touch or a new close above the 50-day average; not an execution.",
          method:
            "Price touch uses daily high/low; trend uses current and preceding 50-session means.",
          verify: "Repeat the comparison and sum the 50 closes divided by 50.",
          methodVersion: "v1.0",
          computedAt: new Date().toISOString(),
          steps: [
            ...bars.map((b) => ({
              label: `Daily close ${b.date}`,
              value: String(b.close),
              kind: "provider",
              source: "Polygon.io",
              asOf: b.date,
            })),
            {
              label: "Daily high",
              value: String(last.high),
              kind: "provider",
              source: "Polygon.io",
              asOf: date,
            },
            {
              label: "Daily low",
              value: String(last.low),
              kind: "provider",
              source: "Polygon.io",
              asOf: date,
            },
            {
              label: "Alert price",
              value: a.price == null ? "—" : String(a.price),
              kind: "user",
              source: "Your saved alert",
              asOf: a.created_at,
            },
            {
              label: "Trigger check",
              value: check.formula,
              formula: check.formula,
              kind: "calculated",
              source: "Polygon.io daily bars + Your alert",
              asOf: date,
            },
          ],
        };
        if (!dryRun) {
          const { data: done, error: e } = await admin.rpc(
            "trigger_price_alert",
            {
              p_id: a.id,
              p_close: last.close,
              p_at: new Date().toISOString(),
              p_message: `${symbol}: ${a.kind === "trend_up" ? "Price starts rising (close crossed above its 50-day average)" : `Daily price reached $${Number(a.price).toFixed(2)} (${a.kind.replace("_", " ")})`}. Daily close $${last.close.toFixed(2)} · ${date}. Not a trade fill.`,
              p_audit: audit,
            },
          );
          if (e) throw e;
          if (done) triggered++;
        }
      }
      results.push({
        ticker: symbol,
        date,
        barCount: bars.length,
        close: last.close,
        activeChecked: own.length,
        trendCheck: alertTrigger("trend_up", null, bars),
      });
    }
    return reply({
      dryRun,
      triggered,
      results,
      email: "Skipped: no registered price-alert email template",
    });
  } catch (e) {
    console.error(
      "Price alert check failed",
      e instanceof Error ? e.message : "Unknown",
    );
    return reply(
      { error: e instanceof Error ? e.message : "Price check failed" },
      500,
    );
  }
});
