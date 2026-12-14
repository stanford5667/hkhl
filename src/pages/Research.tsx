import { useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowRight, BookOpen, ChartCandlestick, FlaskConical, PieChart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const SCREENS = [
  { id: "research", title: "Research with AI", subtitle: "Guided answers on any stock", image: "stock-business", caption: "Stock research · Is it a healthy business?", alt: "AAPL Business tab showing SEC financial measures, five-year trends and the Should I own AAPL decision panel", icon: ChartCandlestick },
  { id: "portfolio", title: "Build a portfolio", subtitle: "Templates, sliders, instant estimate", image: "portfolio", caption: "Investments Builder", alt: "Investments Builder historical results for a Classic 60/40 mix, with portfolio growth versus cash and risk metrics", icon: PieChart },
  { id: "test", title: "Test an idea", subtitle: "See how it would have done", image: "strategy-test", caption: "Strategy test · Buy the Dip on AAPL", alt: "Real AAPL Buy the Dip RSI strategy backtest, showing historical returns, execution costs and an equity curve versus buy and hold", icon: FlaskConical },
  { id: "learn", title: "Learn", subtitle: "92 lessons from fund managers", image: "academy", caption: "Academy · Investment Masterclass", alt: "Investment Masterclass course header with four modules, 92 lessons, lesson preview and membership card", icon: BookOpen },
] as const;

function ProductWindow({ image, caption, alt, eager = false, className = "" }: { image: string; caption: string; alt: string; eager?: boolean; className?: string }) {
  return <figure className={`min-w-0 overflow-hidden rounded-2xl border border-border bg-card shadow-xl shadow-black/10 ${className}`}>
    <figcaption className="flex min-h-11 items-center gap-3 border-b border-border px-4 py-3">
      <span className="flex shrink-0 gap-1.5" aria-hidden="true">{[0, 1, 2].map(dot => <span key={dot} className="h-2 w-2 rounded-full bg-muted-foreground/50" />)}</span>
      <span className="min-w-0 text-xs font-medium leading-5 text-muted-foreground">{caption}</span>
    </figcaption>
    <img src={`/screenshots/${image}.webp`} alt={alt} loading={eager ? "eager" : "lazy"} fetchPriority={eager ? "high" : "auto"} decoding="async" width={image === "decision" ? 466 : image === "academy" ? 1104 : image === "portfolio" ? 900 : image === "strategy-test" ? 596 : 1184} height={image === "decision" ? 848 : image === "academy" ? 1100 : image === "portfolio" ? 800 : image === "strategy-test" ? 949 : 1015} className="block h-auto w-full" />
  </figure>;
}

function ResearchActions() {
  const openSearch = () => window.dispatchEvent(new Event("assetlabs:open-search"));
  return <div className="grid gap-3 sm:grid-cols-2">
    <Button size="lg" onClick={openSearch} className="h-auto min-h-12 whitespace-normal bg-cta px-5 py-3 text-sm font-semibold text-white hover:bg-cta/90">Research a stock free <ArrowRight className="ml-2 h-4 w-4 shrink-0" aria-hidden="true" /></Button>
    <Button asChild variant="outline" size="lg" className="h-auto min-h-12 whitespace-normal px-5 py-3 text-sm"><Link to="/portfolio-visualizer">Build a portfolio</Link></Button>
  </div>;
}

export default function ResearchPage() {
  const [params, setParams] = useSearchParams();
  const selected = SCREENS.some(screen => screen.id === params.get("showcase")) ? params.get("showcase")! : "research";
  useEffect(() => {
    const previousTitle = document.title;
    const description = document.querySelector('meta[name="description"]');
    const previousDescription = description?.getAttribute("content");
    document.title = "A smarter way to research stocks. | Asset Labs AI";
    description?.setAttribute("content", "Your own AI analyst. Protect your investment portfolio with facts. Clear answers shouldn't cost a fortune.");
    return () => {
      document.title = previousTitle;
      if (previousDescription != null) description?.setAttribute("content", previousDescription);
    };
  }, []);

  return <div className="bg-background text-foreground">
    <div className="mx-auto w-full max-w-[1200px] px-6 pb-16 pt-6 sm:pt-10 lg:pt-12">
      <section aria-labelledby="research-headline" className="grid items-center gap-8 lg:grid-cols-12 lg:gap-8">
        <div className="min-w-0 lg:col-span-6">
          <h1 id="research-headline" className="font-display text-[40px] font-bold leading-[1.05] tracking-tight sm:text-5xl xl:text-[64px]">A <span style={{ color: "#60A5FA" }}>smarter way</span> to research stocks.</h1>
          <p className="mt-6 max-w-xl text-[19px] leading-relaxed text-muted-foreground">Your own AI analyst. Protect your investment portfolio with facts. Clear answers shouldn't cost a fortune.</p>
          <div className="mt-6 max-w-xl"><ResearchActions /></div>
          <p className="mt-4 text-xs leading-5 text-muted-foreground">Free plan · No credit card · Educational, not investment advice</p>
        </div>
        <ProductWindow image="stock-chart" caption="Asset Labs AI · Stock research · AAPL" alt="Real AAPL stock research screen with a zoomable candlestick chart and the Should I own AAPL guided decision panel" eager className="lg:col-span-6" />
      </section>

      <section aria-labelledby="action-heading" className="mt-16 sm:mt-24">
        <header className="mb-6 text-center"><h2 id="action-heading" className="font-display text-3xl font-bold sm:text-4xl">See it in action</h2><p className="mt-3 text-base text-muted-foreground">The real screens, not a feature list. Click through.</p></header>
        <Tabs value={selected} onValueChange={value => setParams(previous => { const next = new URLSearchParams(previous); next.set("showcase", value); return next; }, { replace: true, preventScrollReset: true })}>
          <TabsList aria-label="See it in action" style={{ background: "transparent", border: 0, borderRadius: 0, padding: 0, overflow: "visible" }} className="grid h-auto w-full grid-cols-2 gap-2 md:grid-cols-4">
            {SCREENS.map(screen => <TabsTrigger key={screen.id} value={screen.id} style={{ borderRadius: 12, background: selected === screen.id ? "hsl(var(--cta) / 0.1)" : "hsl(var(--card))", borderColor: selected === screen.id ? "hsl(var(--cta))" : "hsl(var(--border))", color: "hsl(var(--foreground))" }} className="h-full min-h-[100px] min-w-0 flex-col items-start justify-start gap-2 whitespace-normal border p-4 text-left focus-visible:ring-2 focus-visible:ring-cta">
              <span className="flex items-center gap-2 text-sm font-semibold"><screen.icon className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />{screen.title}</span><span className="text-xs font-normal leading-5 text-muted-foreground">{screen.subtitle}</span>
            </TabsTrigger>)}
          </TabsList>
          {SCREENS.map(screen => <TabsContent key={screen.id} value={screen.id} className="mt-6 focus-visible:ring-2 focus-visible:ring-cta"><ProductWindow {...screen} className="mx-auto max-w-[980px]" /></TabsContent>)}
        </Tabs>
      </section>

      <section aria-labelledby="founder-heading" className="mt-16 grid gap-6 rounded-2xl border border-border bg-card p-6 sm:mt-24 lg:grid-cols-[200px_1fr] lg:gap-8">
        <div role="img" aria-label="Founder photo placeholder" className="flex h-[200px] w-[200px] max-w-full items-center justify-center rounded-2xl border border-dashed border-border bg-secondary/40 text-sm text-muted-foreground">Founder photo</div>
        <div><p className="text-xs font-semibold tracking-[0.16em] text-primary">WHY I BUILT ASSET LABS</p><h2 id="founder-heading" className="mt-3 max-w-3xl font-display text-2xl font-bold leading-tight sm:text-3xl">The best investors I worked with never guessed. They did their homework.</h2><p className="mt-4 text-base leading-7 text-muted-foreground">I spent a decade running a successful family office and investing across strategies, time frames and asset classes. The best investments come from deep research to uncover hidden value where others are unable to, and properly managing the risk of how much money to throw into any one idea. Asset Labs is the analyst I'd want next to me, built for individual investors.</p><p className="mt-5 text-sm font-semibold">Chris Stanford · Founder</p></div>
      </section>

      <section aria-label="Depth, clarity and automation" className="mt-8 grid gap-4 md:grid-cols-3">
        {[
          ["01 · DEPTH", "Do the homework in minutes", "We read company reports, financials and news on every stock, and pull out what matters."],
          ["02 · CLARITY", "Answers, not data dumps", "Every number comes with what it means for you, based on how much risk you're comfortable with."],
          ["03 · AUTOMATION · COMING", "Put your plan on autopilot", "Test an idea on past prices today. Soon, let it run automatically within limits you set."],
        ].map(([eyebrow, title, text], index) => <article key={title} className="rounded-2xl border border-border bg-card p-6"><p className={`text-xs font-semibold tracking-wider ${index === 2 ? "text-purple-400" : "text-primary"}`}>{eyebrow}</p><h2 className="mt-4 font-display text-xl font-bold">{title}</h2><p className="mt-3 text-sm leading-6 text-muted-foreground">{text}</p></article>)}
      </section>

      <section aria-labelledby="analyst-heading" className="mt-16 sm:mt-24"><h2 id="analyst-heading" className="text-center font-display text-3xl font-bold sm:text-4xl">Your analyst does the reading</h2><div className="mx-auto mt-8 grid max-w-[980px] items-center gap-8 md:grid-cols-[minmax(0,360px)_1fr] lg:gap-12">
        <ProductWindow image="decision" caption="Stock research · Should I own AAPL?" alt="AAPL decision panel with five evidence-based answers, editable investment limits, rules and Buy, Watch or Pass choices" className="mx-auto w-full max-w-[360px]" />
        <div className="space-y-8">{[
          ["Five questions, one clear decision", "Strong business? Fair price? Growing? Can you handle the swings? Does it fit your portfolio? Each answer comes with the evidence."],
          ["Sized to you", "Set how much you'd invest and the biggest drop you could live with. Every answer is checked against your limits."],
          ["Your call, with the math shown", "Buy, watch or pass. We show the evidence and your rules; you make the decision."],
        ].map(([title, text], index) => <div key={title} className="border-l-2 border-primary/40 pl-5"><span aria-hidden="true" className="text-xs font-semibold text-primary">0{index + 1}</span><h3 className="mt-2 font-display text-xl font-bold">{title}</h3><p className="mt-3 text-base leading-7 text-muted-foreground">{text}</p></div>)}</div>
      </div></section>

      <section aria-labelledby="closing-heading" className="mt-16 rounded-2xl border border-primary/30 bg-primary/5 p-6 text-center sm:mt-24 sm:p-8"><h2 id="closing-heading" className="font-display text-3xl font-bold sm:text-4xl">Invest without the guesswork.</h2><p className="mx-auto mt-4 max-w-2xl text-base leading-7 text-muted-foreground">Pick any stock and ask. Your first answer takes about a minute, and no account is needed to try.</p><div className="mx-auto mt-6 max-w-[520px]"><ResearchActions /></div></section>
    </div>
  </div>;
}
