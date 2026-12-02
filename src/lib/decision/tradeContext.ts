import { dropStudy, similarSetupStudy, type PriceBar } from "./priceStats";
import { edgeCheckAll } from "./edgeCheck";
import { buildTradePlan } from "./tradePlan";
import { resolveMetrics } from "@/lib/metrics/resolveMetrics";
import type { QuestionContext } from "./questionSets";
export function tradeStudies(bars: PriceBar[]) {
  if (bars.length < 260) return { habit: null, setup: null };
  const drop = dropStudy(bars),
    setup = similarSetupStudy(bars);
  const [eh, es] = edgeCheckAll([drop, setup]);
  return {
    habit: { edge: eh, counts: drop, n: drop.n },
    setup: { edge: es, counts: setup, n: setup.n, todayGap: setup.todayGap },
  };
}
/** Alternatives use the same question builders and default-plan rules, including the current ticker. */
export function comparisonContext(
  base: QuestionContext,
  ticker: string,
  bars: PriceBar[],
  earnings: QuestionContext["nextEarnings"],
  earningsAudit: QuestionContext["earningsAudit"],
): QuestionContext {
  return {
    ...base,
    ticker,
    bars,
    metrics: resolveMetrics(null, bars),
    peer: null,
    price: bars[bars.length - 1]?.close ?? null,
    tradePlan: buildTradePlan(
      bars,
      base.accountSize ?? null,
      base.tradeRules ?? {
        riskPct: 1,
        maxPositionPct: 10,
        holdDays: 20,
        withTrend: true,
        noEarnings: true,
      },
      null,
      base.computedAt,
      base.settingsUpdatedAt,
    ),
    nextEarnings: earnings,
    earningsAudit,
    ...tradeStudies(bars),
  };
}
