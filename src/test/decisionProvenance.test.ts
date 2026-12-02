import { describe, expect, it } from 'vitest';
import { buildTradePlan, DEFAULT_TRADE_RULES } from '@/lib/decision/tradePlan';
import { tradeRuleResults } from '@/lib/decision/tradeAnswers';
import { decisionOptions } from '@/lib/decision/goals';
import { answerLabel } from '@/lib/decision/answerAudit';
import { buildQuestions, type QuestionContext } from '@/lib/decision/questionSets';
import { resolveMetrics } from '@/lib/metrics/resolveMetrics';
import { scoreFactor } from '@/lib/evaluation/scoreFactors';
import { edgeCheck } from '@/lib/decision/edgeCheck';
import { auditCsv, type Audit } from '@/lib/decision/provenance';
import type { PeerStatsResponse } from '@/lib/evaluation/types';
import { secRatios } from '../../supabase/functions/_shared/evaluationMath';
import { readFileSync } from 'node:fs';

const bars = Array.from({ length: 300 }, (_, i) => ({ date: new Date(Date.UTC(2025, 0, i + 1)).toISOString().slice(0, 10), close: 100 - i * 0.1 }));
const counts = { n: 200, wins: 104, baseN: 1000, baseWins: 510, recentN: 40, recentWins: 20 };
function context(): QuestionContext {
  const inputs = { source: 'SEC EDGAR XBRL annual frames', period: 'CY2025 annual; equity CY2025Q4', year: 2025, rev: 52853000000, revPrev: 53101000000, ni: -267000000, equity: 114281000000, eps: -0.06, epsPrev: -4.38, price: 70.1, priceDate: '2025-10-27' };
  const peer: PeerStatsResponse = { available: true, sector: 'Technology', fundamentalsYear: 2025, fundamentalInputs: inputs, own: { ...secRatios(inputs) }, peHistory: [], currentPe: null };
  return { ticker: 'INTC', level: 'intermediate', amount: 1000, limit: 20, accountSize: 10000, computedAt: '2026-12-02T05:00:00Z', settingsUpdatedAt: '2026-12-01T10:00:00Z', metrics: resolveMetrics(peer, bars), peer,
    factors: { quality: scoreFactor('quality', peer), growth: scoreFactor('growth', peer), valuation: scoreFactor('valuation', peer) }, ownPeAvg: null, bars, drawdown: null, price: 70.1,
    fitState: 'empty', fit: null, holding: null, heldWeight: null, thesis: null, nextEarnings: null, habit: { edge: edgeCheck(counts, 0.5), counts, n: counts.n }, setup: null };
}

describe('answer provenance uses the actual inputs', () => {
  it('all four goals attach provenance to every answer, including missing data', () => {
    for (const goal of ['own', 'trade', 'learn', 'hold'] as const) {
      const questions = buildQuestions(goal, context());
      expect(questions.length).toBe(goal === 'hold' ? 4 : 5);
      for (const q of questions) {
        expect(q.audit.result).toBe(q.short);
        expect(q.audit.computedAt).toBe('2026-12-02T05:00:00Z');
        expect(q.audit.steps.length).toBeGreaterThan(0);
        expect(q.audit.steps.every(s => s.source.trim().length > 0)).toBe(true);
      }
    }
  });
  it('INTC annual revenue growth is revenue / prior revenue − 1, and audit keeps both inputs', () => {
    const c = context(), q = buildQuestions('own', c).find(q => q.id === 'growth');
    expect(c.metrics.revenue_growth.value).toBeCloseTo((52853000000 / 53101000000 - 1) * 100, 10);
    expect(q?.audit.steps.find(s => s.label === 'Annual revenue')?.value).toBe('52853000000');
    expect(q?.audit.steps.find(s => s.label === 'Prior-year revenue')?.value).toBe('53101000000');
    expect(q?.audit.steps.some(s => s.formula === '(52853000000 ÷ 53101000000 − 1) × 100')).toBe(true);
  });
  it('ROE uses net income / year-end shareholders equity, not revenue', () => {
    const c = context(), q = buildQuestions('own', c).find(q => q.id === 'business');
    expect(c.metrics.roe.value).toBeCloseTo(-267000000 / 114281000000 * 100, 10);
    expect(q?.audit.steps.find(s => s.label === 'Year-end shareholders equity')?.value).toBe('114281000000');
  });
  it('loss percentage uses the whole account when saved', () => {
    const c = context();
    c.metrics.bad_two_weeks = { ...c.metrics.bad_two_weeks, value: -8, unit: 'pct', period: '10 sessions', source: 'Polygon.io', asOf: bars[299].date };
    const q = buildQuestions('trade', c).find(q => q.id === 'loss');
    expect(q?.audit.steps.find(s => s.label === 'Position loss in dollars')?.value).toBe('-80');
    expect(q?.audit.steps.find(s => s.label === 'Loss as % of whole account')?.value).toBe('-0.8');
  });
  it('does not invent an account denominator when missing', () => {
    const c = context(); c.accountSize = null;
    const q = buildQuestions('trade', c).find(q => q.id === 'loss');
    expect(q?.audit.steps.some(s => s.label === 'Loss as % of whole account')).toBe(false);
  });
  it('edge chance, base chance and chance range use the same event counts', () => {
    const q = buildQuestions('trade', context()).find(q => q.id === 'habit');
    expect(q?.audit.steps.find(s => s.label === 'Event chance (%)')?.value).toBe('52');
    expect(q?.audit.steps.find(s => s.label === 'Normal chance (%)')?.value).toBe('51');
    expect(Number(q?.audit.steps.find(s => s.label === 'Chance range (percentage points)')?.value)).toBeCloseTo(1.96 * Math.sqrt(0.25 / 200) * 100, 10);
  });
  it('does not turn missing check inputs into a zero count', () => {
    const c = context(); c.setup = null;
    const q = buildQuestions('trade', c).find(q => q.id === 'setup');
    expect(q?.status).toBe('unknown');
    expect(q?.audit.steps.find(s => s.label === 'Checks passed')?.value).toBe('—');
  });
  it('missing metric values remain null, not fabricated zero values', () => {
    const result = resolveMetrics(null, []);
    expect(result.revenue_growth.value).toBeNull();
    expect(result.bad_two_weeks.value).toBeNull();
  });
});

