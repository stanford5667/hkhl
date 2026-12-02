import type { Audit } from "./provenance";
export interface RecordTrade {
  entry: number;
  stop: number;
  exit_price: number | null;
  exited_at: string | null;
  opened_at: string;
  with_trend: boolean | null;
  ticker?: string;
  id?: string;
}
export function tradeR(entry: number, stop: number, exit: number | null) {
  return exit != null &&
    [entry, stop, exit].every(Number.isFinite) &&
    entry > stop &&
    stop > 0 &&
    exit > 0
    ? (exit - entry) / (entry - stop)
    : null;
}
export function recordSummary(
  trades: RecordTrade[],
  withTrend: boolean | null,
  pro: boolean,
  computedAt = new Date().toISOString(),
) {
  const rows =
    withTrend == null
      ? []
      : trades.filter(
          (t) =>
            t.with_trend === withTrend &&
            t.exited_at &&
            tradeR(t.entry, t.stop, t.exit_price) != null,
        );
  const results = rows.map((t) => tradeR(t.entry, t.stop, t.exit_price) ?? 0),
    n = rows.length,
    wins = results.filter((r) => r > 0).length,
    losses = results.filter((r) => r < 0).length,
    flat = n - wins - losses;
  const avg = n ? results.reduce((a, b) => a + b, 0) / n : null;
  const label = withTrend ? "With-trend trades" : "Counter-trend trades";
  const text =
    withTrend == null
      ? "— · Not available yet"
      : n < 3
        ? `Not enough trades yet (${n})`
        : pro
          ? `${label}: ${wins}W / ${losses}L${flat ? ` / ${flat} flat` : ""} · expectancy ${avg != null && avg < 0 ? "−" : "+"}${Math.abs(avg ?? 0).toFixed(2)}R`
          : `When you bought ${withTrend ? "rising" : "falling"} stocks before: ${wins} of ${n} made money, and on average you ${(avg ?? 0) < 0 ? "lost" : "gained"} ${Math.abs((avg ?? 0) * 100).toFixed(0)}% of what you risked`;
  const steps: Audit["steps"] = rows.flatMap((t, i) => [
    {
      label: `Trade ${i + 1}: entry`,
      value: String(t.entry),
      kind: "user",
      source: "Your saved trade",
      asOf: t.opened_at,
    },
    {
      label: `Trade ${i + 1}: sell-if`,
      value: String(t.stop),
      kind: "user",
      source: "Your saved trade",
      asOf: t.opened_at,
    },
    {
      label: `Trade ${i + 1}: exit`,
      value: String(t.exit_price),
      kind: "user",
      source: "Your journal",
      asOf: t.exited_at ?? undefined,
    },
    {
      label: `Trade ${i + 1}: result R`,
      value: String(results[i]),
      formula: `(${t.exit_price} − ${t.entry}) ÷ (${t.entry} − ${t.stop})`,
      kind: "calculated",
      source: "Your journal",
      asOf: t.exited_at ?? undefined,
    },
  ]);
  steps.push(
    {
      label: "Closed trades of this kind",
      value: String(n),
      formula: `Count closed trades whose with-trend flag is ${withTrend}; unknown flags excluded`,
      kind: "calculated",
      source: "Your journal",
      asOf: computedAt,
    },
    {
      label: "Trades that made money",
      value: String(wins),
      formula: "Count results above zero; zero is neither win nor loss",
      kind: "calculated",
      source: "Your journal",
      asOf: computedAt,
    },
    {
      label: "Average result R",
      value: avg == null ? "—" : String(avg),
      formula: `(${results.join(" + ") || "—"}) ÷ ${n}; × 100 for % of risk`,
      kind: "calculated",
      source: "Your journal",
      asOf: computedAt,
    },
  );
  return {
    text,
    n,
    wins,
    losses,
    avg,
    audit: {
      result: text,
      rule: "Compare only closed trades with the same saved price direction.",
      method:
        "Result R = (exit − entry) ÷ (entry − sell-if). Average all results; fees and slippage excluded. At least three closed trades are needed for a summary.",
      verify:
        "Repeat the per-trade formulas, add the results and divide by trade count.",
      methodVersion: "v1.0",
      computedAt,
      steps,
    } satisfies Audit,
  };
}
export function vixBand(x: number) {
  return x < 15 ? "calm" : x <= 25 ? "normal" : x <= 35 ? "high" : "very high";
}
export const SECTOR_ETFS: Record<string, { ticker: string; label: string }> = {
  Semiconductors: { ticker: "SMH", label: "Chip stocks" },
  Technology: { ticker: "XLK", label: "Tech stocks" },
  "Information Technology": { ticker: "XLK", label: "Tech stocks" },
  Financials: { ticker: "XLF", label: "Banks & finance" },
  "Financial Services": { ticker: "XLF", label: "Banks & finance" },
  "Health Care": { ticker: "XLV", label: "Healthcare" },
  Healthcare: { ticker: "XLV", label: "Healthcare" },
  Energy: { ticker: "XLE", label: "Energy" },
  "Consumer Discretionary": { ticker: "XLY", label: "Consumer spending" },
  Industrials: { ticker: "XLI", label: "Industrial stocks" },
};

export function sectorEtf(sector?: string | null) {
  if (!sector) return undefined;
  const exact = Object.entries(SECTOR_ETFS).find(
    ([name]) => name.toLowerCase() === sector.toLowerCase(),
  )?.[1];
  return (
    exact ??
    (/semiconductor/i.test(sector) ? SECTOR_ETFS.Semiconductors : undefined)
  );
}

export function journalAudit(
  t: RecordTrade & { shares: number; target: number },
  computedAt = new Date().toISOString(),
): Audit {
  const result = tradeR(t.entry, t.stop, t.exit_price);
  return {
    result: result == null ? "Open trade" : `${result.toFixed(2)}R`,
    rule: "Use the original saved buy and sell-if prices, and your recorded exit.",
    method:
      "R = (exit − entry) ÷ (entry − sell-if). Excludes fees and slippage.",
    verify: "Subtract buy from exit, then divide by buy minus sell-if.",
    methodVersion: "v1.0",
    computedAt,
    steps: [
      {
        label: "Saved buy price",
        value: String(t.entry),
        kind: "user",
        source: "Your saved decision",
        asOf: t.opened_at,
      },
      {
        label: "Saved sell-if",
        value: String(t.stop),
        kind: "user",
        source: "Your saved decision",
        asOf: t.opened_at,
      },
      {
        label: "Saved target",
        value: String(t.target),
        kind: "user",
        source: "Your saved decision",
        asOf: t.opened_at,
      },
      {
        label: "Saved shares",
        value: String(t.shares),
        kind: "user",
        source: "Your saved decision",
        asOf: t.opened_at,
      },
      {
        label: "Saved trend flag",
        value: t.with_trend == null ? "—" : String(t.with_trend),
        kind: "user",
        source: "Price direction at save time",
        asOf: t.opened_at,
      },
      {
        label: "Actual exit price",
        value: t.exit_price == null ? "—" : String(t.exit_price),
        kind: "user",
        source: "Your journal",
        asOf: t.exited_at ?? undefined,
      },
      {
        label: "Trade result R",
        value: result == null ? "—" : String(result),
        formula: `(${t.exit_price ?? "—"} − ${t.entry}) ÷ (${t.entry} − ${t.stop})`,
        kind: "calculated",
        source: "Your saved trade + journal exit",
        asOf: t.exited_at ?? undefined,
      },
    ],
  };
}
