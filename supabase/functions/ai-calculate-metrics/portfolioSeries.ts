/** Exact compounding path behind the metrics; never pads or invents a price date. */
export function buildPortfolioSeries(startDate: string, returns: { bar_date: string; portfolio_return: number }[], capital: number) {
  let value = capital;
  return [{ date: startDate, value }, ...returns.map(day => {
    value *= 1 + day.portfolio_return;
    return { date: day.bar_date, value };
  })];
}
