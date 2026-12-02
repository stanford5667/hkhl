import { describe, it, expect } from "vitest";
import {
  tradeR,
  recordSummary,
  vixBand,
  sectorEtf,
  journalAudit,
} from "@/lib/decision/tradeRecord";
import {
  alertTrigger,
  type AlertBar,
} from "../../supabase/functions/_shared/priceAlertMath";
describe("trade record", () => {
  it("calculates signed R with original saved stop", () => {
    expect(tradeR(63, 58.2, 73.4)).toBeCloseTo(10.4 / 4.8);
    expect(tradeR(100, 95, 98)).toBe(-0.4);
    expect(tradeR(100, 100, 101)).toBeNull();
  });
  const trade = (exit: number, trend = false) => ({
    entry: 100,
    stop: 90,
    exit_price: exit,
    with_trend: trend,
    opened_at: "2026-11-01",
    exited_at: "2026-12-01",
  });
  it("summarizes 2 wins of 6 and a loss of 40% of risk", () => {
    const s = recordSummary(
      [trade(110), trade(110), trade(89), trade(89), trade(89), trade(89)],
      false,
      false,
    );
    expect(s.wins).toBe(2);
    expect(s.avg).toBeCloseTo(-0.4);
    expect(s.n).toBe(6);
    expect(
      s.audit.steps.find((s) => s.label === "Average result R")?.value,
    ).toBe(String(s.avg));
  });
  it("requires 3 closed trades of the same kind and keeps zero results", () => {
    expect(
      recordSummary([trade(110), trade(90), trade(110, true)], false, false).n,
    ).toBe(2);
    expect(
      recordSummary([trade(100), trade(100), trade(100)], false, true).avg,
    ).toBe(0);
  });
});
it("uses exact VIX band boundaries", () => {
  expect([14.9, 15, 25, 25.1, 35, 35.1].map(vixBand)).toEqual([
    "calm",
    "normal",
    "normal",
    "high",
    "high",
    "very high",
  ]);
});
describe("daily alert triggers", () => {
  const bars: AlertBar[] = Array.from({ length: 51 }, (_, i) => ({
    date: `2026-11-${i}`,
    close: 100,
    high: 102,
    low: 98,
  }));
  it("triggers buy below, buy above, sell-if, and take profit on daily ranges", () => {
    expect(alertTrigger("buy", 99, bars).triggered).toBe(true);
    expect(alertTrigger("buy", 101, bars).triggered).toBe(true);
    expect(alertTrigger("sell_if", 97, bars).triggered).toBe(false);
    expect(alertTrigger("sell_if", 98, bars).triggered).toBe(true);
    expect(alertTrigger("take_profit", 102, bars).triggered).toBe(true);
    expect(alertTrigger("take_profit", 103, bars).triggered).toBe(false);
  });
  it("requires a new crossing of the 50-day average", () => {
    const up = bars.map((b, i) => ({ ...b, close: i === 50 ? 101 : 100 }));
    expect(alertTrigger("trend_up", null, up).triggered).toBe(true);
    expect(alertTrigger("trend_up", null, bars).triggered).toBe(false);
    expect(alertTrigger("trend_up", null, up.slice(1)).triggered).toBe(false);
  });
});

it("maps the actual semiconductor industry label without guessing unknown sectors", () => {
  expect(sectorEtf("SEMICONDUCTORS & RELATED DEVICES")?.ticker).toBe("SMH");
  expect(sectorEtf("Technology")?.ticker).toBe("XLK");
  expect(sectorEtf("Unknown")).toBeUndefined();
});

it("audits journal R even with an unknown saved trend flag", () => {
  const a = journalAudit({
    entry: 100,
    stop: 95,
    target: 110,
    shares: 10,
    exit_price: 98,
    with_trend: null,
    opened_at: "2026-11-01",
    exited_at: "2026-12-01",
  });
  expect(a.steps.find((s) => s.label === "Trade result R")?.value).toBe("-0.4");
  expect(a.steps.find((s) => s.label === "Saved shares")?.value).toBe("10");
});
