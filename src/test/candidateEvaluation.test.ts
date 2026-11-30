import { describe, expect, it } from 'vitest';
import { classifyRole } from '@/lib/evaluation/classifyRole';
import { describeMetric, gradeFromGoodness, ownHistoryAveragePe, scoreFactor, scoreMetric } from '@/lib/evaluation/scoreFactors';
import { computePortfolioFit } from '@/lib/evaluation/portfolioFit';
import { buildCoachSteps } from '@/lib/evaluation/coachQuestions';
import { METRIC_GLOSSARY } from '@/data/metricGlossary';
import { normalizeExperience } from '@/hooks/useExperienceLevel';
import type { PeerStatsResponse } from '@/lib/evaluation/types';
import { correlation, maxDrawdownFromReturns } from '../../supabase/functions/_shared/evaluationMath';

const peers = (n: number, f: (i: number) => number) => Array.from({ length: n }, (_, i) => f(i)).sort((a, b) => a - b);
const peerData = (own: PeerStatsResponse['own'], stats: PeerStatsResponse['stats']): PeerStatsResponse =>
  ({ available: true, sector: 'Technology', own, stats, peHistory: [], currentPe: null });

describe('role classification', () => {
  it('large, market-like, profitable company is core', () => {
    expect(classifyRole({ marketCap: 3e12, beta: 1.1, pe: 30, netMargin: 25, revenueGrowth: 6, epsGrowth: 10, sector: 'Technology' }).tier).toBe('core');
  });
  it('high-beta or small company is satellite', () => {
    expect(classifyRole({ marketCap: 3e12, beta: 1.8, pe: 30, netMargin: 25, revenueGrowth: 6, epsGrowth: 10, sector: 'Technology' }).tier).toBe('satellite');
    expect(classifyRole({ marketCap: 2e9, beta: 0.9, pe: 30, netMargin: 25, revenueGrowth: 6, epsGrowth: 10, sector: 'Technology' }).tier).toBe('satellite');
  });
  it('fast growth is growth style; cheap P/E is value', () => {
    expect(classifyRole({ marketCap: 5e10, beta: 1, pe: 40, netMargin: 10, revenueGrowth: 30, epsGrowth: 5, sector: 'Technology' }).style).toBe('growth');
    expect(classifyRole({ marketCap: 5e10, beta: 1, pe: 10, netMargin: 10, revenueGrowth: 2, epsGrowth: 2, sector: 'Technology' }).style).toBe('value');
  });
  it('missing beta means no tier, never a guess', () => {
    const r = classifyRole({ marketCap: 5e10, beta: null, pe: 10, netMargin: 10, revenueGrowth: 2, epsGrowth: 2, sector: 'X' });
    expect(r.tier).toBeNull();
    expect(r.missing).toContain('beta');
  });
});

describe('peer scorecard', () => {
  it('grades by percentile bands', () => {
    expect(gradeFromGoodness(85)).toBe('A');
    expect(gradeFromGoodness(65)).toBe('B');
    expect(gradeFromGoodness(45)).toBe('C');
    expect(gradeFromGoodness(25)).toBe('D');
    expect(gradeFromGoodness(5)).toBe('F');
  });
  it('a high P/E is expensive, so valuation grade is low', () => {
    const d = peerData({ pe: 95 }, { pe: { peerCount: 20, values: peers(20, i => 10 + i * 5), asOf: '' } });
    const s = scoreMetric('pe', d)!;
    expect(s.percentile).toBeGreaterThan(80);
    expect(scoreFactor('valuation', d).grade).toBe('F');
    expect(describeMetric(s, 'Technology')).toContain('more expensive than');
  });
  it('lower volatility than peers earns a good risk grade', () => {
    const d = peerData({ volatility_1y: 0.1, max_drawdown_1y: -0.05 }, {
      volatility_1y: { peerCount: 20, values: peers(20, i => 0.2 + i * 0.02), asOf: '' },
      max_drawdown_1y: { peerCount: 20, values: peers(20, i => -0.6 + i * 0.02), asOf: '' },
    });
    expect(scoreFactor('risk', d).grade).toBe('A');
  });
  it('fewer than 10 peers gives no grade', () => {
    const d = peerData({ pe: 20 }, { pe: { peerCount: 5, values: [10, 15, 20, 25, 30], asOf: '' } });
    const f = scoreFactor('valuation', d);
    expect(f.grade).toBeNull();
    expect(f.unavailableReason).toMatch(/Not enough/);
  });
  it('unavailable peer data is said explicitly', () => {
    const f = scoreFactor('quality', { available: false, sector: null, reason: 'No sector', own: {}, peHistory: [], currentPe: null });
    expect(f.grade).toBeNull();
    expect(f.unavailableReason).toBe('No sector');
  });
  it('own-history P/E averages prior years and needs 3+', () => {
    expect(ownHistoryAveragePe([{ endDate: '2026', eps: 1, pe: 40 }, { endDate: '2025', eps: 1, pe: 20 }, { endDate: '2024', eps: 1, pe: 30 }, { endDate: '2023', eps: 1, pe: 10 }])).toEqual({ avg: 20, years: 3 });
    expect(ownHistoryAveragePe([{ endDate: '2026', eps: 1, pe: 40 }, { endDate: '2025', eps: 1, pe: 20 }])).toBeNull();
  });
});

