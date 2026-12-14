# Roadmap
## Unified Investments Builder
- [x] Add owner-only portfolio stages, saved mixes and atomic paper-tracking commands
- [x] Replace stacked tools with welcome, guided build, results and portfolio detail
- [x] Integrate holdings-led Protect & earn, real-chain contract selection, controlled payoff and transactional paper options
- [x] Verify templates, quiz, historical results before sign-in, draft save, tracking, mix edit, auth-intent resumption, legacy links, mobile table containment and fixture-only option save; 20 new regression checks passed; final full suite: 406 passed, six known failures plus one empty suite; final guest layouts 320/390/768/1280 and standalone Options Analyzer passed
- [ ] Verify options contracts and paper add against live Tradier data — blocked by provider rejecting the configured access token
## Signed-out homepage
- [x] Add a guest-only homepage at / while signed-in users keep the existing Research page
- [x] Add hero, path picker, workflow, three-strategy demo, proof, plan comparison, FAQ, CTA and legal footer
- [x] Reuse the lesson preview and global ticker search; verify mobile CTA visibility, guest interactions and signed-in routing
- [x] Verify 320/390/768/1440 layouts without horizontal overflow, one homepage h1, real preview loading, search, demo switching, FAQ, CTA destinations and signed-in / and /research; full suite: 386 passed, 6 unrelated pre-existing failures
## Full portfolio view
- [x] Make Open my portfolio and /portfolio open the full holdings, cash and rules view
- [x] Reuse portfolio math and saved data; support empty, guest and mobile views without sideways scrolling
- [x] Verify signed-in holding add/readback, saved cash after reload, rules/math, stock command, guest prompt, CSV entry and 320/390/768/1440 widths; 48 regression tests passed; test holding removed
## Stock header cleanup
- [x] Remove the "My portfolio · N" header button and the "Polygon.io · as of …" line; portfolio stays reachable with Cmd/Ctrl+K
- [x] Verify both are gone at 390px and 1440px and the panel opens signed in
## My portfolio stock panel
- [x] Combine holdings and open trades; audited values, weights, gains and 12-month correlations
- [x] Header entry/command, portfolio sheet, rules, filters/sorts and existing add/import flows
- [x] 150 related regression tests; signed-in INTC at 1440×900/390×844, combined row, filters/sorts, math/rules dialogs, command, add/import readback; reading preference unchanged and fixtures removed
- [x] Missing start/cash-flow history leaves since-start return and matched S&P comparison unavailable; full suite retains 6 pre-existing failures and one empty test suite
## Rules engine & money split (phase B)
- [x] investor_rules storage, presets, legacy seeding, cash balance and trading-part split
- [x] Shared/long-term/trading rule catalog, solver with binding + "without" amount; 32 tests
- [x] Your rules box, Edit rules dialog, blocked Buy save, solver-sized trade shares, Portfolio impact limits + split bar
- [x] Monitors in the daily check; live run created 3 notifications, rerun created none
## Decide phase 3
- [x] Atomic owner-only alerts/journal save; Buy 4, Watch 2, Pass cancellation; journal close and reload verified
- [x] Daily 22:15 UTC weekday checker; fixture and live Dec 1 bars, one notification and duplicate prevention verified; email skipped (no verified Loops alert template)
- [x] Audited SPY/SMH/VIX strip, INTC/AMD/SPY shared-builder comparison, picker and keyboard command bar
- [x] 100 stock regression tests; signed-in 1440px/390px saves, audits, commands and all goals checked; full suite has 6 unrelated failures and 1 empty test suite
## Decide phase 1
- [x] Restore earnings dates with unknown-provider provenance
- [x] Plain/Pro labels and compact chart/answer/decision layout
- [x] Verify 69 regression tests and desktop/mobile flows (hold unavailable for unowned INTC; no new personal decision saved)
## Stock number audits
- [x] Trace answer inputs and calculations; use plain language and percentage-first losses
- [x] Add math view, CSV, source table, and authenticated problem reports
- [x] Verify calculations, access rules, and desktop/mobile stock flows (holding-goal browser checks unavailable: INTC not owned)
## Second pass (not started)
- Re-check notifications (email/in-app) for decisions whose `recheck_at` is due; today they only show on the page
- Investor Policy Statement editor replacing default 10%/25% limits ("Set your own" links to the investment plan for now)
- Edge check on every Trading Lab study result (trade questions already use it)
- Question-card layout on Financials, News and Filings tabs
- "Compare with a peer" for non-trade goals (trade comparison completed)
- Explainers beyond worst drop, volatility, beta and P/E
- ETF/crypto decision flows
- Prompt to backfill share counts on existing portfolio rows
## Decide phase 2
- [x] Trade plan math, rules, past-drop calculations and 92 regression tests
- [x] Owner-only plan storage and saved-decision values
- [x] Editable chart lines, plan box, rules dialog and audits
- [x] Signed-in drag/edit/rules/save/reload, CSV and 1440px/390px verification; weekday fallback explicitly disclosed (holiday calendar unavailable)

