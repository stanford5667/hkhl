# Candidate Evaluation on the stock page

## What I found
- Holdings: `companies` already has `shares_owned`, `cost_basis`, `market_value`, `current_price`, but `handleAddToPortfolio` in PublicStockView inserts none of them, so most rows have no size. `synced_positions` (brokerage, read-only) does store `quantity` and `current_value`. `user_portfolios` has `weight` + `is_watchlist` but is a separate legacy path.
- Watchlist: `user_watchlist` (item_type, item_id, notes) with `useWatchlist` hook already exists; ALAOverviewTab's `handleWatchlist` just toasts and never calls it.
- `StockDetailLayout` `onSaveToWatchlist` is wired to `handleAddToPortfolio`.
- Fabricated win-rate fallbacks (`|| 55/52/60/55/65`) at ALAOverviewTab lines 153–170.
- Peer data: `asset_universe` has sector, industry, beta_spy, volatility_30d, returns (1d/1w/1m/ytd), but no P/E, margins, growth or dividend yield. No existing peer edge function.
- No stored Investor Policy Statement table found yet (the backtester questionnaire is UI-only as far as the queries showed; confirmed during step 1 of the work).

## Layout (Overview tab, equities only)
```text
Candidate Evaluation
 ├ 1 Role          (core/satellite + style, why)
 ├ 2 Scorecard     (Quality, Valuation, Growth, Momentum, Risk: grade + percentile bar + explainer)
 ├ 3 Portfolio fit (correlation, sector overlap, Δvol, Δdrawdown, suggested size, limit warnings)
 └ 4 Thesis        (bull / bear / "what proves me wrong", skippable)
Supporting data
 ├ existing chart, OHLC, fundamentals
 └ Timing signals (short-term)  ← renamed RSI/Bollinger/streak block, with a "not the investment case" note
```
Desktop: Role + Scorecard side by side, Fit + Thesis below. Mobile: stacked, each panel collapsible with a one-line summary.

## Data sources per panel
1. Role — `useComprehensiveFundamentals` (revenue/EPS growth, dividend yield, P/E, market cap) + beta from snapshot + sector. Pure rule function `classifyRole()`: core = large cap, beta ≤1.2, positive earnings; satellite otherwise. Style by thresholds (growth, value, income, defensive sectors, cyclical sectors). Missing inputs → "Not enough data to classify" naming what is missing.
2. Scorecard — new edge function `sector-peer-stats`: for the ticker's sector in `asset_universe` (active, liquid), fetch Polygon ratios/financials for top ~50 peers by dollar volume, compute percentiles, cache 24h in a new `sector_peer_stats` table. Momentum and Risk percentiles can come straight from `asset_universe` (returns, volatility_30d, beta_spy) + `market_daily_bars`. Own history: P/E vs its 5-yr average from SEC/financial history already in `useComprehensiveFundamentals`; if under 3 yrs available, say so. Grade = percentile band (A ≥80 … F <20). Each factor shows the sentence, e.g. "P/E 32 — more expensive than 81% of 47 Technology peers and above its 5-yr average of 27." Fewer than 10 peers or missing metric → "Peer data unavailable" (no grade).
3. Portfolio fit — holdings = `companies` rows with `shares_owned` + `synced_positions`, priced from latest bars. Correlation from `market_daily_bars` (1-yr daily returns; existing `get_ticker_returns`/`get_portfolio_returns` RPCs). Δvol and Δmax drawdown by recomputing portfolio returns with the candidate at the suggested weight. Suggested size: risk-parity style = target risk contribution ÷ candidate vol, capped at 10% single / 25% sector (defaults until an IPS exists). Warning when existing sector weight + suggestion breaches 25%, or user enters a size >10%. Signed-out / no sized holdings → empty state teaching why fit matters, with CTA (sign in, or add share counts).
4. Thesis — form shown when clicking Watch or Add to portfolio; skip allowed with a "Investors who write a sell condition review 2× more often"-style nudge replaced by honest copy ("You can add this later; pros write it first").

## Schema changes (one migration)
- `ticker_theses`: id, user_id, ticker, bull_case, bear_case, sell_condition, target_type ('watchlist'|'portfolio'), watchlist_id uuid null, company_id uuid null, created_at, updated_at, reviewed_at. Owner-only RLS, grants to authenticated/service_role, index (user_id, ticker). Separate table so a ticker keeps thesis history and both item types share it.
- `sector_peer_stats`: sector, metric, as_of, peer_count, p10…p90 or full sorted values jsonb, unique (sector, metric). Public read for authenticated + anon, write service_role only.
- No change to `companies`: use existing `shares_owned`/`cost_basis`; the Add-to-portfolio dialog will ask for shares (optional) and cost.
- IPS limits: deferred (see second pass); constants `DEFAULT_LIMITS = {single: 0.10, sector: 0.25}` in one place.

## Fixes
- Remove win-rate fallbacks; push pattern only when the real rate exists and sample size is known, otherwise show "Insufficient data".
- Watch → `useWatchlist` toggle on `user_watchlist` (item_type 'stock'), then optional thesis dialog; button reflects saved state.
- StockDetailLayout: rename prop to `onAddToPortfolio`, add separate `onWatch`; two distinct buttons ("Watch", "Add to portfolio"). Add-to-portfolio opens dialog (shares, cost, thesis) before inserting into `companies`.
- Rename signals block heading to "Timing signals (short-term)".

