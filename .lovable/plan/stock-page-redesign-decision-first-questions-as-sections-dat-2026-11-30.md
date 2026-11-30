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

## Phase 1 — Overview: a one-screen guided flow
The Overview fits on one screen, about 1000px tall at 1440px wide, with only a footer line below it. The goal picker and question sets stay as planned; only the layout and flow change.

```text
Row A ┌ ticker/price (3) ┬ "What are you deciding?" 4-segment radio (6) ┬ Watch | Add (3) ┐
Row B ┌ PriceStrip: ~140px line + 50-day avg + volume · range buttons · 3M,1Y,day range,50d ┐
Row C ┌ StepList (4)          ┬ step content (8, min-height ~560px)                  ┐
      │ Should I own INTC?    │ Setup / Question n of N / Summary / Saved          │
      │ 2 of 5 reviewed ▓▓░░  │                                                    │
      │ Your setup $1,000·20% │                                                    │
      │ ① … ⑤ (dot + short)   │                                                    │
      │ Your decision         │ ← previous          [Next: … →] (one primary)      │
Footer: Financials · News · Filings · Backtest · Trading Lab · "Educational, not investment advice"
```

### Steps
1. **Setup** (skipped for Keep holding):
   - Title: "Quick setup"
   - Left box, "Amount": a $ field with $500 / $1,000 / $5,000 chips
   - Right box, "Biggest drop you'd hold through": 10% / 20% / 30% / 50% chips, quietly prefilled from the questionnaire
   - One live line, centered and larger, that updates with both choices: "$1,000 could fall to $800 and you'd hold"
   - Footer: small grey "Shows results in dollars · change anytime" on the left, primary "Start →" on the right
   - No intro or explanation text
   
   **Brevity rule for every step:** labels of 2–6 words, and at most one helper line.
2. **Question steps**, one at a time:
   - a header, "Question n of N · {question}", with a fixed-width data-quality tag: Solid data, Thin data, Not enough data or Example
   - the answer, two tiles and a small comparison bar chart
   - "For your decision", the evidence line and the lesson link
   - Back and Next buttons; the last question's button reads "See my summary", "Build my trade plan" or "Review my position"
   
   Opening a question marks it reviewed.
3. **Summary:**
   - one row per question, which can be tapped to revisit; unreviewed rows read "Not reviewed yet: tap to review"
   - the evidence-disagrees note, when it applies
   - the disclaimer
   - three large equal choice buttons, each with a one-line meaning
   - Save stays disabled until a choice is made
   
   The decision appears only here.
4. **Saved:**
   - "You chose {choice} on {TICKER}"
   - what was saved: reasons, price, setup
   - three tiles: next check-in, what we'll check, setup
   - next actions: Compare with a peer, Evaluate another, My decisions
   - "Edit this decision"

### Swings question
The question compares the stock with the user's own limit: ratio = worst drop ÷ limit. The worst drop comes from the resolver (1-year maximum drawdown).

Verdict, where ratio = worst drop ÷ the user's limit:

| Ratio | Verdict |
|---|---|
| 1 or less | "Yes, within your limit" |
| More than 1, up to 2.5 | "Only at a smaller size" |
| More than 2.5 | "Likely not at this size" |

Pure function: `swingsVerdict(drawdown, limit)`, with tests at each boundary.

Tiles and bars: your limit, a typical bad month (5th-percentile 21-day return) and the worst drop, all labelled "On $X invested".

### In-place explainers
`ExplainerSwap` replaces the comparison area with an explanation, and "Back to comparison" restores it. Worst drop comes first, then volatility, beta and P/E.

The worst-drop explainer has:
- a mini chart of peak → low → now, using the real peak and low prices and dates from the snapshot bars
- five points: what it is; $X at the peak became $Y at the low; it is worth $Z today, N% below the peak; why selling near the low matters; history, not a forecast

### Just learning
It runs the long-term question set. Each step opens with "Your turn first: {question}?" and three options. Then it shows "You said X. That matches the evidence" or "The evidence points to Y", followed by the explanation. Guesses are saved with coach progress.

### Mobile
The step list collapses into a progress bar with "Step n of N", and the list opens in a drawer. Content runs full width, with a sticky Back/Next bar at the bottom.

