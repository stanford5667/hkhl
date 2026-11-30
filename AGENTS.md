# Architecture rules

- Use the shared `historyPeriod` calendar-window helper for overview statistics and performance metrics so both selectors analyze the same dates, not a fixed number of trading sessions.
- Derive overview performance from the snapshot's verified price bars, sharing its query cache; this prevents stale local prices from disagreeing with live statistics.
- Calculate stock period returns from the latest verified close and the prior session/calendar boundary; preserve signs and genuine zeros, and return null when historical coverage is missing.
- Use `signedRiskAdjustedReturn` for new investment-plan Sharpe calculations without clamping negatives; preserve saved plan values to avoid rewriting historical records.- Metric explanations come only from `src/data/metricGlossary.ts` via `src/components/education/*`; one source keeps teaching copy consistent.
- Candidate-evaluation math lives in pure modules (`src/lib/evaluation/*`, `supabase/functions/_shared/evaluationMath.ts`) shared by browser and edge functions so results match and stay testable.
- Peer comparisons use `sector-peer-stats` (Polygon closes + SEC XBRL frames, cached daily in `sector_peer_stats`); show "unavailable" below 10 peers instead of grading.
- Position/sector limits read from `DEFAULT_LIMITS` in `src/lib/evaluation/types.ts` until a stored Investor Policy Statement replaces them.
- Theses live in `ticker_theses` (history per ticker), linked to a watchlist item or portfolio company; Watch and Add to portfolio are separate actions.