const series = (n: number, f: (i: number) => number) => Array.from({ length: n }, (_, i) => ({ date: `2026-01-${String(i).padStart(3, '0')}`, close: f(i) }));
const wave = (amp: number, phase = 0) => (i: number) => 100 * (1 + amp * Math.sin(i / 3 + phase)) + i * 0.01;

describe('portfolio fit', () => {
  it('caps suggested size at the 10% single-position limit', () => {
    const closes = { AAA: series(200, wave(0.05)), BBB: series(200, wave(0.05, 1)), NEW: series(200, wave(0.001, 2)) };
    const fit = computePortfolioFit([{ ticker: 'AAA', shares: 10, sector: 'Tech' }, { ticker: 'BBB', shares: 10, sector: 'Energy' }], { ticker: 'NEW', sector: 'Health' }, closes)!;
    expect(fit.suggestedWeight).toBeCloseTo(0.10, 5);
    expect(fit.sizingNote).toMatch(/single-position limit/);
  });
  it('reduces size so the sector stays within 25%, and warns when already above', () => {
    const closes = { AAA: series(200, wave(0.05)), BBB: series(200, wave(0.05, 1)), NEW: series(200, wave(0.001, 2)) };
    const within = computePortfolioFit([{ ticker: 'AAA', shares: 2, sector: 'Tech' }, { ticker: 'BBB', shares: 8, sector: 'Energy' }], { ticker: 'NEW', sector: 'Tech' }, closes)!;
    expect(within.sectorWeightAfter).toBeLessThanOrEqual(0.25 + 1e-9);
    const over = computePortfolioFit([{ ticker: 'AAA', shares: 5, sector: 'Tech' }, { ticker: 'BBB', shares: 5, sector: 'Energy' }], { ticker: 'NEW', sector: 'Tech' }, closes)!;
    expect(over.suggestedWeight).toBe(0);
    expect(over.warnings.join(' ')).toMatch(/above the 25% sector limit/);
  });
  it('returns null without priced holdings', () => {
    expect(computePortfolioFit([], { ticker: 'NEW', sector: null }, { NEW: series(200, wave(0.01)) })).toBeNull();
  });
  it('correlation of a series with itself is 1, and drawdown is negative', () => {
    const r = Array.from({ length: 100 }, (_, i) => Math.sin(i) / 100);
    expect(correlation(r, r)).toBeCloseTo(1, 6);
    expect(maxDrawdownFromReturns([0.1, -0.5, ...Array(20).fill(0)])).toBeCloseTo(-0.5, 6);
    expect(maxDrawdownFromReturns([0.1, -0.5])).toBeNull();
  });
});

describe('coach questions', () => {
  const role = classifyRole({ marketCap: 3e12, beta: 1.1, pe: 30, netMargin: 25, revenueGrowth: 6, epsGrowth: 10, sector: 'Technology' });
  it('derives the valuation answer from real peer data', () => {
    const d = peerData({ pe: 95 }, { pe: { peerCount: 20, values: peers(20, i => 10 + i * 5), asOf: '' } });
    const steps = buildCoachSteps({ ticker: 'X', role, valuation: scoreFactor('valuation', d), fit: null, signedIn: true });
    expect(steps.map(s => s.id)).toEqual(['role', 'scorecard', 'fit', 'thesis']);
    expect(steps[0].correct).toBe('core');
    expect(steps[1].correct).toBe('high');
  });
  it('skips steps with missing data, explaining why', () => {
    const steps = buildCoachSteps({ ticker: 'X', role, valuation: scoreFactor('valuation', null), fit: null, signedIn: false });
    expect(steps[1].question).toBeNull();
    expect(steps[1].skipReason).toMatch(/skip/);
    expect(steps[2].skipReason).toMatch(/sign in/);
  });
});

describe('teaching copy', () => {
  it('glossary never tells users to buy or sell', () => {
    const text = JSON.stringify(METRIC_GLOSSARY).toLowerCase();
    expect(text).not.toMatch(/\b(you should|buy this|sell this|buy now|sell now)\b/);
  });
  it('maps questionnaire knowledge levels', () => {
    expect(normalizeExperience('advanced')).toBe('pro');
    expect(normalizeExperience('intermediate')).toBe('intermediate');
    expect(normalizeExperience('beginner')).toBe('beginner');
    expect(normalizeExperience(null)).toBeNull();
  });
});

describe('beta', () => {
  it('an asset moving twice the market has beta 2', async () => {
    const { betaOf } = await import('../../supabase/functions/_shared/evaluationMath');
    const m = Array.from({ length: 100 }, (_, i) => Math.sin(i) / 100);
    expect(betaOf(m.map(x => 2 * x), m)).toBeCloseTo(2, 6);
  });
});
