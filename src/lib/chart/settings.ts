import { INDICATORS, MAX_INDICATORS, type IndicatorSpec } from './indicators';

export type ChartType = 'candles' | 'line' | 'area' | 'bars' | 'heikin';
export type ScaleMode = 'linear' | 'log' | 'pct';
export interface ChartSettings { type: ChartType; scale: ScaleMode; indicators: IndicatorSpec[]; compare: string[]; events: boolean }

export const DEFAULT_CHART_SETTINGS: ChartSettings = {
  type: 'candles', scale: 'linear', events: true, compare: [],
  indicators: [{ id: 'sma-50', kind: 'sma', length: 50 }, { id: 'volume', kind: 'volume' }],
};

/** Accepts stored JSON from any version and returns valid settings. */
export function sanitizeSettings(raw: unknown): ChartSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<ChartSettings>;
  const d = DEFAULT_CHART_SETTINGS;
  const indicators = Array.isArray(r.indicators)
    ? r.indicators.filter(i => i && typeof i === 'object' && Object.prototype.hasOwnProperty.call(INDICATORS, i.kind)).map(i => ({ id: String(i.id ?? i.kind), kind: i.kind, ...(Number.isFinite(Number(i.length)) && Number(i.length) > 0 ? { length: Math.min(500, Math.max(2, Math.round(Number(i.length)))) } : {}) })).slice(0, MAX_INDICATORS)
    : d.indicators;
  return {
    type: (['candles', 'line', 'area', 'bars', 'heikin'] as const).includes(r.type as ChartType) ? r.type as ChartType : d.type,
    scale: (['linear', 'log', 'pct'] as const).includes(r.scale as ScaleMode) ? r.scale as ScaleMode : d.scale,
    events: typeof r.events === 'boolean' ? r.events : d.events,
    compare: Array.isArray(r.compare) ? [...new Set(r.compare.filter(s => typeof s === 'string' && /^[A-Z.\-]{1,10}$/.test(s)))].slice(0, 3) : [],
    indicators,
  };
}
