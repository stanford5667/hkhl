# Architecture rules

- Use the shared `historyPeriod` calendar-window helper for overview statistics and performance metrics so both selectors analyze the same dates, not a fixed number of trading sessions.
- Derive overview performance from the snapshot's verified price bars, sharing its query cache; this prevents stale local prices from disagreeing with live statistics.
- Calculate stock period returns from the latest verified close and the prior session/calendar boundary; preserve signs and genuine zeros, and return null when historical coverage is missing.
- Use `signedRiskAdjustedReturn` for new investment-plan Sharpe calculations without clamping negatives; preserve saved plan values to avoid rewriting historical records.- Metric explanations come only from `src/data/metricGlossary.ts` via `src/components/education/*`; one source keeps teaching copy consistent.
- Candidate-evaluation math lives in pure modules (`src/lib/evaluation/*`, `supabase/functions/_shared/evaluationMath.ts`) shared by browser and edge functions so results match and stay testable.
- Peer comparisons use `sector-peer-stats` (Polygon closes + SEC XBRL frames, cached daily in `sector_peer_stats`); show "unavailable" below 10 peers instead of grading.
- Position/sector limits read from `DEFAULT_LIMITS` in `src/lib/evaluation/types.ts` until a stored Investor Policy Statement replaces them.
- Theses live in `ticker_theses` (history per ticker), linked to a watchlist item or portfolio company; Watch and Add to portfolio are separate actions.

# Stock decision page
- Stock Overview is a one-screen guided flow (`src/components/research/decision/*`) built from pure question sets (`src/lib/decision/*`); ETF/crypto keep their own views.
- Keep the evidence card and its tabs first below the stock identity on mobile, beside the answers on desktop; share verified snapshot bars with the metrics resolver so chart and evidence agree.
- Every displayed stock metric comes from `resolveMetrics` (`src/lib/metrics/*`), one registered source and period each; conflicting numbers broke user trust.
- Goal (`?goal=`) lives in the URL so the Decide tab subtitle and the setup panel share it; flow state is per ticker+goal in sessionStorage so switching goals loses nothing; saved goal/setup go to `user_page_preferences`, decisions to `ticker_theses`.
- Pattern claims must pass `edgeCheck` (baseline, ≥30 cases, still true in past year, BH-corrected) before being called real.

