import type { RoleResult } from './classifyRole';
import type { FactorScore } from './scoreFactors';
import type { FitResult } from './portfolioFit';

export type CoachStepId = 'role' | 'scorecard' | 'fit' | 'thesis';
export interface CoachOption { id: string; label: string }
export interface CoachStep {
  id: CoachStepId;
  title: string;
  question: string | null;
  options: CoachOption[];
  correct: string | null;
  reasoning: string;
  skipReason: string | null;
}

export function buildCoachSteps(input: { ticker: string; role: RoleResult; valuation: FactorScore; fit: FitResult | null; signedIn: boolean }): CoachStep[] {
  const { ticker, role, valuation, fit } = input;
  const steps: CoachStep[] = [];

  steps.push(role.tier
    ? {
        id: 'role', title: 'Role', question: `Would a PM treat ${ticker} as a core holding or a satellite?`,
        options: [{ id: 'core', label: 'Core' }, { id: 'satellite', label: 'Satellite' }], correct: role.tier,
        reasoning: `${ticker} looks like a ${role.tier} holding: ${role.reasons.slice(0, 3).join(', ')}. Core holdings are the steady base; satellites are smaller, higher-conviction bets.`,
        skipReason: null,
      }
    : { id: 'role', title: 'Role', question: null, options: [], correct: null, reasoning: '', skipReason: `We'll skip this one: missing ${role.missing.join(', ')}.` });

  const pe = valuation.metrics.find(m => m.metric === 'pe');
  steps.push(pe
    ? {
        id: 'scorecard', title: 'Scorecard', question: `Based on the scorecard, is ${ticker} expensive or cheap versus its sector peers?`,
        options: [{ id: 'high', label: 'Expensive' }, { id: 'typical', label: 'About average' }, { id: 'low', label: 'Cheap' }], correct: pe.band,
        reasoning: `Its P/E of ${pe.value.toFixed(1)} is higher than ${Math.round(pe.percentile)}% of ${pe.peerCount} peers. ${pe.band === 'high' ? 'A PM paying up would want the Growth grade to justify it.' : pe.band === 'low' ? 'A PM would check that earnings are not shrinking before calling it cheap.' : 'Valuation is not the deciding factor here, so a PM looks harder at quality and growth.'}`,
        skipReason: null,
      }
    : { id: 'scorecard', title: 'Scorecard', question: null, options: [], correct: null, reasoning: '', skipReason: `We'll skip this one: ${valuation.unavailableReason ?? 'no peer valuation data for this stock.'}` });

  const c = fit?.correlationToPortfolio;
  steps.push(c != null
    ? {
        id: 'fit', title: 'Portfolio fit', question: `Would adding ${ticker} diversify your current portfolio?`,
        options: [{ id: 'yes', label: 'Yes, a lot' }, { id: 'some', label: 'Somewhat' }, { id: 'no', label: 'Barely' }],
        correct: c < 0.5 ? 'yes' : c < 0.8 ? 'some' : 'no',
        reasoning: `Its daily moves have a ${c.toFixed(2)} correlation with your portfolio. Below 0.5 adds real diversification; above 0.8 mostly adds more of what you already own.`,
        skipReason: null,
      }
    : { id: 'fit', title: 'Portfolio fit', question: null, options: [], correct: null, reasoning: '', skipReason: input.signedIn ? "We'll skip this one: add share counts to your holdings to measure fit." : "We'll skip this one: sign in and add holdings to measure fit." });

  steps.push({ id: 'thesis', title: 'Thesis', question: null, options: [], correct: null, reasoning: 'Write down why you would own it and what would prove you wrong, before you commit.', skipReason: null });
  return steps;
}
