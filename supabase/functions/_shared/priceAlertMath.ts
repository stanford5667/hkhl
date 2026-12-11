export type AlertKind = "buy" | "sell_if" | "take_profit" | "trend_up" | "price_level";
export interface AlertBar {
  date: string;
  close: number;
  high: number;
  low: number;
}
export function alertTrigger(
  kind: AlertKind,
  price: number | null,
  bars: AlertBar[],
) {
  const today = bars[bars.length - 1],
    prior = bars[bars.length - 2];
  if (!today || !prior)
    return {
      triggered: false,
      formula: "Need current and previous daily bars",
      sma: null,
      previousSma: null,
    };
  const average = (xs: AlertBar[]) =>
    xs.length === 50 ? xs.reduce((s, b) => s + b.close, 0) / 50 : null;
  const sma = average(bars.slice(-50)),
    previousSma = average(bars.slice(-51, -1));
  if (kind === "trend_up")
    return {
      triggered:
        sma != null &&
        previousSma != null &&
        prior.close <= previousSma &&
        today.close > sma,
      formula: `Previous close ${prior.close} ≤ previous average ${previousSma ?? "—"} AND close ${today.close} > average ${sma ?? "—"}; averages = sum(50 closes) ÷ 50`,
      sma,
      previousSma,
    };
  if (price == null || !Number.isFinite(price) || price <= 0)
    return {
      triggered: false,
      formula: "Price not available",
      sma,
      previousSma,
    };
  const downward =
    kind === "sell_if" || ((kind === "buy" || kind === "price_level") && prior.close >= price);
  return {
    triggered: downward ? today.low <= price : today.high >= price,
    formula: downward
      ? `Daily low ${today.low} ≤ alert price ${price}`
      : `Daily high ${today.high} ≥ alert price ${price}`,
    sma,
    previousSma,
  };
}
