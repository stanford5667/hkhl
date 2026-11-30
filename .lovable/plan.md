# Stock page redesign: decision first, questions as sections, data as evidence

Scope: `/stock/:ticker` for stocks only. ETF and crypto views stay as they are. The existing Candidate Evaluation pieces (role, scorecard, portfolio fit, thesis, coach, glossary, levels) are reused and rearranged around the user's decision.

## Phase 0 — Data integrity (first)
1. Check the four INTC conflicts against live data and trace each one to its source: beta 3.13 vs −0.06, volatility 87.0% vs 68.8%, ROE −0.2% vs 1.48%, revenue growth −0.5% vs −14.0%. Hypotheses to confirm, not yet confirmed: the beta difference is computed-from-prices vs a stale fundamentals field; the volatility difference is a different window; ROE is a fraction vs a percent, or annual vs TTM; revenue growth reads the wrong field.
2. Build one metrics resolver, `useResolvedMetrics(ticker, period)`. It returns `{ value, unit, period, source, asOf } | { value: null, reason }` for each metric, and every panel reads from it.
3. Add regression tests for the four metrics using fixed inputs. They check unit, period and field mapping.
4. Remove the fabricated values that remain, then hide the Key Metrics carousel because it duplicates Key Financials.

## Phase 1 — Page shell
- Use one search bar. Remove the second ticker search under the header. Hide the scrolling ticker tape on stock pages, which meets WCAG 2.2.2.
- Header, left side: ticker, name, sector, price and day change. Right side: Watch and Add to portfolio as an equal-width pair of outlined buttons.
- Replace the icon rail with equal-width text tabs, each with a subtitle: Overview (Your decision), Financials (Is it healthy?), News (What changed?), Filings (What is reported?), Backtest (Would a rule work?), Trading Lab (Repeatable habits?). "Quant Lab" becomes "Trading Lab" in the labels only; routes stay the same.

## Phase 1 — Overview
```text
GoalPicker (radio, 4 equal tiles)
┌──────────── 8 cols ────────────┐┌──── 4 cols (sticky) ────┐
│ [Hold banner if goal = keep]   ││ DecisionPanel            │
│ QuestionCard ×4–5              ││  $ input · summary list  │
│ EvidenceConflictCard           ││  3 radio choices · Save  │
└────────────────────────────────┘└──────────────────────────┘
EvidenceSection (12 cols): price chart → vital signs → pairs → habits → news|filings
```
- **Goal picker:** four options: own for years, trade now, keep holding, just learning. How the default is chosen: (1) the user's last saved choice, (2) keep holding if the ticker is in their holdings, (3) the questionnaire horizon (short horizon → trade), (4) own for years. The choice changes which questions appear, their order, the default chart range (5Y, 3M or since purchase) and the decision options.
- **QuestionCard:** every card has the same layout:
  - a number, the question and a fixed-width tag (Strong, Weak or Not enough data)
  - the answer in plain words
  - two equal stat tiles
  - a "For your decision:" line
  - an Evidence line (source and period) with an Academy link
- **Question sets:** as in the brief. Each answer comes from existing logic:
  - business strength, price and growth: the scorecard
  - swings: the risk metrics
  - fit with holdings: portfolio fit
  - trend and habits: the Trading Lab studies plus the Edge check
  - catalyst: the earnings calendar
  - possible loss: volatility plus the stop
  - "keep holding" cards: the saved thesis
- **Just learning:** a centered coach intro with five tiles and one "Start with the coach" button.
- **Evidence conflict card:** shown only when the long-term and short-term tags point in opposite directions.
- **Levels:** Beginner and Intermediate use plain labels. Pro uses technical names. Explanations open one at a time. The card states the grade rule ("A = favorable for a long-term investor").
- **Decision panel:**
  - a dollar input that converts risk tiles to dollars
  - a short status for each question
  - the "Your call…" disclaimer
  - three radio options, which depend on the goal
  - one primary save button
  - the default 10% / 25% limits, labelled "default" with a link to set your own
  
  On mobile the panel moves below the cards and is not sticky.

