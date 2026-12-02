import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useTickerSnapshot } from "@/hooks/useTickerSnapshot";
import { useNextEarnings } from "@/hooks/useStockDecision";
import {
  buildQuestions,
  type QuestionContext,
  type QuestionView,
} from "@/lib/decision/questionSets";
import { comparisonContext } from "@/lib/decision/tradeContext";
import { tradePercent } from "@/lib/decision/tradePlan";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { MathDialog } from "./MathDialog";
import type { Audit } from "@/lib/decision/provenance";
const NA = "— · Not available yet";
export function TradeComparison({
  ctx,
  sector,
  open,
  onOpenChange,
}: {
  ctx: QuestionContext;
  sector: string | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const [manual, setManual] = useState<string[] | null>(null),
    [draft, setDraft] = useState(["", "SPY"]);
  const peer = useQuery({
    queryKey: ["comparison-peer", ctx.ticker, sector],
    enabled: !!sector,
    staleTime: 3600000,
    queryFn: async () => {
      const { data: own, error: ownError } = await supabase
        .from("asset_universe")
        .select("industry,avg_daily_dollar_volume")
        .eq("ticker", ctx.ticker)
        .maybeSingle();
      if (ownError) throw ownError;
      let query = supabase
        .from("asset_universe")
        .select("ticker,avg_daily_dollar_volume")
        .eq("sector", sector ?? "")
        .eq("asset_type", "CS")
        .eq("is_active", true)
        .neq("ticker", ctx.ticker);
      if (own?.industry && own.industry !== "Unknown")
        query = query.eq("industry", own.industry);
      const { data, error } = await query
        .not("avg_daily_dollar_volume", "is", null)
        .order("avg_daily_dollar_volume", { ascending: false })
        .limit(100);
      if (error) throw error;
      if (!own?.avg_daily_dollar_volume) return null;
      return (
        (data ?? []).sort(
          (a, b) =>
            Math.abs(
              Math.log(
                Number(a.avg_daily_dollar_volume) /
                  Number(own.avg_daily_dollar_volume),
              ),
            ) -
            Math.abs(
              Math.log(
                Number(b.avg_daily_dollar_volume) /
                  Number(own.avg_daily_dollar_volume),
              ),
            ),
        )[0]?.ticker ?? null
      );
    },
  });
  const selected = manual ?? [...(peer.data ? [peer.data] : []), "SPY"];
  useEffect(() => {
    if (open) setDraft([selected[0] ?? "", selected[1] ?? ""]);
  }, [open]);
  const names = [...new Set(selected.filter((t) => t !== ctx.ticker))].slice(
    0,
    2,
  );
  const valid =
    draft.every((t) => !t || /^[A-Z0-9.\-]{1,10}$/.test(t)) &&
    draft.filter(Boolean).every((t) => t !== ctx.ticker);
  const base = comparisonContext(
    ctx,
    ctx.ticker,
    ctx.bars,
    ctx.nextEarnings,
    ctx.earningsAudit,
  );
  const current = buildQuestions("trade", base);
  return (
    <section
      aria-label="Compared with alternatives"
      className="space-y-3 border-t border-border pt-4"
    >
      <div className="flex justify-between gap-3">
        <h2 className="text-lg font-semibold">Compared with alternatives</h2>
        <Button variant="outline" size="sm" onClick={() => onOpenChange(true)}>
          Compare
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Same questions and sources · gains and losses as % of your whole account
      </p>
      <p className="text-xs text-muted-foreground">
        Default plans for all rows.
        {!manual && peer.data
          ? " Peer matched by recorded industry and closest daily dollar volume."
          : ""}
      </p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[950px] text-left text-xs">
          <thead>
            <tr className="border-y border-border">
              {[
                "Ticker",
                ...(ctx.level === "pro"
                  ? [
                      "Trend",
                      "Edge",
                      "Catalyst",
                      "Risk if stopped",
                      "Setup checks",
                      "Reward : risk",
                    ]
                  : [
                      "Price direction",
                      "Reliable pattern?",
                      "Big news soon?",
                      "Loss if wrong",
                      "Checks passed",
                      "Could gain vs lose",
                    ]),
                "",
              ].map((h) => (
                <th className="p-3 font-semibold" key={h}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <ResultRow
              ticker={ctx.ticker}
              questions={current}
              ctx={base}
              current
            />
            {names.map((t) => (
              <AlternativeRow key={t} ticker={t} base={ctx} />
            ))}
            {peer.isLoading && !manual && (
              <tr>
                <td colSpan={8}>
                  <Skeleton className="m-3 h-12" />
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent>
          <DialogTitle>Compare with alternatives</DialogTitle>
          <DialogDescription>Choose up to two tickers.</DialogDescription>
          {draft.map((t, i) => (
            <label className="text-sm" key={i}>
              Alternative {i + 1}
              <Input
                aria-label={`Alternative ${i + 1}`}
                value={t}
                maxLength={10}
                onChange={(e) =>
                  setDraft((p) =>
                    p.map((x, j) =>
                      j === i ? e.target.value.toUpperCase().trim() : x,
                    ),
                  )
                }
              />
            </label>
          ))}
          {!valid && (
            <p className="text-xs text-destructive">
              Use a valid ticker other than {ctx.ticker}.
            </p>
          )}
          <Button
            variant="outline"
            disabled={!valid}
            onClick={() => {
              setManual([...new Set(draft.filter(Boolean))]);
              onOpenChange(false);
            }}
          >
            Compare
          </Button>
        </DialogContent>
      </Dialog>
    </section>
  );
}
function AlternativeRow({
  ticker,
  base,
}: {
  ticker: string;
  base: QuestionContext;
}) {
  const snap = useTickerSnapshot(ticker, "5Y"),
    earnings = useNextEarnings(ticker);
  if (snap.isLoading || earnings.isLoading)
    return (
      <tr>
        <td className="p-3">{ticker}</td>
        <td colSpan={7}>
          <Skeleton className="m-3 h-10" />
        </td>
      </tr>
    );
  const ctx = comparisonContext(
    base,
    ticker,
    snap.data?.priceBars ?? [],
    earnings.data?.report_date ?? null,
    {
      source: earnings.data?.data_source ?? null,
      fetchedAt: earnings.data?.source_fetched_at ?? null,
      confirmed: earnings.data?.date_confirmed ?? null,
    },
  );
  return (
    <ResultRow
      ticker={ticker}
      questions={buildQuestions("trade", ctx)}
      ctx={ctx}
    />
  );
}
function ResultRow({
  ticker,
  questions,
  ctx,
  current = false,
}: {
  ticker: string;
  questions: QuestionView[];
  ctx: QuestionContext;
  current?: boolean;
}) {
  const [math, setMath] = useState(false),
    p = ctx.tradePlan;
  const get = (id: string) => questions.find((q) => q.id === id);
  const result = get("loss")?.short ?? NA;
  const audit: Audit = {
    result: `${ticker} · default plan · ${result}`,
    rule: "All rows use the same account, rules, dated sources and default-plan builder.",
    method:
      "Use the individual answer and plan steps below. Gains and losses are percentages of your entire account. No price overrides in comparisons.",
    verify: "Repeat each dated formula, using the same account and limits.",
    methodVersion: "v1.0",
    computedAt: ctx.computedAt ?? new Date().toISOString(),
    steps: questions.flatMap((q) => q.audit.steps),
    rows: [
      ...(p?.audit.rows ?? []),
      ...questions.flatMap((q) => q.audit.rows ?? []),
    ],
  };
  return (
    <tr
      className={
        current ? "border-b border-border bg-cta/10" : "border-b border-border"
      }
    >
      <td className="p-3 font-semibold">
        <Link to={`/stock/${ticker}?goal=trade`} className="text-cta">
          {ticker}
        </Link>
        {current && (
          <span className="block font-normal text-muted-foreground">
            Current
          </span>
        )}
      </td>
      {["trend", "habit", "catalyst", "loss", "setup"].map((id) => (
        <td className="max-w-[200px] p-3" key={id}>
          {get(id)?.status === "unknown" ? NA : (get(id)?.short ?? NA)}
        </td>
      ))}
      <td className="p-3">
        {ctx.level === "pro"
          ? p?.rewardRisk == null
            ? NA
            : `${p.rewardRisk.toFixed(1)} : 1`
          : p?.gainPct == null || p.lossPct == null
            ? NA
            : `${tradePercent(p.gainPct)} vs ${tradePercent(-p.lossPct)}`}
      </td>
      <td className="p-3">
        <Button
          variant="link"
          className="h-auto p-0 text-xs"
          onClick={() => setMath(true)}
        >
          Check the math ▸
        </Button>
        <MathDialog
          ticker={ticker}
          title="Compared with alternatives"
          audit={math ? audit : null}
          onClose={() => setMath(false)}
        />
      </td>
    </tr>
  );
}
