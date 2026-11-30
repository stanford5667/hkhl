import { BarChart3, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ExperienceLevel } from '@/hooks/useExperienceLevel';
import { MetricExplainer } from '@/components/education/MetricExplainer';
import { describeMetric, type FactorScore } from '@/lib/evaluation/scoreFactors';
import type { FactorId, PeerStatsResponse } from '@/lib/evaluation/types';
import type { GlossaryId } from '@/data/metricGlossary';
import { PanelShell } from './PanelShell';

const FACTOR_LABEL: Record<FactorId, { pro: string; plain: string; hint: string }> = {
  quality: { pro: 'Quality', plain: 'Business quality', hint: 'A = more profitable than peers' },
  valuation: { pro: 'Valuation', plain: 'Price', hint: 'A = cheaper than peers' },
  growth: { pro: 'Growth', plain: 'Growth', hint: 'A = growing faster than peers' },
  momentum: { pro: 'Momentum', plain: 'Recent trend', hint: 'A = stronger 6-month trend than peers' },
  risk: { pro: 'Risk', plain: 'Steadiness', hint: 'A = calmer than peers' },
};

const gradeColor = (g: string | null) =>
  g === 'A' || g === 'B' ? 'text-success border-success/40 bg-success/10'
    : g === 'C' ? 'text-primary border-primary/40 bg-primary/10'
      : g ? 'text-destructive border-destructive/40 bg-destructive/10' : 'text-muted-foreground border-border bg-secondary/40';

export function ScorecardPanel({ factors, data, isLoading, error, level, highlighted }: {
  factors: FactorScore[]; data: PeerStatsResponse | undefined; isLoading: boolean; error: unknown; level: ExperienceLevel; highlighted?: boolean;
}) {
  const summary = factors.filter(f => f.grade).map(f => `${FACTOR_LABEL[f.factor].pro} ${f.grade}`).join(' · ') || 'Peer data unavailable';
  return (
    <PanelShell step={2} title="Scorecard vs peers" icon={<BarChart3 className="h-4 w-4" />} summary={summary} highlighted={highlighted}>
      {isLoading ? (
        <div className="flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Comparing with sector peers… the first look at a sector can take up to a minute.</div>
      ) : error ? (
        <p className="text-xs text-muted-foreground">Peer comparison couldn't load right now. Nothing is shown rather than guessing.</p>
      ) : (
        <div className="space-y-4">
          <p className="text-[11px] text-muted-foreground">
            {data?.available ? `Graded against ${data.sector} peers and the stock's own history${data.fundamentalsYear ? `, using calendar ${data.fundamentalsYear} filings` : ''}. Grades are relative, not absolute.` : data?.reason}
          </p>
          {factors.map(f => {
            const L = FACTOR_LABEL[f.factor];
            return (
              <div key={f.factor} className="space-y-1.5">
                <div className="flex items-center gap-3">
                  <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-md border text-sm font-bold', gradeColor(f.grade))}>{f.grade ?? '—'}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-sm font-medium">{level === 'beginner' ? L.plain : L.pro}</span>
                      <span className="text-[10px] text-muted-foreground">{L.hint}</span>
                    </div>
                    {f.goodness != null && (
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                        <div className="h-full rounded-full bg-primary" style={{ width: `${Math.max(3, f.goodness)}%` }} />
                      </div>
                    )}
                  </div>
                </div>
                {f.unavailableReason && <p className="pl-11 text-[11px] text-muted-foreground">{f.unavailableReason}</p>}
                {f.metrics.map(m => {
                  const sentence = describeMetric(m, data?.sector ?? null, data?.peHistory, data?.currentPe);
                  return (
                    <div key={m.metric} className="space-y-1 pl-11">
                      {level !== 'intermediate' && <p className="text-xs text-foreground">{sentence}</p>}
                      <MetricExplainer id={m.metric as GlossaryId} level={level} band={m.band} context={sentence} />
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      )}
    </PanelShell>
  );
}
