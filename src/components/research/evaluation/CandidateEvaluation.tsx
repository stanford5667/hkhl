import { useMemo, useState } from 'react';
import { GraduationCap, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { useExperienceLevel } from '@/hooks/useExperienceLevel';
import { useSectorPeerStats } from '@/hooks/useSectorPeerStats';
import { usePortfolioFit } from '@/hooks/usePortfolioFit';
import type { ComprehensiveFundamentals } from '@/hooks/useComprehensiveFundamentals';
import { classifyRole } from '@/lib/evaluation/classifyRole';
import { scoreFactor } from '@/lib/evaluation/scoreFactors';
import { buildCoachSteps, type CoachStepId } from '@/lib/evaluation/coachQuestions';
import type { FactorId } from '@/lib/evaluation/types';
import { ExperienceLevelToggle } from '@/components/education/ExperienceLevelToggle';
import { RolePanel } from './RolePanel';
import { ScorecardPanel } from './ScorecardPanel';
import { PortfolioFitPanel } from './PortfolioFitPanel';
import { ThesisPanel } from './ThesisPanel';
import { CoachMode } from './coach/CoachMode';

const FACTORS: FactorId[] = ['quality', 'valuation', 'growth', 'momentum', 'risk'];

export function CandidateEvaluation({ ticker, sector, marketCap, fundamentals, onAddToPortfolio }: {
  ticker: string; sector?: string | null; marketCap?: number | null; fundamentals: ComprehensiveFundamentals; onAddToPortfolio?: () => void;
}) {
  const { user } = useAuth();
  const { level, setLevel } = useExperienceLevel();
  const peers = useSectorPeerStats(ticker);
  const peerSector = peers.data?.sector ?? sector ?? null;
  const fit = usePortfolioFit(ticker, peers.data?.sector ?? null);
  const [coachOpen, setCoachOpen] = useState(false);
  const [focus, setFocus] = useState<CoachStepId | null>(null);

  const role = useMemo(() => classifyRole({
    marketCap: marketCap ?? fundamentals.marketCap, beta: peers.data?.own?.beta_1y ?? fundamentals.beta, pe: fundamentals.pe,
    netMargin: fundamentals.netMargin, revenueGrowth: fundamentals.revenueGrowthYoY, epsGrowth: fundamentals.epsGrowthYoY, sector: peerSector,
  }), [marketCap, fundamentals, peerSector, peers.data]);
  const factors = useMemo(() => FACTORS.map(f => scoreFactor(f, peers.data)), [peers.data]);
  const steps = useMemo(() => buildCoachSteps({ ticker, role, valuation: factors[1], fit: fit.fit, signedIn: !!user }), [ticker, role, factors, fit.fit, user]);

  return (
    <section aria-labelledby="candidate-eval" className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="mr-auto">
          <h2 id="candidate-eval" className="text-lg font-bold text-foreground">Candidate evaluation</h2>
          <p className="text-xs text-muted-foreground">How a portfolio manager would decide whether {ticker} belongs in a portfolio. Educational, not advice.</p>
        </div>
        <ExperienceLevelToggle value={level} onChange={setLevel} />
        {!coachOpen && <Button size="sm" variant={level === 'beginner' ? 'default' : 'outline'} onClick={() => { setCoachOpen(true); setFocus(steps[0].id); }}><GraduationCap className="mr-1 h-4 w-4" />Evaluate with a coach</Button>}
      </div>
      {level === 'beginner' && !coachOpen && (
        <p className="flex items-center gap-1.5 rounded-md bg-primary/10 px-3 py-2 text-xs text-foreground"><Sparkles className="h-3.5 w-3.5 text-primary" />New to this? The coach walks you through each step and checks your reasoning.</p>
      )}
      {coachOpen && <CoachMode ticker={ticker} steps={steps} onFocus={setFocus} onClose={() => setCoachOpen(false)} />}
      <div className="grid grid-cols-1 items-start gap-3 lg:grid-cols-2">
        <RolePanel role={role} level={level} highlighted={focus === 'role'} />
        <ScorecardPanel factors={factors} data={peers.data} isLoading={peers.isLoading} error={peers.error} level={level} highlighted={focus === 'scorecard'} />
        <PortfolioFitPanel ticker={ticker} sector={peers.data?.sector ?? null} signedIn={!!user} hasHoldings={fit.holdings.some(h => h.ticker !== ticker)}
          unsized={fit.unsized} fit={fit.fit} isLoading={!!user && fit.isLoading} level={level} highlighted={focus === 'fit'} onAddToPortfolio={onAddToPortfolio} />
        <ThesisPanel ticker={ticker} highlighted={focus === 'thesis'} />
      </div>
    </section>
  );
}
