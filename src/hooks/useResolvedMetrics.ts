import { useMemo } from 'react';
import { useSectorPeerStats } from '@/hooks/useSectorPeerStats';
import { useTickerSnapshot } from '@/hooks/useTickerSnapshot';
import { resolveMetrics } from '@/lib/metrics/resolveMetrics';
import type { PriceBar } from '@/lib/decision/priceStats';

/** The single metric source for the stock decision page: peer stats (SEC + 1Y prices) and 5Y verified snapshot bars. */
export function useResolvedMetrics(ticker: string) {
  const peers = useSectorPeerStats(ticker);
  const snap = useTickerSnapshot(ticker, '5Y');
  const bars = (snap.data?.priceBars ?? []) as PriceBar[];
  const metrics = useMemo(() => resolveMetrics(peers.data ?? null, bars), [peers.data, bars]);
  return { metrics, peer: peers.data ?? null, bars, peersLoading: peers.isLoading, barsLoading: snap.isLoading, barsError: !!snap.error, peerError: peers.error };
}