## Phase 1 — Data behind the answers
Each section has four parts: a question title, the data, a "How you'd use this" line and a "Feeds: Q#" tag. A section that cannot fill all four moves to a tab. A section with no data is hidden.
- full-width price chart (existing component) plus six tiles
- vital signs: 12 tiles with usage hints
- "Getting bigger?" next to "Delivers on promises?", at equal height
- "What owning felt like" next to "How much risk?"
- short-term habits: four study tiles with Edge verdicts
- news next to filings

## Phase 1 — Edge check
A pure module, `src/lib/evaluation/edgeCheck.ts`, runs four tests on each study:
- comparison with the stock's normal baseline
- at least 30 cases
- whether the pattern still held over the past 12 months
- multiple testing, using a Benjamini–Hochberg correction across the studies run

The verdict is Real pattern, Weak or Probably noise. Directive study copy (MACD, Price Targets) is rewritten as a description of what happened historically.

## Schema changes (`ticker_theses`)
Add nullable columns:
- `goal` (own / trade / hold / learn)
- `decision` (buy / watch / pass / take / keep / trim / sell)
- `reasons` jsonb (each question's status and answer at save time)
- `amount_usd`
- `recheck_at` timestamptz, set to the next earnings date, or 90 days out when none is known

Add an index on `(user_id, recheck_at)`.

The last goal is stored per user in a new `user_page_preferences` table: `user_id` pk, `stock_goal`, owner-only RLS, with grants. The re-check needs no cron in this pass: due re-checks appear as a badge on the page and in My Research.

## Component tree
- New, in `src/components/research/decision/`:
  - GoalPicker
  - QuestionCard
  - questionSets.ts (pure question-set logic, tested)
  - HoldBanner
  - EvidenceConflictCard
  - DecisionPanel
  - EvidenceSection
  - VitalSigns
  - HabitsSection
- Reused:
  - RolePanel logic, moved into the "Does it fit" and "Is it a strong business?" answers
  - ScorecardPanel logic, used by the question answers
  - PortfolioFitPanel logic, used by the fit and size questions
  - ThesisFields, used in the decision save
  - CoachMode
  - metricGlossary
  - the existing chart, Key Financials, news and filings components
- Retired from the Overview: the CandidateEvaluation wrapper, the panels' current layout, the Key Metrics carousel, the duplicate ticker search, and the pattern blocks that have no data
- Renamed: Quant Lab → Trading Lab, in labels only

## Layout and symmetry rules (added to AGENTS.md)
- Grid: 12 columns, 1200px max width, 24px gutters.
- Spacing and shape: 8/16/24/32 spacing, 24px card padding, 16px card radius, 12px tile radius.
- Side by side: cards in a pair stretch to equal height, and text of variable length goes in its own row.
- Equal widths: tabs, tiles and button groups are equal width, and status tags have a fixed width.
- Buttons: one solid primary button per view in #2563EB. Everything else is outlined.
- Accessibility: a 2px focus ring, radio semantics for the choice controls, and text no smaller than 12px.

## Phase 2 (deferred)
- Email or in-app notifications for re-checks, using a scheduled job
- A "Set your own limits" Investor Policy Statement editor, linked for now
- Full Edge check on the Trading Lab page for every study (Phase 1 covers the four shown)
- Applying the same question layout to the Financials, News and Filings tabs
- Bringing the ETF and crypto views to this design

## Technical details
- Resolver: a TanStack Query hook that combines `useTickerSnapshot` (prices: beta from 1 year against SPY, volatility from 1 year of daily returns annualised, returns) with `useComprehensiveFundamentals` (SEC: ROE, revenue growth as TTM year over year, margins). Each metric has exactly one named source in a registry, `src/lib/metrics/registry.ts`. The scorecard's peer values keep their own peer period, and the card shows that period.
- Tests:
  - `src/test/metricsResolver.test.ts` covers the four INTC conflicts.
  - `edgeCheck.test.ts` covers each threshold and the BH correction.
  - `questionSets.test.ts` covers the goal defaults.
