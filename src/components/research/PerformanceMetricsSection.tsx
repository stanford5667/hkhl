/**
 * PerformanceMetricsSection - Compact metrics display for Overview tab
 */
import { useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { 
  TrendingUp, 
  TrendingDown, 
  BarChart3, 
  Activity, 
  Shield, 
  Target,
  Gauge,
  Calendar,
  RefreshCw
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAssetMetrics, AssetMetrics } from '@/hooks/useAssetMetrics';
import { HISTORY_PERIODS, type HistoryPeriod } from '../../../supabase/functions/_shared/historyPeriod';

interface PerformanceMetricsSectionProps {
  ticker: string;
  compact?: boolean;
  period?: HistoryPeriod;
  onPeriodChange?: (period: HistoryPeriod) => void;
}

const PERIOD_OPTIONS = HISTORY_PERIODS;

interface MetricItemProps {
  label: string;
  value: string;
  trend?: 'good' | 'bad' | 'neutral';
}

function MetricItem({ label, value, trend }: MetricItemProps) {
  const trendStyles = {
    good: 'text-emerald-500',
    bad: 'text-destructive',
    neutral: 'text-foreground',
  };

  return (
    <div className="text-center">
      <span className="text-[6px] text-muted-foreground block leading-tight uppercase">{label}</span>
      <p className={cn(
        "text-xs font-bold tabular-nums leading-tight",
        trend ? trendStyles[trend] : 'text-foreground'
      )}>
        {value}
      </p>
    </div>
  );
}

export function PerformanceMetricsSection({ ticker, compact = false, period: controlledPeriod, onPeriodChange }: PerformanceMetricsSectionProps) {
  const [localPeriod, setLocalPeriod] = useState<HistoryPeriod>('3Y');
  const period = controlledPeriod ?? localPeriod;
  const setPeriod = onPeriodChange ?? setLocalPeriod;
  const { data: metrics, isLoading, isFetching } = useAssetMetrics(ticker, period);

  if (isLoading) {
    return compact ? (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-10" />
        ))}
      </div>
    ) : (
      <Card className="bg-card border-border">
        <CardContent className="p-3">
          <div className="flex items-center justify-between mb-3">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-5 w-20" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="h-12" />
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!metrics) return <p className="text-[10px] text-muted-foreground">Performance unavailable for this range.</p>;

  const formatPercent = (val: number, includeSign = true) => {
    const sign = includeSign && val >= 0 ? '+' : '';
    return `${sign}${val.toFixed(1)}%`;
  };

  const formatRatio = (val: number) => val.toFixed(2);

  // Compact mode - render without Card wrapper
  if (compact) {
    return (
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <div className="flex items-center gap-1">
            <BarChart3 className="h-2.5 w-2.5 text-primary" />
            <span className="text-[8px] font-medium text-muted-foreground">Performance</span>
            {isFetching && <RefreshCw className="h-2 w-2 animate-spin text-muted-foreground" />}
          </div>
          <Select value={period} onValueChange={(v) => setPeriod(v as HistoryPeriod)}>
            <SelectTrigger className="h-4 w-[50px] text-[6px] bg-secondary/50 border-border px-1">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="bg-card border-border z-50">
              {PERIOD_OPTIONS.map(opt => (
                <SelectItem key={opt.value} value={opt.value} className="text-[8px]">
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-2">
          <MetricItem label="Total Return" value={formatPercent(metrics.totalReturn)} trend={metrics.totalReturn >= 0 ? 'good' : 'bad'} />
          <MetricItem label="Annual Return" value={formatPercent(metrics.cagr)} trend={metrics.cagr >= 0 ? 'good' : 'bad'} />
          <MetricItem label="Risk-Adj" value={formatRatio(metrics.sharpeRatio)} trend={metrics.sharpeRatio >= 1 ? 'good' : metrics.sharpeRatio >= 0.5 ? 'neutral' : 'bad'} />
          <MetricItem label="Max Loss" value={`-${metrics.maxDrawdown.toFixed(1)}%`} trend="bad" />
          <MetricItem label="Volatility" value={`${metrics.volatility.toFixed(1)}%`} trend={metrics.volatility < 20 ? 'good' : metrics.volatility > 35 ? 'bad' : 'neutral'} />
          <MetricItem label="Downside" value={formatRatio(metrics.sortinoRatio)} trend={metrics.sortinoRatio >= 1.5 ? 'good' : metrics.sortinoRatio >= 0.8 ? 'neutral' : 'bad'} />
        </div>
      </div>
    );
  }

  return (
    <Card className="bg-card border-border">
      <CardContent className="p-2">
        {/* Header */}
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-1.5">
            <BarChart3 className="h-3 w-3 text-primary" />
            <span className="text-[10px] font-medium">Performance</span>
            {isFetching && <RefreshCw className="h-2 w-2 animate-spin text-muted-foreground" />}
          </div>
          <Select value={period} onValueChange={(v) => setPeriod(v as HistoryPeriod)}>
            <SelectTrigger className="h-4 w-[60px] text-[7px] bg-secondary/50 border-border px-1">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="bg-card border-border z-50">
              {PERIOD_OPTIONS.map(opt => (
                <SelectItem key={opt.value} value={opt.value} className="text-[9px]">
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Metrics Grid - Unified 3x3 */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-2">
          <MetricItem label="Total Return" value={formatPercent(metrics.totalReturn)} trend={metrics.totalReturn >= 0 ? 'good' : 'bad'} />
          <MetricItem label="Annual Return" value={formatPercent(metrics.cagr)} trend={metrics.cagr >= 0 ? 'good' : 'bad'} />
          <MetricItem label="Risk-Adj Return" value={formatRatio(metrics.sharpeRatio)} trend={metrics.sharpeRatio >= 1 ? 'good' : metrics.sharpeRatio >= 0.5 ? 'neutral' : 'bad'} />
          <MetricItem label="Max Loss" value={`-${metrics.maxDrawdown.toFixed(1)}%`} trend="bad" />
          <MetricItem label="Mkt Sensitivity" value={formatRatio(metrics.beta)} trend={metrics.beta > 1.3 ? 'bad' : 'neutral'} />
          <MetricItem label="Volatility" value={`${metrics.volatility.toFixed(1)}%`} trend={metrics.volatility < 20 ? 'good' : metrics.volatility > 35 ? 'bad' : 'neutral'} />
          <MetricItem label="Downside Risk" value={formatRatio(metrics.sortinoRatio)} trend={metrics.sortinoRatio >= 1.5 ? 'good' : metrics.sortinoRatio >= 0.8 ? 'neutral' : 'bad'} />
          <MetricItem label="Best Month" value={formatPercent(metrics.bestMonth)} trend="good" />
          <MetricItem label="Worst Month" value={formatPercent(metrics.worstMonth, false)} trend="bad" />
        </div>
      </CardContent>
    </Card>
  );
}
