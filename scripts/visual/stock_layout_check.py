# Visual regression check for the stock Decide layout at 1024/1050/1280/1440px and phone.
# Run: lovable auth-session --json --self, then python3 scripts/visual/stock_layout_check.py (exits 1 on overlap or clipping).
import asyncio, sys
from pathlib import Path
from playwright.async_api import async_playwright, expect
from lovable_playwright_defaults import signed_in_context
OUT=Path("/tmp/stock-layout-shots"); OUT.mkdir(exist_ok=True)
expect.set_options(timeout=30_000)
JS="""() => {
 const bad=[]; const r=e=>e.getBoundingClientRect(); const vis=e=>{const b=r(e);return b.width>0&&getComputedStyle(e).display!=='none'};
 const hit=(a,b)=>!(a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top);
 document.querySelectorAll('.stock-section-tab').forEach(t=>{
   const parts=[...t.children].filter(vis);
   for(let i=0;i<parts.length;i++)for(let j=i+1;j<parts.length;j++) if(hit(r(parts[i]),r(parts[j]))) bad.push('overlap in '+t.textContent);
   parts.forEach(p=>{ if(r(p).right>r(t).right+0.5||r(p).left<r(t).left-0.5) bad.push('clipped '+t.textContent); });
 });
 document.querySelectorAll('.stock-answer-tabs [role=tab] span').forEach(s=>{ if(s.scrollWidth>s.clientWidth+1) bad.push('chip/label clipped '+s.textContent); const p=s.closest('[role=tab]'); if(r(s).left<r(p).left-0.5||r(s).right>r(p).right+0.5) bad.push('outside tile '+s.textContent)});
 return bad; }"""
async def main():
  async with async_playwright() as pw:
    b=await pw.chromium.launch(headless=True); ctx=await signed_in_context(b); page=await ctx.new_page()
    fails=0
    for w,h in [(1024,800),(1050,800),(1280,800),(1440,900),(390,844)]:
      await page.set_viewport_size({"width":w,"height":h})
      await page.goto("http://localhost:8080/stock/AAPL?goal=own",wait_until="domcontentloaded")
      tabs=page.get_by_role("tablist",name="Decision answers")
      await expect(tabs.get_by_role("tab").first).to_be_visible()
      await expect(page.get_by_role("tab",name="Business",exact=True)).to_be_visible()
      bad=await page.evaluate(JS)
      await page.locator('[aria-label="Stock answers and decision"]').screenshot(path=str(OUT/f"right-{w}.png"))
      await page.locator('.stock-section-tabs').screenshot(path=str(OUT/f"tabs-{w}.png"))
      buy=page.get_by_role("radio",name="Buy",exact=False).first
      await buy.scroll_into_view_if_needed(); await expect(buy).to_be_in_viewport()
      print(w,"issues:",bad or "none"); fails+=len(bad)
    await b.close(); sys.exit(1 if fails else 0)
asyncio.run(main())
