import { useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { EMPTY_THESIS, ThesisFields, isThesisEmpty, type ThesisDraft } from './ThesisFields';

export function ThesisDialog({ open, onOpenChange, ticker, onSave }: { open: boolean; onOpenChange: (o: boolean) => void; ticker: string; onSave: (t: ThesisDraft) => Promise<void> }) {
  const [draft, setDraft] = useState<ThesisDraft>(EMPTY_THESIS);
  const [saving, setSaving] = useState(false);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Why are you watching {ticker}?</DialogTitle>
          <DialogDescription>Professionals write down their reasons before they commit, so they can check them later. You can skip this and add it any time.</DialogDescription>
        </DialogHeader>
        <ThesisFields value={draft} onChange={setDraft} />
        <DialogFooter className="gap-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Skip for now</Button>
          <Button disabled={saving || isThesisEmpty(draft)} onClick={async () => { setSaving(true); try { await onSave(draft); setDraft(EMPTY_THESIS); onOpenChange(false); } finally { setSaving(false); } }}>Save thesis</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
