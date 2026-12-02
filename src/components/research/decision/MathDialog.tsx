import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { AuditView } from "./AuditView";
import type { Audit } from "@/lib/decision/provenance";
import type { QuestionView } from "@/lib/decision/questionSets";
import { useState } from "react";
import { AuthGateDialog } from "@/components/auth/AuthGateDialog";
export function mathQuestion(
  id: string,
  title: string,
  audit: Audit,
): QuestionView {
  return {
    id,
    title,
    audit,
    label: title,
    short: audit.result,
    chip: "Record",
    answer: audit.rule,
    status: "unknown",
    quality: "thin",
    tiles: [
      { label: title, value: audit.result },
      { label: "Source", value: "See steps" },
    ],
    bars: [],
    forDecision: audit.rule,
    evidence: "See dated inputs",
  };
}
export function MathDialog({
  ticker,
  title,
  audit,
  onClose,
}: {
  ticker: string;
  title: string;
  audit: Audit | null;
  onClose: () => void;
}) {
  const [auth, setAuth] = useState(false);
  const q = audit ? mathQuestion("record", title, audit) : null;
  return (
    <>
      <Dialog
        open={!!audit}
        onOpenChange={(v) => {
          if (!v) onClose();
        }}
      >
        <DialogContent className="max-h-[90dvh] max-w-[1000px] overflow-auto">
          <DialogTitle className="sr-only">Check the math: {title}</DialogTitle>
          <DialogDescription className="sr-only">
            Dated inputs and calculator steps
          </DialogDescription>
          {q && (
            <AuditView
              ticker={ticker}
              q={q}
              questions={[q]}
              onAnswer={() => {}}
              onClose={onClose}
              onAuth={() => setAuth(true)}
            />
          )}
        </DialogContent>
      </Dialog>
      <AuthGateDialog open={auth} onOpenChange={setAuth} />
    </>
  );
}