### State model
`useDecisionFlow(ticker, goal)` is a reducer that holds the following for each goal:
- `step` (setup | q1…qN | summary | saved)
- `reviewed: Set<qid>`
- `guesses: Record<qid, option>`
- `choice`

Moving between steps is free, and Next follows the linear order. Flow state is kept in sessionStorage for each ticker and goal, so a reload resumes the flow. Durable data goes to Cloud.

### Removed from Overview
- the long "All the data behind the answers" section
- the CandidateEvaluation wrapper and its panels' layout
- the Key Metrics carousel
- the full chart block
- the vital-signs grid
- the risk, performance and habit sections
- the news and filings previews

Each data point now lives as evidence inside its question. The detailed data stays in the tabs.

## Phase 1 — Edge check
A pure module, `src/lib/evaluation/edgeCheck.ts`, runs four tests on each study:
- comparison with the stock's normal baseline
- at least 30 cases
- whether the pattern still held over the past 12 months
- multiple testing, using a Benjamini–Hochberg correction across the studies run

The verdict is Real pattern, Weak or Probably noise. Directive study copy (MACD, Price Targets) is rewritten as a description of what happened historically.

## Schema and persistence
- New columns on `ticker_theses`, all nullable:
  - `goal`
  - `decision`
  - `reasons` jsonb (each question's status and answer)
  - `amount_usd`
  - `drop_limit_pct`
  - `price_at_decision`
  - `recheck_at` (next earnings, or 90 days out), with an index on `(user_id, recheck_at)`
- New table `user_page_preferences`, keyed on `user_id`:
  - `stock_goal`
  - `setup_amount_usd`
  - `drop_limit_pct`
  - owner-only RLS, with grants
- New columns on `coach_sessions`: `guesses` jsonb, plus `goal`.
- Guests keep setup values and progress in sessionStorage. Saving prompts sign-in through AuthGateDialog.
- No cron in this pass: due re-checks show as a badge.

## Component tree
- `src/components/research/decision/`:
  - DecisionOverview (Rows A–C plus the footer)
  - GoalSwitch
  - PriceStrip, which reuses the snapshot bars and existing chart primitives
  - StepList and MobileStepBar
  - SetupStep
  - QuestionStep, with ComparisonBars
  - ExplainerSwap, with DrawdownExplainer
  - SummaryStep
  - SavedStep
  - questionSets.ts, swingsVerdict.ts and useDecisionFlow.ts
- Reused:
  - role, scorecard and portfolio-fit logic, used as question answers
  - ThesisFields, in the summary reasons
  - CoachMode content, in Just learning
  - metricGlossary, in the explainers
  - the metrics resolver
- The ALAOverviewTab body for stocks is replaced by DecisionOverview. ETF and crypto views are untouched.

## Phase 2 (deferred)
- Notification emails for re-checks
- The Investor Policy Statement editor
- Edge check across all Trading Lab studies
- The question layout on the Financials, News and Filings tabs
- "Compare with a peer" side by side, linked to a stub list for now
- Explainers beyond the four named
- The ETF and crypto views

## Layout and symmetry rules (added to AGENTS.md)
- Grid: 12 columns, 1200px max width, 24px gutters.
- Spacing and shape: 8/16/24/32 spacing, 24px card padding, 16px card radius, 12px tile radius.
- Side by side: cards in a pair stretch to equal height, and text of variable length goes in its own row.
- Equal widths: tabs, tiles and button groups are equal width, and status tags have a fixed width.
- Buttons: one solid primary button per view in #2563EB. Everything else is outlined.
- Accessibility: a 2px focus ring, radio semantics for the choice controls, and text no smaller than 12px.

## Technical details
- Resolver: a TanStack Query hook that combines `useTickerSnapshot` (prices: beta from 1 year against SPY, volatility from 1 year of daily returns annualised, returns) with `useComprehensiveFundamentals` (SEC: ROE, revenue growth as TTM year over year, margins). Each metric has exactly one named source in a registry, `src/lib/metrics/registry.ts`. The scorecard's peer values keep their own peer period, and the card shows that period.
- Tests:
  - `src/test/metricsResolver.test.ts` covers the four INTC conflicts.
  - `edgeCheck.test.ts` covers each threshold and the BH correction.
  - `questionSets.test.ts` covers the goal defaults.
  - `swingsVerdict.test.ts` covers each verdict boundary.
  - `useDecisionFlow.test.ts` covers the reviewed and progress state and Next order.
