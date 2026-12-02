import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { sectorEtf, vixBand } from "@/lib/decision/tradeRecord";
import type { Audit, AuditStep } from "@/lib/decision/provenance";
import { tradePercent } from "@/lib/decision/tradePlan";
interface Quote {
  ticker: string;
  close: number | null;
  previous: number | null;
  asOf: string | null;
  previousAsOf: string | null;
  change: number | null;
  source: string;
}
interface Data {
  quotes: Quote[];
  vix: { value: number; asOf: string; source: string } | null;
}
export function useMarketStrip(sector?: string | null, enabled = true) {
  const fund = sectorEtf(sector);
  const q = useQuery({
    queryKey: ["market-strip", fund?.ticker],
    enabled,
    staleTime: 30 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke(
        "stock-market-strip",
        { body: { sectorTicker: fund?.ticker ?? null } },
      );
      if (error) throw error;
      return data as Data;
    },
  });
  const computedAt = q.dataUpdatedAt
    ? new Date(q.dataUpdatedAt).toISOString()
    : new Date().toISOString();
  const items = [
    { ticker: "SPY", label: "S&P 500" },
    ...(fund ? [fund] : []),
  ].map(({ ticker, label }) => {
    const x = q.data?.quotes.find((v) => v.ticker === ticker);
    const text = `${label} ${x?.change == null ? "— · Not available yet" : tradePercent(x.change)}`;
    const steps: AuditStep[] = [
      {
        label: `${ticker} latest close`,
        value: x?.close == null ? "—" : String(x.close),
        kind: "provider",
        source: "Polygon.io",
        asOf: x?.asOf ?? undefined,
      },
      {
        label: `${ticker} previous close`,
        value: x?.previous == null ? "—" : String(x.previous),
        kind: "provider",
        source: "Polygon.io",
        asOf: x?.previousAsOf ?? undefined,
      },
      {
        label: `${ticker} daily change (%)`,
        value: x?.change == null ? "—" : String(x.change),
        formula: `(${x?.close ?? "—"} ÷ ${x?.previous ?? "—"} − 1) × 100`,
        kind: "calculated",
        source: "Polygon.io daily closes",
        asOf: x?.asOf ?? undefined,
      },
    ];
    return {
      label,
      text,
      proText: text,
      source: "Polygon.io",
      asOf: x?.asOf ?? null,
      steps,
    };
  });
  const v = q.data?.vix;
  items.push({
    label: "Market fear (VIX)",
    text: `Market fear (VIX) ${v ? `${v.value.toFixed(1)} (${vixBand(v.value)})` : "— · Not available yet"}`,
    proText: `VIX ${v ? v.value.toFixed(1) : "— · Not available yet"}`,
    source: "FRED · VIXCLS",
    asOf: v?.asOf ?? null,
    steps: [
      {
        label: "VIX daily close",
        value: v ? String(v.value) : "—",
        kind: "provider",
        source: "FRED · VIXCLS",
        asOf: v?.asOf,
      },
      {
        label: "Market fear band",
        value: v ? vixBand(v.value) : "—",
        formula: "<15 calm; 15–25 normal; >25–35 high; >35 very high",
        kind: "calculated",
        source: "VIX band rule + FRED",
        asOf: v?.asOf,
      },
    ],
  });
  const audited = items.map((item) => ({
    ...item,
    audit: {
      result: item.text,
      rule: "Latest recorded daily market context, not a prediction.",
      method:
        "Daily ETF change = (close ÷ previous session close − 1) × 100. VIX is the published FRED daily observation; band thresholds are stated below.",
      verify:
        "Divide the two dated closes, subtract one and multiply by 100; compare VIX with the displayed thresholds.",
      methodVersion: "v1.0",
      computedAt,
      steps: item.steps,
    } satisfies Audit,
  }));
  return { ...q, items: audited, sources: audited.flatMap((i) => i.steps) };
}
