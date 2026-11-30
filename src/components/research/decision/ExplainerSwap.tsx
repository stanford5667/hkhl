import { Line, LineChart, ReferenceDot, ResponsiveContainer, XAxis, YAxis } from 'recharts';
import { getGlossary, type GlossaryId } from '@/data/metricGlossary';
import type { ExplainerId } from '@/lib/decision/questionSets';
import type { DrawdownPath, PriceBar } from '@/lib/decision/priceStats';
import { sinceDate } from '@/lib/decision/priceStats';
import { pct, shortDate, usd } from '@/lib/decision/format';

export const EXPLAINER_LINK: Record<ExplainerId, string> = {
  drawdown: 'What does "worst drop" mean?', volatility: 'What does "volatility" mean?', beta: 'What does "beta" mean?', pe: 'What does "P/E" mean?',
};
const GLOSSARY: Record<Exclude<ExplainerId, 'drawdown'>, GlossaryId> = { volatility: 'volatility_1y', beta: 'beta', pe: 'pe' };

export function ExplainerSwap({ id, drawdown, bars, amount, onBack }: { id: ExplainerId; drawdown: DrawdownPath | null; bars: PriceBar[]; amount: number; onBack: () => void }) {
  return (
    <div className="space-y-3" role="region" aria-label={EXPLAINER_LINK[id]}>
      {id === 'drawdown' ? <Drawdown d={drawdown} bars={bars} amount={amount} /> : <Glossary id={GLOSSARY[id]} />}
      <button type="button" onClick={onBack} className="text-sm font-medium text-cta underline-offset-2 hover:underline">← Back to comparison</button>
    </div>
  );
}

function Glossary({ id }: { id: GlossaryId }) {
  const g = getGlossary(id);
  return (
    <ul className="space-y-1.5 text-sm text-foreground">
      <li><strong>What it is:</strong> {g.definition}</li>
      <li><strong>How a PM uses it:</strong> {g.pmUsage.typical}</li>
      {g.commonMistake && <li><strong>Common mistake:</strong> {g.commonMistake}</li>}
      <li className="text-muted-foreground">History, not a forecast.</li>
    </ul>
  );
}

function Drawdown({ d, bars, amount }: { d: DrawdownPath | null; bars: PriceBar[]; amount: number }) {
  if (!d) return <p className="text-sm text-muted-foreground">Not enough price history to show its worst drop.</p>;
  const path = sinceDate(bars, d.peak.date);
  const atLow = amount * (d.low.price / d.peak.price), now = amount * (d.now.price / d.peak.price);
  return (
    <>
      <div className="h-[110px]">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={path} margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
            <XAxis dataKey="date" hide /><YAxis domain={['auto', 'auto']} hide />
            <Line dataKey="close" stroke="hsl(var(--cta))" dot={false} strokeWidth={1.5} isAnimationActive={false} />
            <ReferenceDot x={d.peak.date} y={d.peak.price} r={4} fill="hsl(var(--success))" stroke="none" />
            <ReferenceDot x={d.low.date} y={d.low.price} r={4} fill="hsl(var(--destructive))" stroke="none" />
            <ReferenceDot x={d.now.date} y={d.now.price} r={4} fill="hsl(var(--foreground))" stroke="none" />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="text-xs text-muted-foreground">Peak {usd(d.peak.price, 2)} on {shortDate(d.peak.date)} → low {usd(d.low.price, 2)} on {shortDate(d.low.date)} → now {usd(d.now.price, 2)}</p>
      <ul className="space-y-1.5 text-sm text-foreground">
        <li><strong>What it is:</strong> the biggest fall from a high to a later low (maximum drawdown): {pct(d.depth * 100)}.</li>
        <li>{usd(amount)} bought at the peak shrank to {usd(atLow)} at the low.</li>
        <li>Today it's worth {usd(now)}{d.belowPeakNow < 0 ? `, still ${pct(Math.abs(d.belowPeakNow) * 100, 0, false)} below the peak` : ', back above the peak'}.</li>
        <li><strong>Why it matters:</strong> selling near the low turns a temporary drop into a permanent loss.</li>
        <li className="text-muted-foreground">History, not a forecast.</li>
      </ul>
    </>
  );
}
