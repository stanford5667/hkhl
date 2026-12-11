import { useState } from 'react';
import { ChevronDown, Download, Flag } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { useAuth } from '@/contexts/AuthContext';
import { useExperienceLevel } from '@/hooks/useExperienceLevel';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import type { QuestionView } from '@/lib/decision/questionSets';
import { auditCsv, auditSources, SOURCE_LABEL, type Audit, type SourceKind, type AuditInput } from '@/lib/decision/provenance';

export function SourceBadge({ kind }: { kind: SourceKind }) {
  return <span className="inline-flex shrink-0 rounded border border-border bg-secondary/40 px-2 py-0.5 text-xs font-medium text-foreground">{SOURCE_LABEL[kind]}</span>;
}
/** Standard/Learn wording for provider names; Pro keeps the technical source names. */
export function plainSource(source: string, pro: boolean) {
  if (pro) return source;
  return source.replace(/SEC EDGAR XBRL annual frames/g, 'SEC company annual reports').replace(/\bXBRL\s*/g, '').replace(/\bCY(\d{4})Q4\b/g, 'year-end $1').replace(/\bCY(\d{4})\b/g, 'calendar $1');
}

export function auditSourceLine(audit: Audit) {
  const providers = audit.steps.filter(s => s.kind === 'provider' && s.value !== '—').map(s => s.source);
  return [...new Set(providers)].join(' · ') || audit.steps.find(s => s.kind === 'user')?.source || 'Not available yet';
}
const time = (value?: string) => !value ? 'Time not supplied' : value.length === 10 ? `${value} (close date; time not supplied)` : Number.isNaN(Date.parse(value)) ? value : new Date(value).toLocaleString('en-US', { timeZone: 'UTC', dateStyle: 'medium', timeStyle: 'short' }) + ' UTC';

