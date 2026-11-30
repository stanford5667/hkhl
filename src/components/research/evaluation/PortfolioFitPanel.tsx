import { Link } from 'react-router-dom';
import { AlertTriangle, Loader2, PieChart } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { ExperienceLevel } from '@/hooks/useExperienceLevel';
import type { FitResult } from '@/lib/evaluation/portfolioFit';
import { DEFAULT_LIMITS, type Band } from '@/lib/evaluation/types';
import { MetricExplainer } from '@/components/education/MetricExplainer';
import { PanelShell } from './PanelShell';

const pct = (x: number | null, d = 1) => (x == null ? '—' : `${(x * 100).toFixed(d)}%`);

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-md bg-secondary/30 p-2.5">
      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="text-base font-semibold tabular-nums">{value}</p>
      {sub && <p className="text-[10px] text-muted-foreground">{sub}</p>}
    </div>
  );
}

export function PortfolioFitPanel({ ticker, sector, signedIn, hasHoldings, unsized, fit, isLoading, level, highlighted, onAddToPortfolio }: {
  ticker: string; sector: string | null; signedIn: boolean; hasHoldings: boolean; unsized: number; fit: FitResult | null; isLoading: boolean;
  level: ExperienceLevel; highlighted?: boolean; onAddToPortfolio?: () => void;
}) {
  const empty = (msg: string, cta?: React.ReactNode) => (
    <PanelShell step={3} title="Portfolio fit" icon={<PieChart className="h-4 w-4" />} summary={msg} highlighted={highlighted}>
      <div className="space-y-2 text-xs text-muted-foreground">
        <p className="text-foreground">{msg}</p>
        <p>A great stock can still be a poor addition. Professional managers ask how a new position moves with what they already own, how much of one sector they'd hold, and how large it can be before one mistake hurts the whole portfolio.</p>
        <p>Default limits until you set your own: {pct(DEFAULT_LIMITS.single, 0)} per position, {pct(DEFAULT_LIMITS.sector, 0)} per sector.</p>
        {cta}
      </div>
    </PanelShell>
  );
  if (!signedIn) return empty('Sign in to see how this stock fits your portfolio.', <Button asChild size="sm"><Link to="/auth" state={{ returnTo: `/stock/${ticker}` }}>Sign in</Link></Button>);
  if (isLoading) return <PanelShell step={3} title="Portfolio fit" icon={<PieChart className="h-4 w-4" />} highlighted={highlighted}><div className="flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Measuring fit against your holdings…</div></PanelShell>;
  if (!hasHoldings) return empty(unsized > 0 ? `You have ${unsized} holding${unsized > 1 ? 's' : ''} without a share count, so fit can't be measured yet.` : 'You have no holdings with share counts yet.',
    onAddToPortfolio && <Button size="sm" variant="outline" onClick={onAddToPortfolio}>Add to portfolio with shares</Button>);
  if (!fit) return empty('Not enough shared price history between this stock and your holdings to measure fit.');

  const corr = fit.correlationToPortfolio;
  const corrBand: Band | null = corr == null ? null : corr >= 0.8 ? 'high' : corr < 0.5 ? 'low' : 'typical';
  const sectorBand: Band = fit.sectorWeightAfter > DEFAULT_LIMITS.sector ? 'high' : fit.sectorWeightBefore < 0.05 ? 'low' : 'typical';
  const volDelta = fit.volAfter != null && fit.volBefore != null ? fit.volAfter - fit.volBefore : null;
  return (
    <PanelShell step={3} title="Portfolio fit" icon={<PieChart className="h-4 w-4" />} summary={`Suggested size ${pct(fit.suggestedWeight)} · correlation ${corr?.toFixed(2) ?? '—'}`} highlighted={highlighted}>
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label="Correlation" value={corr?.toFixed(2) ?? '—'} sub={fit.topCorrelations[0] ? `closest: ${fit.topCorrelations[0].ticker} ${fit.topCorrelations[0].correlation.toFixed(2)}` : undefined} />
          <Stat label={`${sector ?? 'Sector'} weight`} value={`${pct(fit.sectorWeightBefore, 0)} → ${pct(fit.sectorWeightAfter, 0)}`} />
          <Stat label="Portfolio volatility" value={`${pct(fit.volBefore)} → ${pct(fit.volAfter)}`} sub={volDelta != null ? `${volDelta >= 0 ? '+' : ''}${(volDelta * 100).toFixed(1)} pts` : undefined} />
          <Stat label="Max drawdown (1Y)" value={`${pct(fit.mddBefore)} → ${pct(fit.mddAfter)}`} />
        </div>
        <div className="rounded-md border border-primary/30 bg-primary/5 p-3">
          <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Suggested starting size</p>
          <p className="text-xl font-bold text-primary">{pct(fit.suggestedWeight)} <span className="text-xs font-normal text-muted-foreground">of a {fit.totalValue.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })} portfolio ≈ {(fit.suggestedWeight * fit.totalValue / (1 - fit.suggestedWeight)).toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })}</span></p>
          <p className="text-[11px] text-muted-foreground">{fit.sizingNote} An example of how a PM sizes risk, not a recommendation.</p>
        </div>
        {fit.warnings.map(w => <p key={w} className="flex gap-1.5 text-xs text-warning"><AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />{w}</p>)}
        {fit.missingPrices.length > 0 && <p className="text-[11px] text-muted-foreground">Left out (no price history): {fit.missingPrices.join(', ')}.</p>}
        <div className="space-y-2">
          <MetricExplainer id="correlation" level={level} band={corrBand} context={corr != null ? `${corr.toFixed(2)} with your portfolio: ${corrBand === 'high' ? 'it mostly moves like what you already own' : corrBand === 'low' ? 'it moves fairly independently of your holdings' : 'partial overlap with your holdings'}.` : null} />
          <MetricExplainer id="sector_concentration" level={level} band={sectorBand} context={`${sector ?? 'This sector'} would be ${pct(fit.sectorWeightAfter, 0)} of your portfolio versus a ${pct(DEFAULT_LIMITS.sector, 0)} limit.`} />
          <MetricExplainer id="position_size" level={level} band={fit.suggestedWeight >= 0.08 ? 'high' : fit.suggestedWeight <= 0.03 ? 'low' : 'typical'} context={`${pct(fit.suggestedWeight)} keeps this position's risk near an average holding's.`} />
          <MetricExplainer id="portfolio_volatility" level={level} band={volDelta == null ? null : volDelta > 0.005 ? 'high' : volDelta < -0.005 ? 'low' : 'typical'} context={volDelta != null ? `Adding it would ${volDelta > 0 ? 'raise' : 'lower'} yearly swings by ${Math.abs(volDelta * 100).toFixed(1)} points.` : null} />
        </div>
      </div>
    </PanelShell>
  );
}
