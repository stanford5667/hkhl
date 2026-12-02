// Pure monitor checks for the daily rules run (drawdown brake, weekly loss, rebalance band, trade time limit).
export interface MonitorHolding { ticker: string; shares: number; closes: { date: string; close: number }[] }
export interface MonitorTrade { id: string; ticker: string; entry: number; shares: number; opened_at: string; exit_price: number | null; exited_at: string | null }
export interface MonitorRules { drawdown_brake?: number | null; weekly_loss?: number | null; rebalance_band?: number | null; time_limit?: number | null; tradingPct: number; cash: number }
export interface MonitorHit { key: string; dedupe: string; title: string; message: string; steps: { label: string; value: string; formula?: string }[] }

const weekdays = (from: string, to: Date) => { let n = 0; const d = new Date(from); d.setUTCHours(0, 0, 0, 0); while (d < to) { d.setUTCDate(d.getUTCDate() + 1); if (d.getUTCDay() % 6 !== 0 && d <= to) n++; } return n; };
const monday = (now: Date) => { const d = new Date(now); d.setUTCHours(0, 0, 0, 0); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); };
const usd = (v: number) => `$${Math.round(v).toLocaleString('en-US')}`;

export function monitorHits(h: MonitorHolding[], trades: MonitorTrade[], r: MonitorRules, now: Date): MonitorHit[] {
  const hits: MonitorHit[] = [];
  const priced = h.filter(x => x.closes.length);
  const value = priced.reduce((s, x) => s + x.shares * x.closes[x.closes.length - 1].close, 0);
  const account = value + r.cash, trading = account * r.tradingPct / 100, week = monday(now);
  if (r.drawdown_brake != null && priced.length) {
    const maps = priced.map(x => new Map(x.closes.map(c => [c.date, c.close])));
    const dates = priced[0].closes.map(c => c.date).filter(d => maps.every(m => m.has(d))).slice(-252);
    const series = dates.map(d => priced.reduce((s, x, i) => s + x.shares * maps[i].get(d)!, 0));
    if (series.length) {
      const peak = Math.max(...series), dd = series[series.length - 1] / peak - 1;
      if (dd <= -r.drawdown_brake / 100) hits.push({ key: 'drawdown_brake', dedupe: `drawdown_brake:${week}`, title: 'Drawdown brake hit', message: `Your holdings are ${(dd * 100).toFixed(1)}% below their 1-year peak, past your −${r.drawdown_brake}% brake. New buys are paused until you review your rules.`,
        steps: [{ label: 'Peak value', value: usd(peak) }, { label: 'Latest value', value: usd(series[series.length - 1]) }, { label: 'Fall from peak', value: `${(dd * 100).toFixed(2)}%`, formula: 'latest ÷ peak − 1' }] });
    }
  }
  if (r.weekly_loss != null && trading > 0) {
    const closed = trades.filter(t => t.exited_at && t.exit_price != null && t.exited_at.slice(0, 10) >= week);
    const pnl = closed.reduce((s, t) => s + (Number(t.exit_price) - t.entry) * t.shares, 0);
    if (-pnl >= trading * r.weekly_loss / 100) hits.push({ key: 'weekly_loss', dedupe: `weekly_loss:${week}`, title: 'Weekly loss limit hit', message: `Closed trades lost ${usd(-pnl)} this week, past ${r.weekly_loss}% of your ${usd(trading)} trading part. Review before the next trade.`,
      steps: [{ label: 'Closed-trade result this week', value: usd(pnl), formula: 'Σ (exit − entry) × shares' }, { label: 'Limit', value: usd(trading * r.weekly_loss / 100), formula: `${usd(trading)} × ${r.weekly_loss}%` }] });
  }
  if (r.rebalance_band != null && priced.length > 1 && value > 0) {
    const target = 1 / priced.length;
    for (const x of priced) {
      const w = x.shares * x.closes[x.closes.length - 1].close / value, gap = (w - target) * 100;
      if (Math.abs(gap) > r.rebalance_band) hits.push({ key: 'rebalance_band', dedupe: `rebalance_band:${x.ticker}:${week}`, title: `${x.ticker} outside its rebalance band`, message: `${x.ticker} is ${(w * 100).toFixed(1)}% of your holdings vs a ${(target * 100).toFixed(1)}% equal-weight target (±${r.rebalance_band} points).`,
        steps: [{ label: 'Weight', value: `${(w * 100).toFixed(2)}%`, formula: 'shares × close ÷ holdings value' }, { label: 'Target', value: `${(target * 100).toFixed(2)}%`, formula: `1 ÷ ${priced.length}` }] });
    }
  }
  if (r.time_limit != null) for (const t of trades.filter(t => !t.exited_at)) {
    const d = weekdays(t.opened_at, now);
    if (d > r.time_limit) hits.push({ key: 'time_limit', dedupe: `time_limit:${t.id}`, title: `${t.ticker} trade past its time limit`, message: `Your ${t.ticker} trade has been open ${d} trading days, past your ${r.time_limit}-day limit.`, steps: [{ label: 'Opened', value: t.opened_at.slice(0, 10) }, { label: 'Weekdays open', value: String(d) }] });
  }
  return hits;
}
