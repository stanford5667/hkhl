import { Button } from '@/components/ui/button';
import type { QuestionView } from '@/lib/decision/questionSets';
export function PastDropsPanel({ q, pro, onAudit }: { q: QuestionView; pro: boolean; onAudit: () => void }) {
  const stop = q.audit.steps.find(s => s.label === 'Fell to sell-if first')?.value;
  const history = q.audit.steps.find(s => s.label === 'Enough history to trust?')?.value;
  return <section className="mt-3 space-y-2 border-t border-border py-3" aria-label="Past drops">
    <h3 className="text-sm font-semibold">{q.title}</h3><p className="text-xs text-muted-foreground">{q.answer}</p>
    <dl className="grid grid-cols-2 gap-3 xl:grid-cols-4 text-xs">{[...q.tiles, { label: pro ? 'Hit stop first' : 'Fell to your sell-if price first', value: stop ?? '—' }, { label: pro ? 'Edge check' : 'Enough history to trust?', value: history ?? '—' }].map(t => <div key={t.label}><dt className="text-muted-foreground">{t.label}</dt><dd className="mt-1 font-mono text-sm">{t.value === '—' ? '— · Not available yet' : t.value}</dd></div>)}</dl>
    <p className="text-xs text-muted-foreground">{q.forDecision}</p><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs text-muted-foreground">{q.evidence}</p><Button variant="outline" size="sm" onClick={onAudit}>Check the math ▸</Button></div>
  </section>;
}
