import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

export interface ThesisDraft { bull_case: string; bear_case: string; sell_condition: string }
export const EMPTY_THESIS: ThesisDraft = { bull_case: '', bear_case: '', sell_condition: '' };

const FIELDS: { key: keyof ThesisDraft; label: string; placeholder: string }[] = [
  { key: 'bull_case', label: 'Bull case', placeholder: 'Why could this work? e.g. services revenue keeps growing double digits.' },
  { key: 'bear_case', label: 'Bear case', placeholder: 'What could go wrong? e.g. hardware sales stall and margins shrink.' },
  { key: 'sell_condition', label: 'What would prove me wrong?', placeholder: 'A clear exit rule, e.g. two quarters of falling revenue, or a 25% drop from my entry.' },
];

export function ThesisFields({ value, onChange }: { value: ThesisDraft; onChange: (v: ThesisDraft) => void }) {
  return (
    <div className="space-y-3">
      {FIELDS.map(f => (
        <div key={f.key} className="space-y-1">
          <Label htmlFor={`thesis-${f.key}`} className="text-xs">{f.label}</Label>
          <Textarea id={`thesis-${f.key}`} rows={2} maxLength={1000} value={value[f.key]} placeholder={f.placeholder}
            onChange={e => onChange({ ...value, [f.key]: e.target.value })} className="text-sm" />
        </div>
      ))}
    </div>
  );
}

export const isThesisEmpty = (t: ThesisDraft) => !t.bull_case.trim() && !t.bear_case.trim() && !t.sell_condition.trim();
