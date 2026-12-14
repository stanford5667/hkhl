# Refreshing the real product screenshots

These are actual preview captures, not mockups. Capture at 1440px wide in the dark theme, with no cursor, sign-in dialog, sidebar, top navigation, or floating help/data control. Do not edit numbers or replace missing values. Wait for prices, answers, and chart animations to finish before capturing.

- `stock-chart.webp`: `/stock/AAPL?goal=own&tab=overview`, capture the content containing AAPL, Chart and “Should I own AAPL?”. Use a roughly 1100px-high desktop viewport so the chart and decisions fit together.
- `stock-business.webp`: same page, select Business and wait for the “Is it a healthy business?” table. Capture the table together with the decision panel.
- `decision.webp`: crop just the region labelled “Stock answers and decision” from the stock page, signed out to avoid exposing private portfolio balances.
- `portfolio.webp`: Investments Builder → Start from a template → Classic 60/40 → See past performance. Capture the “Past performance results” section after the full chart appears. This is a real historical simulation, not live trading. A public-safe portfolio detail can replace this later; do not publish private holdings without permission.
- `strategy-test.webp`: sign in with an authorized preview session, open `/stock/AAPL?goal=own&tab=backtest`, select “Buy the Dip”, then “Build my strategy with AI”. Wait for “AAPL - Rsi Strategy” and the complete benchmark chart. Crop only the result dashboard. The app names this preset's underlying RSI strategy “Rsi”. Do not capture account information or the adjacent personal decision panel.
- `academy.webp`: `/academy` opens Investment Masterclass. Crop its header, modules/lessons information and membership card. Pause any preview video on a suitable real frame.

Capture PNGs temporarily outside the repository. Convert with Pillow:

```python
from PIL import Image
image = Image.open('/tmp/capture.png').convert('RGB')
image.thumbnail((1600, 2200))
image.save('public/screenshots/stock-chart.webp', 'WEBP', quality=86, method=6)
```

Keep these WebP files in this explicitly requested directory. Frames, grey dots and captions are rendered by Research.tsx, not baked into the images. Recheck `/research` on desktop and phone and publish to update the live site.