# Layout & symmetry
- 12-col grid, max-width 1200px centered, 24px gutters; 8/16/24/32 spacing; cards 24px padding + 16px radius, inner tiles 12px radius.
- Side-by-side cards stretch to equal height; variable-length text goes full width or its own row, never leaving blank space beside a shorter card.
- Equal-width groups: tabs, goal tiles, stat tiles, decision buttons, header button pair; status tags are fixed width.
- One solid primary button per view using the `cta` token (#2563EB, passes 4.5:1 with white); everything else outlined.
- Visible 2px focus ring; radio semantics for goal, level and decision choices; no text under 12px.

- SEC ratios (revenue growth, net margin, ROE) come only from `secRatios` in `_shared/evaluationMath.ts`, tested against INTC filings, so they can't drift to the wrong field.
- Question status chips are text (`QuestionView.chip`), tone from `status`; colour never carries meaning alone.
- Stock answer audits capture the same builder/resolver inputs and outputs, with per-answer method versions; never recalculate a parallel answer for provenance.
- Preserve provider identity and supplied timestamps through price, SEC, earnings and preference paths; leave unknown timestamps/providers explicit instead of inferring them.
- Number reports permit authenticated self-inserts and administrator reads only; CSV exports escape spreadsheet formulas.

- Decide uses one selected answer and inline summary/saved controls; reuse the flow reducer for reviewed questions and persisted choices so layout changes do not alter saved records.
- Trade-only plan defaults, sizing, weekday holding dates and audits use the pure `tradePlan` module; editable prices persist separately from immutable saved decisions so later edits never rewrite a saved decision.
- Past-drop results use the same distance condition as `similarSetupStudy`, with a distinct 20-session sample and daily-low stop touches; daily bars cannot establish intraday stop/target ordering.

- Trade decision inserts atomically replace active alerts and open Buy journal records through one database trigger; partial saves must never leave a decision without its alerts.
- Alert checks share pure daily-range/SMA-cross math and atomically create existing in-app notifications; daily bars show touches, never claimed execution prices.
- Trade comparisons use shared question builders and default plans for every row with identical user rules; journal R uses immutable saved entry/stop, not later plan edits.
- Stock section tabs (Chart, Financials, News, Filings, Backtest) render inside the Decide left card and mirror `?tab=`, so answers stay visible while reading evidence.
- The Decide right card uses `CompactAnswer` (question, one sentence, meaning, plain source + Check the math); detail tiles stay behind "Show details" to keep decisions above the fold.
- Chart drops bars via `filterBadBars` (local 21-bar median range) and reports the count in the caption/sources; bad ticks must never stretch the axis.
- Non-trade goals show `LimitsBox` (Own/Learn limits, Hold position) from pure `limitsBox.ts`, using the same inputs as the swings/fit/size/sell answers, so the right card has no empty band and every rule links to an existing audit.
- Floating help/chat/dev buttons are hidden on stock routes so nothing covers the decision controls.
- Stock Overview is the only content for stock routes; StockDetailLayout hides its page-level tabs for stocks.
- Stock keyboard commands own Cmd/Ctrl+K on stock routes so the global search does not open over the stock command dialog.
- Stock left card tabs are Chart · Business · Themes · Portfolio impact · More (News/Filings/Backtest); `?tab=financials` aliases Business and goal defaults come from `defaultSection`.
- The Trading Lab feature is retired: no `/quant-lab` route, page, or link may point at it.
- Stock evidence tabs never filter answers or replace the decision path; linked takeaways publish existing tab results through TabEvidenceContext without parallel fetching or metric calculations.
- Business tab data comes only from `stock-business` (SEC companyfacts 10-K annual facts + same-SEC-industry XBRL frame medians, cached per filing in `cached_api_data`); "How to use it" text is deterministic from `fundamentalNotes.ts`, never AI.
- Themes are the only AI-written text: `stock-themes` cites only collected filings/news, `themeValidation.ts` drops themes with <2 distinct collected URLs, mention counts are computed in code, results cached 24h in `stock_themes`; generation requires sign-in to bound AI cost.
- Portfolio impact math lives in pure `portfolioImpact.ts` (buy-and-hold value series from current share counts, ≥252 shared days for beta/worst drop).
- Investor rules live in pure `src/lib/rules/catalog.ts` (catalog, presets, money split, $10/1-share solver) with context from `rules/context.ts`; Own amount default and Trade shares come from the solver so every number shown obeys the same rules.
- Rule settings persist in `investor_rules` (one row per rule) plus preset/trading part/cash on `user_page_preferences`; first load seeds from the questionnaire and phase-2 trade columns, which are no longer read for limits.
- Rule monitors (drawdown brake, weekly loss, rebalance band, time limit) run in `check-price-alerts` via pure `_shared/rulesMonitor.ts` and insert `rule_monitor` notifications deduped by `dedupe_key`.
- Stock My portfolio combines sized holding lots with open journal lots in pure `myPortfolio.ts`, sharing Portfolio impact's batched closes; panel diagnostics explicitly use invested-money denominators without changing purchase gates.
- Portfolio sheets cover navigation while nested dialogs rise above them through scoped CSS; account totals require complete share/close coverage and an entered cash balance.
- `/portfolio` and stock portfolio commands use the shared MyPortfolioPanel in full-page mode, retaining the viewed ticker in `?stock=`; one view keeps holdings, cash, rules and audit arithmetic consistent.

- Stock chart tools stay on lightweight-charts v4; dedicated overlay scales form synchronized lower indicator panels without breaking the existing chart workspaces.
- Stock chart indicator formulas reuse `lib/charting/indicators` through pure `lib/chart/indicators`; audits export the same input history, and smoothing uses Wilder averages so RSI remains reproducible.
- Stock-only chart fetching lives in `useStockChartData`, separate from the existing dashboard hook; it uses verified Polygon aggregates without synthetic fallback.
- Chart preference writes are serialized and update only chart settings; independent `price_level` alerts survive trade-decision saves and reuse the daily alert checker.

- InvestmentsHub owns one portfolio lifecycle (welcome → guided mix → historical results → draft/live detail); both builder and sim routes use it and legacy `?sim=` opens Live tracking, so paper trading is a stage of the saved portfolio, not a second tool.
- Unified investment math lives in `lib/investments/portfolio`; owner-checked transactional commands save/start portfolios and add portfolio options together with cash, so partial writes cannot create an incomplete paper account.
- Portfolio options use real side quotes and controlled expiry payoff math; missing quotes remain unavailable and covered-call shares are checked on save, so modeled payoffs never become invented trade prices.

- Investment historical charts request the optional exact compounded series from `ai-calculate-metrics`; headline metrics and chart use the same return path, preventing independent-fetch drift while other callers retain their current response.

- Research owns its product showcase and route-specific metadata; real WebP screenshots stay in `public/screenshots` with refresh notes, while Home retains the signed-out root content to isolate the two audiences.
- Stock section tabs and answer tiles never overlap or clip: tabs drop the icon, then use short labels via container queries; answer tiles wrap with auto-fit. `scripts/visual/stock_layout_check.py` guards 1024–1440px and phone.
- Business tab shows grouped measure cards (no table): value, peer pill, peer bar, sparkline, how-to-use note; verdict pill counts measures worse than peers.
- Firecrawl calls use the v2 API and read search results from `data.web` (normalized to a flat array); v1 was retired and returns 410.