describe('audit data export', () => {
  it('escapes commas and quotes and prevents formula execution', () => {
    const a: Audit = { result: '', rule: '', method: '', verify: '', methodVersion: 'v1.0', computedAt: '', steps: [], rows: [{ note: '=HYPERLINK("bad")', value: -8, source: 'SEC, filing' }] };
    const csv = auditCsv(a);
    expect(csv).toContain('"\'=HYPERLINK(""bad"")"');
    expect(csv).toContain('"-8"');
    expect(csv).toContain('"SEC, filing"');
  });
});

describe('number report access rules', () => {
  const sql = readFileSync('drizzle/migrations/0002_stock_data_reports.sql', 'utf8');
  it('requires an authenticated report author to match the signed-in user', () => {
    expect(sql).toMatch(/FOR INSERT TO authenticated WITH CHECK \(user_id = \(select auth\.uid\(\)\)\)/);
    expect(sql).not.toMatch(/GRANT[^;]+TO anon/);
  });
  it('limits reading to server-validated administrators', () => {
    expect(sql).toMatch(/FOR SELECT TO authenticated USING \(\(select public\.has_role\(\(select auth\.uid\(\)\), 'admin'\)\)\)/);
    expect(sql).toContain('ENABLE ROW LEVEL SECURITY');
  });
});

describe('earnings without recorded providers', () => {
  it('retains the stored INTC Jan 20 date with thin quality and explicit unknown provider', () => {
    const c = context(); c.nextEarnings = '2027-01-20'; c.earningsAudit = { source: null, fetchedAt: null, confirmed: null };
    const q = buildQuestions('trade', c).find(q => q.id === 'catalyst');
    expect(q?.quality).toBe('thin');
    const date = q?.audit.steps.find(s => s.label === 'Next earnings date');
    expect(date?.value).toBe('2027-01-20');
    expect(date?.kind).toBe('provider');
    expect(date?.source).toBe('Earnings calendar · provider not recorded');
    expect(date?.asOf).toBeUndefined();
  });
  it('only marks the earnings date unavailable when no date exists', () => {
    const q = buildQuestions('trade', context()).find(q => q.id === 'catalyst');
    expect(q?.quality).toBe('none');
    expect(q?.audit.steps.find(s => s.label === 'Next earnings date')?.value).toBe('—');
  });
});

