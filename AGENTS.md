# Architecture rules

- Use the shared `historyPeriod` calendar-window helper for overview statistics and performance metrics so both selectors analyze the same dates, not a fixed number of trading sessions.
- Derive overview performance from the snapshot's verified price bars, sharing its query cache; this prevents stale local prices from disagreeing with live statistics.
- Calculate stock period returns from the latest verified close and the prior session/calendar boundary; preserve signs and genuine zeros, and return null when historical coverage is missing.
- Use `signedRiskAdjustedReturn` for new investment-plan Sharpe calculations without clamping negatives; preserve saved plan values to avoid rewriting historical records.