export function AuditView({ ticker, q, onClose, onAuth, onAnswer, questions }: {
  ticker: string; q: QuestionView; onClose: () => void; onAuth: () => void;
  onAnswer: (id: string) => void; questions: QuestionView[];
}) {
  const { user } = useAuth();
  const pro = useExperienceLevel().level === 'pro';
  const [report, setReport] = useState(false);
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);
  const a = q.audit;
  const index = questions.findIndex(x => x.id === q.id);
  const download = () => {
    const url = URL.createObjectURL(new Blob([auditCsv(a)], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a'); link.href = url;
    link.download = `${ticker}_${q.id}_${a.computedAt.slice(0, 10)}.csv`; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const submit = async () => {
    if (!user) { onAuth(); return; }
    if (!note.trim() || sending) return;
    setSending(true);
    try {
      const { error } = await supabase.from('data_reports').insert({ user_id: user.id, ticker, answer_id: q.id, value_shown: a.result, note: note.trim() });
      if (error) throw error;
      toast.success('Problem reported. Thank you.'); setReport(false); setNote('');
    } catch { toast.error('Your report could not be sent. Please try again.'); }
    finally { setSending(false); }
  };
  return <section aria-label={`Check the math: ${q.title}`} className="min-w-0 space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-sm font-bold text-foreground">CHECK THE MATH</h2>
      <Button variant="outline" size="sm" onClick={onClose}>← Back to chart</Button>
    </div>
    <h3 className="text-xl font-semibold text-foreground">{q.title}</h3>
    <div className="space-y-2 border-y border-border py-4">
      <p className="break-words font-mono text-2xl text-foreground">{a.result}</p>
      <p className="text-sm text-foreground">{a.rule}</p>
      <p className="text-xs text-muted-foreground">Calculated {time(a.computedAt)} · method {a.methodVersion}</p>
    </div>
    <ol className="space-y-3 md:hidden">
      {a.steps.map((s, i) => <li key={i} className="rounded-lg border border-border p-3 text-xs">
        <div className="flex items-start justify-between gap-2"><h4 className="font-semibold">{i + 1}. {s.label}</h4><SourceBadge kind={s.kind} /></div>
        {s.formula && <p className="mt-2 break-words font-mono text-muted-foreground">{s.formula}</p>}
        <p className="mt-2 break-words font-mono text-sm">= {s.value === '—' ? '— · Not available yet' : s.value}</p>
        <p className="mt-2 break-words text-muted-foreground">{plainSource(s.source, pro)} · {time(s.asOf)}</p>
      </li>)}
    </ol>
    <div className="hidden max-h-[480px] overflow-auto rounded-lg border border-border md:block">
      <table className="w-full text-left text-xs">
        <thead className="sticky top-0 bg-background"><tr className="border-b border-border"><th className="p-2">#</th><th className="p-2">Step</th><th className="p-2">Value</th><th className="p-2">Type</th><th className="p-2">Source and time</th></tr></thead>
        <tbody>{a.steps.map((s, i) => <tr key={i} className="border-b border-border align-top">
          <td className="p-2 font-mono">{i + 1}</td><td className="min-w-[180px] max-w-[340px] p-2"><span className="font-medium">{s.label}</span>{s.formula && <p className="mt-1 break-words font-mono text-muted-foreground">{s.formula}</p>}</td>
          <td className="min-w-[100px] max-w-[260px] break-words p-2 font-mono">{s.value === '—' ? '— · Not available yet' : s.value}</td><td className="p-2"><SourceBadge kind={s.kind} /></td>
          <td className="min-w-[180px] max-w-[320px] break-words p-2">{plainSource(s.source, pro)}<p className="mt-1 text-muted-foreground">{time(s.asOf)}</p></td>
        </tr>)}</tbody>
      </table>
    </div>
    <div className="grid gap-4 md:grid-cols-2">
      <div className="rounded-lg border border-border p-4"><h4 className="text-sm font-bold">How we work it out</h4><p className="mt-2 text-sm text-muted-foreground">{a.method}</p></div>
      <div className="rounded-lg border border-border p-4"><h4 className="text-sm font-bold">Check it yourself</h4><p className="mt-2 text-sm text-muted-foreground">{a.verify}</p></div>
    </div>
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" onClick={download}><Download />Download the data (CSV)</Button>
      <Button variant="outline" className="h-auto whitespace-normal py-2 text-left" onClick={() => user ? setReport(true) : onAuth()}><Flag />Report a problem with this number</Button>
    </div>
    <div className="flex justify-between gap-2">
      <Button variant="outline" size="sm" disabled={index <= 0} onClick={() => { const prev = questions[index - 1]; if (prev) onAnswer(prev.id); }}>Previous answer</Button>
      <Button variant="outline" size="sm" disabled={index >= questions.length - 1} onClick={() => { const next = questions[index + 1]; if (next) onAnswer(next.id); }}>Next answer</Button>
    </div>
    <Dialog open={report} onOpenChange={setReport}>
      <DialogContent><DialogHeader><DialogTitle>Report this number</DialogTitle><DialogDescription>{ticker} · {q.title} · {a.result}</DialogDescription></DialogHeader>
        <label htmlFor="number-report" className="text-sm">What looks wrong?</label>
        <Textarea id="number-report" value={note} maxLength={4000} onChange={e => setNote(e.target.value)} />
        <Button variant="outline" onClick={submit} disabled={sending || !note.trim()}>{sending ? 'Sending…' : 'Submit report'}</Button>
      </DialogContent>
    </Dialog>
  </section>;
}

export function SourcesTable({ questions, extra = [] }: { questions: QuestionView[]; extra?: AuditInput[] }) {
  const pro = useExperienceLevel().level === 'pro';
  const sources = [...extra, ...auditSources(questions.map(q => q.audit))];
  return <section className="border-t border-border pt-5" aria-label="Where each number comes from">
    <Collapsible>
    <h2>
      <CollapsibleTrigger asChild>
        <Button variant="ghost" className="group h-auto w-full justify-between gap-3 whitespace-normal px-0 py-2 text-left text-lg font-semibold text-foreground focus-visible:ring-2">
          <span>Where each number comes from</span>
          <ChevronDown className="h-5 w-5 shrink-0 transition-transform motion-reduce:transition-none group-data-[state=open]:rotate-180" aria-hidden="true" />
        </Button>
      </CollapsibleTrigger>
    </h2>
    <CollapsibleContent>
    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground"><SourceBadge kind="provider" />Reported input <SourceBadge kind="calculated" />Worked out from inputs <SourceBadge kind="user" />Your saved input</div>
    <p className="mt-2 text-xs text-muted-foreground">Tap any answer, then Check the math, to see every input, step and timestamp.</p>
    <table className="mt-4 w-full table-fixed text-left text-xs"><thead><tr className="border-b border-border"><th className="w-2/5 py-2 pr-3">Data point</th><th className="py-2">Type · Source and as-of</th></tr></thead>
      <tbody>{sources.map((s, i) => <tr key={i} className="border-b border-border align-top"><td className="break-words py-2 pr-3">{s.label}<p className="font-mono text-muted-foreground">{s.value}</p></td><td className="space-y-1 break-words py-2"><SourceBadge kind={s.kind} /><p>{plainSource(s.source, pro)}</p><p className="text-muted-foreground">{time(s.asOf)}</p></td></tr>)}</tbody>
    </table>
    </CollapsibleContent>
    </Collapsible>
  </section>;
}