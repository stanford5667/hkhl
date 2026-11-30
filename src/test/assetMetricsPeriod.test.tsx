import { describe, it, expect, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { PropsWithChildren } from 'react';
import { useAssetMetrics } from '@/hooks/useAssetMetrics';

const snapshotMock = vi.hoisted(() => vi.fn());
vi.mock('@/hooks/useTickerSnapshot', () => ({ useTickerSnapshot: snapshotMock }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: () => {
    const query = { select: () => query, eq: () => query, gte: () => query, lte: () => query, order: () => query, range: async () => ({ data: [], error: null }) };
    return query;
  } },
}));

describe('performance uses the selected snapshot history', () => {
  it('recalculates returns when the selected year range changes', async () => {
    snapshotMock.mockImplementation((_ticker, period) => ({
      isSuccess: true,
      data: { meta: { endDate: '2026-11-27' }, priceBars: Array.from({ length: 22 }, (_, index) => ({
        date: `2026-11-${String(index + 1).padStart(2, '0')}`,
        close: 100 + index * (period === '1Y' ? 1 : 2),
      })) },
    }));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: PropsWithChildren) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    const { result, rerender } = renderHook(({ period }: { period: '1Y' | '5Y' }) => useAssetMetrics('INTC', period), { wrapper, initialProps: { period: '1Y' } });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.totalReturn).toBeCloseTo(21, 8);
    rerender({ period: '5Y' });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.totalReturn).toBeCloseTo(42, 8);
    expect(snapshotMock).toHaveBeenCalledWith('INTC', '5Y');
    client.clear();
  });
});