import { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useTradeJournal } from "@/hooks/useTradeJournal";
import { tradeR, journalAudit } from "@/lib/decision/tradeRecord";
import { Button } from "@/components/ui/button";
import { CloseTrade } from "@/components/research/decision/TradeRecordBox";
import { MathDialog } from "@/components/research/decision/MathDialog";
export default function Journal() {
  const { user } = useAuth(),
    j = useTradeJournal();
  const [closing, setClosing] = useState<(typeof j.rows)[number] | null>(null),
    [audited, setAudited] = useState<(typeof j.rows)[number] | null>(null);
  return (
    <section className="mx-auto max-w-[1200px] space-y-6 p-6">
      <h1 className="text-2xl font-semibold">Your trade journal</h1>
      {!user ? (
        <p>
          Sign in to see your trade record.{" "}
          <Link to="/auth" className="text-cta">
            Sign in
          </Link>
        </p>
      ) : j.isLoading ? (
        <p>Loading trades…</p>
      ) : j.isError ? (
        <p>— · Not available yet</p>
      ) : !j.rows.length ? (
        <p>No trades recorded yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border">
                {[
                  "Ticker",
                  "Opened",
                  "Buy / sell-if / target",
                  "Shares",
                  "Result",
                  "",
                ].map((h) => (
                  <th key={h} className="p-3">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {j.rows.map((r) => {
                const result = tradeR(r.entry, r.stop, r.exit_price);
                return (
                  <tr key={r.id} className="border-b border-border">
                    <td className="p-3">
                      <Link
                        className="text-cta"
                        to={`/stock/${r.ticker}?goal=trade`}
                      >
                        {r.ticker}
                      </Link>
                    </td>
                    <td className="p-3">{r.opened_at.slice(0, 10)}</td>
                    <td className="p-3">
                      ${r.entry.toFixed(2)} / ${r.stop.toFixed(2)} / $
                      {r.target.toFixed(2)}
                    </td>
                    <td className="p-3">{r.shares}</td>
                    <td className="p-3">
                      {result == null
                        ? "Open"
                        : `${result < 0 ? "−" : "+"}${Math.abs(result).toFixed(2)}R`}
                    </td>
                    <td className="flex gap-2 p-3">
                      {!r.exited_at && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setClosing(r)}
                        >
                          Close trade
                        </Button>
                      )}
                      <Button
                        variant="link"
                        size="sm"
                        onClick={() => setAudited(r)}
                      >
                        Check the math ▸
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <CloseTrade
        row={closing}
        onClose={() => setClosing(null)}
        onSubmit={j.close.mutateAsync}
        busy={j.close.isPending}
      />
      <MathDialog
        ticker={audited?.ticker ?? "JOURNAL"}
        title="Trade result"
        audit={audited ? journalAudit(audited) : null}
        onClose={() => setAudited(null)}
      />
    </section>
  );
}
