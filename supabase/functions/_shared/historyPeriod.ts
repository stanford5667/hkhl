export type HistoryPeriod = '90D' | '180D' | '1Y' | '2Y' | '3Y' | '5Y' | 'MAX';

export const HISTORY_PERIODS: { value: HistoryPeriod; label: string }[] = [
  { value: '90D', label: '90 Days' },
  { value: '180D', label: '180 Days' },
  { value: '1Y', label: '1 Year' },
  { value: '2Y', label: '2 Years' },
  { value: '3Y', label: '3 Years' },
  { value: '5Y', label: '5 Years' },
  { value: 'MAX', label: 'All Data' },
];

/** Calendar windows, never a count of trading sessions. MAX has no arbitrary year cap. */
export function historyDateRange(period: HistoryPeriod, now = new Date()) {
  const start = new Date(now);
  if (period === 'MAX') return { startDate: '1970-01-01', endDate: now.toISOString().slice(0, 10) };
  if (period.endsWith('Y')) start.setUTCFullYear(start.getUTCFullYear() - Number.parseInt(period));
  else start.setUTCDate(start.getUTCDate() - Number.parseInt(period));
  return { startDate: start.toISOString().slice(0, 10), endDate: now.toISOString().slice(0, 10) };
}

export function filterHistoryRange<T extends { date: string }>(bars: T[], startDate: string, endDate: string): T[] {
  return bars.filter(bar => bar.date >= startDate && bar.date <= endDate);
}