## Stock-tab correction
- [x] Restore every goal’s full decision column on all evidence tabs
- [x] Add cached-evidence takeaways and neutral tabs with non-status dots
- [x] Verify Own/Trade/Learn in Standard on all eight tabs at 1440×900 and 390×844; light/dark screenshots, chip preservation, linked takeaways and no duplicated panels; 66 regression tests passed

## Stock chart tools
- [x] Full-screen chart with ranges, types, scales, indicators, compare, measure, events, snapshot and plan dragging
- [x] Saved per-user settings and independent chart price alerts
- [ ] Verify pure indicator fixtures, alert rules and existing stock tests
- [ ] Verify signed-in INTC desktop/phone expansion, tools, audit, alerts and settings reload; keep reading preference unchanged
## Smart Money removal
- [x] Remove Smart Money from the sidebar, the phone menu and the research hub card grid
- [x] Verify the hub and menus show no Smart Money signed in, and the page still opens by address
## My Research hidden
- [x] Hide My Research from the sidebar and the phone bottom bar; the page itself stays
- [x] Verify no button anywhere opens it, signed in at 1440px and 390px, and the page still opens by address
## Themes Map removal
- [x] Remove the Themes Map entry from the sidebar
- [x] Remove the page and its route, and clear every link that leads to it; saved theme data stays
- [x] Verify the route no longer renders the map, the landing-page card is gone, and the rest of the app is unaffected

## Portfolio renamed to Investments
- [x] Rename the page heading, top-bar title and the stock command that opens it to "Investments"
- [x] Verify /portfolio shows "Investments", the stock command opens it, and the sheet wording is unchanged
- [x] Rename the sidebar entry, the phone menu entry and the in-page label to "Investments Builder"
- [x] Verify the sidebar, phone menu and page show no "Portfolio Builder"; the page heading still reads "Build Your Portfolio"

## Research product showcase
- [x] Capture real stock chart, Business, decision, Investments Builder historical results, Buy the Dip RSI results and academy; optimize WebP and document refresh
- [x] Replace only Research content with exact six-section copy and working search/navigation
- [x] Verify 1440/768/390/320 layouts, primary CTA visibility, screenshot switching, keyboard tabs, 2×2 phone tabs, builder navigation, signed-in root, page metadata and unchanged signed-out homepage; build OK
- [x] Remove Trading Lab everywhere: stock page tab, standalone /quant-lab page, sidebar/nav entries, and any link that leads to it

## Research approved design refresh
- [x] Update final copy, eight-section order, aligned showcase, numbered close-ups and color bands only on Research
- [x] Capture signed-out 2x stock, portfolio and academy close-ups; refresh screenshot instructions
- [x] Check desktop 1280/1440 and phone 390: aligned tabs, search opens, final copy, decoded images, no split words or horizontal clipping; build OK

## Simple stock research
- [ ] Add deterministic short version, compact header and persisted Simple/Detailed selection
- [ ] Simplify chart and rules; group heavy evidence in Dig deeper; replace Business table with cards
- [ ] Test missing data and layout at desktop/phone sizes; refresh signed-out Simple screenshots
