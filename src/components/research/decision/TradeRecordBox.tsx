import { useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { useTradeJournal, usePriceAlerts } from "@/hooks/useTradeJournal";
import { recordSummary } from "@/lib/decision/tradeRecord";
import { MathDialog } from "./MathDialog";
import { toast } from "sonner";
import { X } from "lucide-react";
import type { Audit } from "@/lib/decision/provenance";
export function CloseTrade({
  row,
  onClose,
  onSubmit,
  busy,
}: {
  row: {
    id: string;
    ticker: string;
    opened_at: string;
    note: string | null;
  } | null;
  onClose: () => void;
  onSubmit: (p: {
    id: string;
    price: number;
    date: string;
    note: string;
  }) => Promise<unknown>;
  busy: boolean;
}) {
  const [price, setPrice] = useState(""),
    [date, setDate] = useState(new Date().toISOString().slice(0, 10)),
    [note, setNote] = useState("");
  const valid =
    Number.isFinite(Number(price)) &&
    Number(price) > 0 &&
    !!row &&
    date >= row.opened_at.slice(0, 10) &&
    date <= new Date().toISOString().slice(0, 10);
  return (
    <Dialog
      open={!!row}
      onOpenChange={(v) => {
        if (!v) onClose();
      }}
    >
      <DialogContent>
        <DialogTitle>Close trade · {row?.ticker}</DialogTitle>
        <DialogDescription>
          Record your actual exit, not the planned price.
        </DialogDescription>
        <label className="text-sm">
          Exit price
          <Input
            aria-label="Exit price"
            type="number"
            min="0.01"
            step="0.01"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
          />
        </label>
        <label className="text-sm">
          Exit date
          <Input
            aria-label="Exit date"
            type="date"
            min={row?.opened_at.slice(0, 10)}
            max={new Date().toISOString().slice(0, 10)}
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>
        <label className="text-sm">
          Note
          <Textarea
            aria-label="Trade note"
            value={note}
            maxLength={4000}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
        <Button
          variant="outline"
          disabled={!valid || busy}
          onClick={async () => {
            if (!row) return;
            try {
              await onSubmit({
                id: row.id,
                price: Number(price),
                date,
                note: note || row.note || "",
              });
              toast.success("Trade closed");
              onClose();
            } catch (e) {
              toast.error(
                e instanceof Error ? e.message : "Could not close trade",
              );
            }
          }}
        >
          {busy ? "Saving…" : "Close trade"}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
export function TradeRecordBox({
  ticker,
  withTrend,
  pro,
}: {
  ticker: string;
  withTrend: boolean | null;
  pro: boolean;
}) {
  const j = useTradeJournal(ticker),
    a = usePriceAlerts(ticker);
  const [closing, setClosing] = useState<(typeof j.rows)[number] | null>(null),
    [math, setMath] = useState<"record" | "alerts" | null>(null);
  const s = recordSummary(j.rows, withTrend, pro);
  const alertAudit: Audit = {
    result: `${a.rows.length} active alerts`,
    rule: "Alert prices are your saved plan values; rising means a new daily close above its 50-session average.",
    method:
      "Price alerts use daily high/low touches, not executions. Buy below the previous close uses low ≤ price; buy above uses high ≥ price. Sell-if uses low ≤ price; take-profit uses high ≥ price. Rising requires previous close ≤ previous SMA50 AND close > current SMA50.",
    verify:
      "Compare the recorded prices below with the saved plan. Triggered notifications include every dated close and the high/low used.",
    methodVersion: "v1.0",
    computedAt: new Date().toISOString(),
    steps: a.rows.map((r) => ({
      label:
        r.kind === "trend_up" ? "Rising alert rule" : r.kind + " alert price",
      value:
        r.price == null ? "New crossing above 50-day average" : String(r.price),
      kind: "user",
      source: "Your saved alert",
      asOf: r.created_at,
    })),
  };
  return (
    <div className="space-y-3 border-t border-border pt-3 text-xs">
      <div>
        <h4 className="font-semibold">How this has gone for you before</h4>
        <p className="mt-1">
          {j.isLoading
            ? "Loading your record…"
            : j.isError
              ? "— · Not available yet"
              : s.text}
        </p>
        <div className="mt-1 flex gap-3">
          <Link to="/journal" className="text-cta">
            Journal ▸
          </Link>
          <Button
            variant="link"
            className="h-auto p-0 text-xs"
            onClick={() => setMath("record")}
          >
            Check the math ▸
          </Button>
        </div>
      </div>
      {j.open.map((r) => (
        <div key={r.id} className="flex items-center justify-between gap-2">
          <span>Open trade · {r.opened_at.slice(0, 10)}</span>
          <Button variant="outline" size="sm" onClick={() => setClosing(r)}>
            Close trade
          </Button>
        </div>
      ))}
      <div>
        <div className="flex justify-between gap-2">
          <h4 className="font-semibold">Your alerts</h4>
          <Button
            variant="link"
            className="h-auto p-0 text-xs"
            onClick={() => setMath("alerts")}
          >
            Check the math ▸
          </Button>
        </div>
        {a.isLoading ? (
          <p>Loading alerts…</p>
        ) : a.isError ? (
          <p>— · Not available yet</p>
        ) : !a.rows.length ? (
          <p className="text-muted-foreground">No active alerts</p>
        ) : (
          <ul className="mt-1 space-y-1">
            {a.rows.map((r) => (
              <li
                key={r.id}
                className="flex items-center justify-between gap-2"
              >
                <span>
                  {r.kind === "trend_up"
                    ? "Price starts rising · crosses above 50-day average"
                    : `${r.kind === "buy" ? "Buy" : r.kind === "sell_if" ? "Sell-if" : "Take profit"} · ${r.price == null ? '— · Not available yet' : `$${Number(r.price).toFixed(2)}`}`}
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  aria-label={`Cancel ${r.kind} alert`}
                  disabled={a.cancel.isPending}
                  onClick={async () => {
                    try {
                      await a.cancel.mutateAsync(r.id);
                      toast.success("Alert cancelled");
                    } catch {
                      toast.error("Could not cancel alert");
                    }
                  }}
                >
                  <X className="h-4 w-4" />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <CloseTrade
        row={closing}
        onClose={() => setClosing(null)}
        busy={j.close.isPending}
        onSubmit={j.close.mutateAsync}
      />
      <MathDialog
        ticker={ticker}
        title={math === "alerts" ? "Your alerts" : "Your trade record"}
        audit={
          math === "alerts" ? alertAudit : math === "record" ? s.audit : null
        }
        onClose={() => setMath(null)}
      />
    </div>
  );
}
