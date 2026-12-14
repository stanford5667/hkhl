# Refreshing the real product screenshots

These are actual preview captures, not mockups. Capture signed out at 1440px wide with `device_scale_factor=2` in the dark theme, with no cursor, sign-in dialog, sidebar, top navigation, or floating help/data control. Do not edit numbers or replace missing values. Wait for prices, answers, and chart animations to finish before capturing.

- `stock-chart.webp`: `/stock/AAPL?goal=own&tab=overview`, capture the content containing AAPL, the section tabs and the side panel (it follows the active tab). Use a roughly 1100px-high desktop viewport so the chart and decisions fit together.
- `stock-business.webp`: `/stock/AAPL?goal=own&tab=financials`. Capture only the region “Stock answers and decision”, after the real strong-business answer and SEC source have loaded, with Show details collapsed and Buy/Watch/Pass visible. Use a 1440×900 viewport so the panel is a close-up, not a full-page view.
- `decision.webp`: crop just the region labelled “Stock answers and decision” from the stock page, signed out to avoid exposing private portfolio balances.
- `portfolio.webp`: Investments Builder → Start from a template → Classic 60/40 → See past performance. Capture “Past performance results” from the dollar headline through the bottom of the three metric cards after the full chart appears. Exclude save/tracking controls and provenance details below the cards. This is a real historical simulation, not live trading. A public-safe portfolio detail can replace this later; do not publish private holdings without permission.
- `academy.webp`: `/academy` opens Investment Masterclass. Crop just its header from the top of the course card through the instructor, including title, modules and lessons. Exclude video, curriculum and membership cards. Pause any preview video on a suitable real frame.

Capture PNGs temporarily outside the repository. Convert with Pillow:

```python
from PIL import Image
image = Image.open('/tmp/capture.png').convert('RGB')

# Keep the native 2x pixel dimensions for sharp close-ups.
image.save('public/screenshots/stock-chart.webp', 'WEBP', quality=90, method=6)
```

Keep these WebP files in this explicitly requested directory. Frames, grey dots and captions are rendered by Research.tsx, not baked into the images. Recheck `/research` on desktop and phone and publish to update the live site.

Numbered dots are rendered by Research.tsx, not baked into the images. After every refresh, check their percentage coordinates against the question/source/decision, headline/chart/metrics and title/module count/instructor. Do not edit the underlying screen, values or source text to fit a marketing claim. Capture with the pointer outside the content; remove the shell and floating controls by cropping.
