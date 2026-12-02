export type PeerMetric = 'pe' | 'revenue_growth' | 'eps_growth' | 'net_margin' | 'roe' | 'momentum_6m' | 'volatility_1y' | 'max_drawdown_1y';
export type FactorId = 'quality' | 'valuation' | 'growth' | 'momentum' | 'risk';
export type Grade = 'A' | 'B' | 'C' | 'D' | 'F';
export type Band = 'high' | 'typical' | 'low';

export interface PeerStatsResponse {
  available: boolean;
  fetchedAt?: string;
  fundamentalInputs?: { source: string; period: string | null; year: number | null; rev: number | null; revPrev: number | null; ni: number | null; equity: number | null; eps: number | null; epsPrev: number | null; price: number | null; priceDate: string | null };
  sector: string | null;
  reason?: string;
  own: Partial<Record<PeerMetric | 'beta_1y', number | null>>;
  peHistory: { endDate: string; eps: number; pe: number; price?: number; priceDate?: string }[];
  currentPe: number | null;
  stats?: Partial<Record<PeerMetric, { peerCount: number; values: number[]; asOf: string }>>;
  fundamentalsYear?: number | null;
}

export const MIN_PEERS = 10;
export const DEFAULT_LIMITS = { single: 0.10, sector: 0.25, industry: 0.15 } as const;