## New files
- `src/components/research/evaluation/CandidateEvaluation.tsx` (container)
- `.../RolePanel.tsx`, `ScorecardPanel.tsx`, `PortfolioFitPanel.tsx`, `ThesisPanel.tsx`, `ThesisDialog.tsx`, `AddToPortfolioDialog.tsx`
- `src/lib/evaluation/classifyRole.ts`, `scoreFactors.ts`, `portfolioFit.ts` (pure, tested)
- `src/hooks/useSectorPeerStats.ts`, `usePortfolioFit.ts`, `useTickerThesis.ts`
- `supabase/functions/sector-peer-stats/index.ts`
- Tests in `src/test/` for role rules, percentile→grade, sizing caps and limit warnings, correlation/Δvol math.
ETFOverviewTab untouched; shared `StockDetailLayout` prop rename updated at all call sites.


## Teaching layer (this pass)

### What I found
- Two tooltips exist: `src/components/backtester/EducationalTooltip.tsx` and `src/components/shared/EducationalTooltip.tsx`, plus inline explainer strings.
- Knowledge level: questionnaire key `risk-knowledge-level` (beginner/intermediate/advanced) in `src/data/investorQuestionnaire.ts`; saved answers live in `elite_client_profiles.experience_level`. `profiles.preferences` (jsonb) exists.
- Academy: `course_modules` → `course_lessons` (title, description, video_duration, order_index). Lesson deep links already exist at `/academy/lesson/:lessonId`, so no new routing needed.

### 1. Three-layer explanations
Every metric in the four panels, plus P/E, beta, volatility and max drawdown in Supporting data, renders `MetricExplainer`:
- What is it? (glossary definition)
- Is this good here? (generated from real peer/history numbers by `interpretMetric()`; if data is missing: "Can't judge without peer data")
- What would a PM do with it? (glossary text chosen by the interpreted band: high / typical / low)
- Common mistake (optional callout, e.g. value trap for low P/E)
Wording is educational ("here's how a PM would think about this"); a lint-style test checks glossary text contains no "buy"/"sell this" phrasing.

### 2. Single glossary
- `src/data/metricGlossary.ts`: per metric id → label (plain + pro), definition, interpretation templates per band, pmUsage per band, commonMistake, academyLessonId(s).
- `src/components/education/MetricExplainer.tsx` (inline/expanded) and `src/components/education/MetricTooltip.tsx` (hover), both reading the glossary.
- Consolidation: new panels use only these. Phase 2: point both old `EducationalTooltip` files at the glossary (thin wrappers), then remove hardcoded strings.

### 3. Experience level
- `useExperienceLevel()` in `src/hooks/`: order = saved `profiles.preferences.experience_level` → `elite_client_profiles.experience_level` / `risk-knowledge-level` → Beginner. Signed-out: localStorage. Mapping advanced → Pro.
- Toggle `ExperienceLevelToggle` in the Candidate Evaluation header.
- Beginner: plain labels, explainers expanded, coach mode suggested banner. Intermediate: collapsed explainers, one-line "Is this good here?". Pro: compact numbers, tooltips on hover only.
- Storage: `profiles.preferences` jsonb key (no new column).

### 4. Coach mode ("Evaluate with a coach")
- `src/components/research/evaluation/coach/CoachMode.tsx` stepper over Role → Scorecard → Portfolio fit → Thesis, highlighting the live panel.
- `src/lib/evaluation/coachQuestions.ts`: builds each step's question and correct answer from the same computed data (e.g. Valuation percentile ≥60 → "expensive"). Step with missing data shows "We'll skip this one: no peer data for this stock" and moves on.
- User commits an answer, then sees the reasoning explainer and whether they matched. Ends by opening the thesis form.
- Tests: question/answer derivation per band, and skipping when data is null.

### 5. Academy links
- `src/data/academyLinks.ts` maps metric ids → lesson ids chosen by matching existing lesson titles/descriptions (fundamental analysis, valuation, risk management, portfolio construction, technical analysis). I'll query the lessons at build time and map only lessons that really cover the topic; unmapped metrics show no link.
- `LessonLink` fetches title + `video_duration` and renders "Learn more: <lesson>, N min" → `/academy/lesson/:id` (existing gating applies).

### Extra schema
- `coach_sessions`: id, user_id, ticker, step, answers jsonb, completed_at, created_at, updated_at. Owner-only RLS, grants authenticated/service_role, index (user_id, ticker). Signed-out progress stays in sessionStorage.
- Experience level: none (uses `profiles.preferences`).

### New files (teaching)
- `src/data/metricGlossary.ts`, `src/data/academyLinks.ts`
- `src/components/education/MetricExplainer.tsx`, `MetricTooltip.tsx`, `LessonLink.tsx`, `ExperienceLevelToggle.tsx`
- `src/components/research/evaluation/coach/CoachMode.tsx`, `CoachStep.tsx`
- `src/lib/evaluation/interpretMetric.ts`, `coachQuestions.ts`
- `src/hooks/useExperienceLevel.ts`, `useCoachSession.ts`

## Second pass (recommended)
- First-run onboarding checklist.
- Per-page product tours.
- Worked example "Watch a PM evaluate AAPL".
- Thesis-review outcome comparison and Sim Trading tie-in.
- Migrate old EducationalTooltip components and hardcoded explainers onto the glossary.
- Investor Policy Statement saved per user (limits, risk budget), replacing defaults.
- Thesis review reminders (e.g. on earnings or when sell condition price/metric is hit) and a "My theses" view.
- Industry-level (not just sector) peers and a peer list drill-down.
- Factor scores for ETFs/crypto.
- Backfilling share counts for existing `companies` rows via a prompt in Portfolio.

## Technical notes
- Peer function cost: ~50 Polygon calls per sector per day, cached; first visitor per sector may wait — panel shows a loading state, not guesses.
- All math respects the no-mock-data rule: every missing input renders an explicit "unavailable" state.