describe('decision identity across reading levels', () => {
  it('keeps the stored take id while displaying Buy in plain mode and Take it in Pro', () => {
    expect(decisionOptions('trade')[0].id).toBe('take');
    expect(decisionOptions('trade', true)[0].id).toBe('take');
    expect(decisionOptions('own')[0].id).toBe('buy');
  });
  it('assigns a distinct short answer label to every answer in both modes', () => {
    for (const goal of ['own', 'trade', 'hold', 'learn'] as const) {
      for (const level of ['intermediate', 'pro'] as const) {
        const c = context(); c.level = level;
        const qs = buildQuestions(goal, c);
        expect(new Set(qs.map(q => q.label)).size).toBe(qs.length);
        expect(qs.every(q => q.label === answerLabel(q.id, level === 'pro'))).toBe(true);
      }
    }
  });
});

// Reading-level labels are intentional product rules, including persisted choice identity.
describe('plain and Pro chip labels', () => {
  it('uses Rising/Falling instead of Up/Down for the direction chip in plain modes', () => {
    const c = context();
    c.metrics.sma50 = { ...c.metrics.sma50, value: 80, asOf: bars[299].date };
    c.metrics.sma200 = { ...c.metrics.sma200, value: 90, asOf: bars[299].date };
    for (const level of ['beginner', 'intermediate', 'pro'] as const) {
      c.level = level;
      expect(buildQuestions('trade', c)[0].chip).toBe(level === 'pro' ? 'Down' : 'Falling');
    }
    c.price = 100; c.level = 'intermediate';
    expect(buildQuestions('trade', c)[0].chip).toBe('Rising');
  });
  it('shows the earnings date in plain modes and days in Pro even beyond 21 days', () => {
    const c = context(); c.nextEarnings = '2027-01-20';
    for (const level of ['beginner', 'intermediate', 'pro'] as const) {
      c.level = level;
      expect(buildQuestions('trade', c).find(q => q.id === 'catalyst')?.chip).toBe(level === 'pro' ? '49 days' : 'Jan 20');
    }
  });
  it('uses the requested plain/Pro navigation labels and Buy/Take it without changing take', () => {
    expect(['trend', 'habit', 'catalyst', 'loss', 'setup'].map(id => answerLabel(id, false))).toEqual(['Price direction', 'Reliable pattern?', 'Big news soon?', 'Loss if wrong', 'Checks passed']);
    expect(['trend', 'habit', 'catalyst', 'loss', 'setup'].map(id => answerLabel(id, true))).toEqual(['Trend', 'Edge', 'Catalyst', 'Risk', 'Setup']);
    expect(decisionOptions('trade')[0]).toEqual({ id: 'take', label: 'Buy', meaning: 'With my sell-if price set' });
    expect(decisionOptions('trade', true)[0].label).toBe('Take it');
  });
});


describe('trade plan answers use live plan values', () => {
  it('changes the loss chip, shares and audit together without altering other goals', () => {
    const c = context();
    const own = buildQuestions('own', c);
    c.tradeRules = DEFAULT_TRADE_RULES;
    c.tradePlan = buildTradePlan(c.bars, 10000, c.tradeRules, { entry: 100, stop: 95, target: 110 }, c.computedAt);
    const loss = buildQuestions('trade', c).find(q => q.id === 'loss');
    expect(loss?.status).toBe('good');
    expect(loss?.audit.steps.find(s => s.label === 'Shares you can buy')?.value).toBe('10');
    expect(loss?.audit.steps.find(s => s.label === 'Loss (% of account)')?.value).toBe('0.5');
    c.tradePlan = buildTradePlan(c.bars, 10000, c.tradeRules, { entry: 100, stop: 90, target: 110 }, c.computedAt);
    const changed = buildQuestions('trade', c).find(q => q.id === 'loss');
    expect(changed?.audit.steps.find(s => s.label === 'Loss (% of account)')?.value).toBe('1');
    expect(buildQuestions('own', c).map(q => q.audit.result)).toEqual(own.map(q => q.audit.result));
  });
  it('uses hold days for earnings and excludes disabled trend/earnings rules', () => {
    const c = context(); c.nextEarnings = '2027-01-20';
    c.tradeRules = { ...DEFAULT_TRADE_RULES, holdDays: 40, withTrend: false, noEarnings: false };
    c.tradePlan = buildTradePlan(c.bars, 10000, c.tradeRules, { entry: 100, stop: 95, target: 110 }, c.computedAt);
    const qs = buildQuestions('trade', c), t = qs[0];
    expect(qs.find(q => q.id === 'catalyst')?.status).toBe('mixed');
    expect(qs.find(q => q.id === 'catalyst')?.audit.steps.find(s => s.label === 'Earnings before planned sell')?.value).toBe('true');
    expect(tradeRuleResults(c.tradePlan, c.tradeRules, 10000, t, c.nextEarnings).rows.length).toBe(2);
  });
});
