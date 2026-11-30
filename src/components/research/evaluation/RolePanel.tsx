import { Compass } from 'lucide-react';
import type { RoleResult } from '@/lib/evaluation/classifyRole';
import type { ExperienceLevel } from '@/hooks/useExperienceLevel';
import { MetricExplainer } from '@/components/education/MetricExplainer';
import { PanelShell } from './PanelShell';

const STYLE_LABEL: Record<string, string> = { growth: 'Growth', value: 'Value', income: 'Income', defensive: 'Defensive', cyclical: 'Cyclical', blend: 'Blend' };

export function RolePanel({ role, level, highlighted }: { role: RoleResult; level: ExperienceLevel; highlighted?: boolean }) {
  const headline = role.tier
    ? `${role.tier === 'core' ? 'Core' : 'Satellite'}${role.style ? ` · ${STYLE_LABEL[role.style]}` : ''} holding`
    : 'Not enough data to classify';
  const why = role.tier
    ? `Why: ${role.reasons.join('; ')}.`
    : `Missing: ${role.missing.join(', ')}.`;
  return (
    <PanelShell step={1} title="Role" icon={<Compass className="h-4 w-4" />} summary={headline} highlighted={highlighted}>
      <p className="text-lg font-semibold text-foreground">{headline}</p>
      <p className="mt-1 text-xs text-muted-foreground">{why}</p>
      {role.tier && !role.style && <p className="mt-1 text-[11px] text-muted-foreground">Style not classified: {role.missing.join(', ')} unavailable.</p>}
      <p className="mt-1 text-[11px] text-muted-foreground">Income style can't be assessed yet: dividend data isn't available here.</p>
      <div className="mt-3">
        <MetricExplainer id="role" level={level} band={role.tier === 'core' ? 'high' : role.tier === 'satellite' ? 'low' : null}
          context={role.tier ? `Based on size, market sensitivity and profitability it fits the ${role.tier} bucket.` : null} />
      </div>
    </PanelShell>
  );
}
