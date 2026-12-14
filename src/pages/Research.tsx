import { useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowRight, BookOpen, ChartCandlestick, PieChart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const SUBLINE = "Your own AI analyst, plus ideas and video lessons from hedge fund investors, so you can protect your portfolio with facts. Clear answers shouldn't cost a fortune.";
const CONTAINER = "mx-auto w-full max-w-[1200px] px-6";
const HEADING = "font-display text-3xl font-bold leading-tight sm:text-4xl";
const BLUE = "#60A5FA";
const SCREENS = [
  { id: "research", title: "Research", subtitle: "Guided answers on any stock", image: "stock-business", caption: "Stock research · Business answers and your decision", alt: "AAPL Business side panel showing the strong-business answer, SEC annual-report source, Check the math and Buy, Watch or Pass", icon: ChartCandlestick, dots: [[5, 5.8], [5, 25], [5, 93]], points: [
    ["A straight answer to one question", "Each tab answers one question, like “Is it a strong business?”, in a sentence anyone can follow."],
    ["Proof you can check", "Every answer names its source, like the company's annual report, and shows the math behind it."],
    ["Your call, your rules", "Buy, watch or pass. Your own limits are checked before you decide."],
  ] },
  { id: "portfolio", title: "Build a portfolio", subtitle: "Templates, sliders, instant estimate", image: "portfolio", caption: "Investments Builder · Past performance", alt: "Classic 60/40 past-performance close-up with the actual dollar result, chart versus cash and three historical metrics", icon: PieChart, dots: [[93, 8], [93, 43], [96, 75]], points: [
    ["See what your mix would have done", "Pick a template or your own stocks and see the result in dollars."],
    ["Compared with doing nothing", "The chart shows your mix against simply holding cash, so you see what investing actually added."],
    ["The three numbers that matter", "Typical yearly growth, how bad a rough stretch got, and the gain versus cash, each explained in a sentence."],
  ] },
  { id: "learn", title: "Learn", subtitle: "92 lessons from fund managers", image: "academy", caption: "Academy · Investment Masterclass", alt: "Investment Masterclass header with its title, four modules, 92 lessons and Chris Stanford, Hedge Fund Manager", icon: BookOpen, dots: [[5, 20], [5, 66.82], [5, 82.66]], points: [
    ["A full course, not scattered tips", "The Investment Masterclass walks you through how professionals research and build portfolios."],
    ["92 lessons in 4 modules", "Short video lessons with quizzes and study materials, so you can check what you learned."],
    ["Taught by a hedge fund manager", "Learn the process straight from the person who built Asset Labs."],
  ] },
] as const;
const IMAGE_SIZE: Record<string, [number, number]> = { "stock-chart": [1168, 1033], "stock-business": [932, 1298], decision: [932, 1298], portfolio: [1800, 1308], academy: [1456, 668] };

function ProductWindow({ image, caption, alt, eager = false, className = "", dots = [] }: { image: string; caption: string; alt: string; eager?: boolean; className?: string; dots?: readonly (readonly number[])[] }) {
  const [width, height] = IMAGE_SIZE[image];
  return <figure className={`min-w-0 overflow-hidden rounded-2xl border border-border bg-card shadow-xl shadow-black/10 ${className}`}>
    <figcaption className="flex min-h-11 items-center gap-3 border-b border-border px-4 py-3">
      <span className="flex shrink-0 gap-1.5" aria-hidden="true">{[0, 1, 2].map(dot => <span key={dot} className="h-2 w-2 rounded-full bg-muted-foreground/50" />)}</span>
      <span className="min-w-0 text-xs font-medium leading-5 text-muted-foreground">{caption}</span>
    </figcaption>
    <div className="relative">
      <img src={`/screenshots/${image}.webp`} alt={alt} loading={eager ? "eager" : "lazy"} fetchPriority={eager ? "high" : "auto"} decoding="async" width={width} height={height} className="block h-auto w-full" />
      {dots.map(([x, y], index) => <span key={index} aria-hidden="true" style={{ left: `${x}%`, top: `${y}%` }} className="absolute -translate-x-1/2 -translate-y-1/2 flex h-6 w-6 items-center justify-center rounded-full bg-cta text-xs font-bold text-white ring-2 ring-white/80 sm:h-7 sm:w-7">{index + 1}</span>)}
    </div>
  </figure>;
}

function ResearchActions({ portfolio = false }: { portfolio?: boolean }) {
  return <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
    <Button size="lg" onClick={() => window.dispatchEvent(new Event("assetlabs:open-search"))} className="h-auto min-h-12 whitespace-normal bg-cta px-5 py-3 text-sm font-semibold text-white hover:bg-cta/90">Research a stock free <ArrowRight className="ml-2 h-4 w-4 shrink-0" aria-hidden="true" /></Button>
    {portfolio && <Link to="/portfolio-visualizer" className="rounded text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cta">or build a portfolio →</Link>}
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
    description?.setAttribute("content", SUBLINE);
    return () => { document.title = previousTitle; if (previousDescription != null) description?.setAttribute("content", previousDescription); };
  }, []);

  return <div data-testid="research-page" className="min-w-0 bg-background text-foreground [overflow-wrap:normal] [word-break:normal]">
    <div className={`${CONTAINER} pb-[72px] pt-6 sm:pt-10 lg:pt-12`}>
      <section aria-labelledby="research-headline" className="grid items-center gap-8 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-6">
          <h1 id="research-headline" className="font-display text-[40px] font-bold leading-[1.05] tracking-tight sm:text-5xl xl:text-[64px]">A <span style={{ color: BLUE }}>smarter way</span> to research stocks.</h1>
          <p className="mt-6 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-[19px]">{SUBLINE}</p>
          <div className="mt-6 max-w-xl"><ResearchActions portfolio /></div>
          <p className="mt-4 text-xs leading-5 text-muted-foreground">Free plan · No credit card · Educational, not investment advice</p>
        </div>
        <ProductWindow image="stock-chart" caption="Asset Labs AI · Stock research · AAPL" alt="Real AAPL stock research screen with a candlestick chart and the current evidence-based decision panel" eager className="lg:col-span-6" />
      </section>
    </div>

    <section aria-labelledby="action-heading" className="bg-card/60 py-[72px]">
      <div className={CONTAINER}><div className="mx-auto max-w-[1100px]">
        <header className="mb-6 text-center"><h2 id="action-heading" className={HEADING}>See it in action</h2><p className="mt-3 text-base text-muted-foreground">Everything you need to go from an idea to an investment.</p></header>
        <Tabs value={selected} onValueChange={value => setParams(previous => { const next = new URLSearchParams(previous); next.set("showcase", value); return next; }, { replace: true, preventScrollReset: true })}>
          <TabsList aria-label="See it in action" style={{ background: "transparent", border: 0, borderRadius: 0, padding: 0, overflow: "visible" }} className="grid h-auto w-full grid-cols-3 gap-2">
            {SCREENS.map(screen => <TabsTrigger key={screen.id} value={screen.id} style={{ borderRadius: 12, background: selected === screen.id ? "hsl(var(--cta) / 0.1)" : "hsl(var(--card))", borderColor: selected === screen.id ? "hsl(var(--cta))" : "hsl(var(--border))", color: "hsl(var(--foreground))" }} className="h-full min-h-[100px] min-w-0 flex-col items-start justify-start gap-2 whitespace-normal break-normal border p-2 text-left focus-visible:ring-2 focus-visible:ring-cta sm:p-4">
              <span className="flex min-w-0 flex-col items-start gap-1.5 text-xs font-semibold leading-4 sm:flex-row sm:items-center sm:gap-2 sm:text-sm"><screen.icon className="h-4 w-4 shrink-0" style={{ color: BLUE }} aria-hidden="true" /><span>{screen.title}</span></span><span className="text-xs font-normal leading-5 text-muted-foreground">{screen.subtitle}</span>
            </TabsTrigger>)}
          </TabsList>
          {SCREENS.map(screen => <TabsContent key={screen.id} value={screen.id} className="mt-8 w-full focus-visible:ring-2 focus-visible:ring-cta">
            <div className="grid items-center gap-8 lg:grid-cols-12">
              <ol className="min-w-0 space-y-8 lg:col-span-5">{screen.points.map(([title, text], index) => <li key={title} className="flex items-start gap-4"><span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-cta text-sm font-bold text-white">{index + 1}</span><div className="min-w-0"><h3 className="text-[18px] font-semibold leading-6">{title}</h3><p className="mt-2 text-[15px] leading-6 text-muted-foreground">{text}</p></div></li>)}</ol>
              <ProductWindow {...screen} className={`w-full lg:col-span-7 ${screen.id === "research" ? "max-w-[430px] justify-self-center" : ""}`} />
            </div>
          </TabsContent>)}
        </Tabs>
      </div></div>
    </section>

    <section aria-labelledby="people-heading" className="py-[72px]"><div className={CONTAINER}>
      <header className="mx-auto max-w-3xl text-center"><p className="text-xs font-semibold tracking-[0.16em]" style={{ color: BLUE }}>REAL INVESTORS, REAL IDEAS</p><h2 id="people-heading" className={`mt-3 ${HEADING}`}>AI does the reading. People bring the judgment.</h2><p className="mt-4 text-base leading-7 text-muted-foreground">Software is fast, but the best ideas still come from people who've put real money to work. Asset Labs brings both together.</p></header>
      <div className="mt-8 grid items-stretch gap-4 md:grid-cols-3">{[
        ["Ideas from members", "Members share what they're buying and why, using time-tested approaches like value, dividend and growth investing. Vote, comment and ask questions."],
        ["A live trade-idea chat room", "Talk through ideas in real time with other investors, then check any stock that comes up with your AI analyst in one click."],
        ["Lessons from fund managers", "92 lessons on the strategies professionals have used for decades, from reading a balance sheet to building a portfolio from the top down."],
      ].map(([title, text], index) => <article key={title} className="min-w-0 rounded-2xl border border-border bg-card p-6"><h3 className="text-xl font-semibold">{title}</h3><p className="mt-3 text-[15px] leading-6 text-muted-foreground">{text}</p>{index === 0 && <p className="mt-4 text-xs leading-5" style={{ color: BLUE }}>Value · Dividends · Growth · Big-picture economy</p>}</article>)}</div>
    </div></section>

    <section aria-labelledby="learn-heading" style={{ backgroundColor: "hsl(221 48% 13%)" }} className="py-[72px]"><div className={`${CONTAINER} grid items-center gap-8 lg:grid-cols-2`}>
      <div className="min-w-0"><p className="text-xs font-semibold tracking-[0.16em]" style={{ color: BLUE }}>LEARN AS YOU INVEST</p><h2 id="learn-heading" className={`mt-3 ${HEADING}`}>Learn investing from people who've done it.</h2><p className="mt-4 text-base leading-7 text-muted-foreground">92 video lessons from fund managers across portfolio management, equity research, options and financial accounting. The same process professionals use, taught in plain English.</p>
        <p className="mt-6 text-sm font-semibold">A few of the lessons</p><ul className="mt-3 grid list-disc grid-cols-2 gap-x-6 gap-y-3 pl-5 text-sm leading-6 text-muted-foreground">{["Building a Top-Down Portfolio", "Analyzing a Balance Sheet", "Look for a Moat", "Earnings Analysis", "When to Buy the Dip", "Covered Calls Strategy"].map(lesson => <li key={lesson} className="min-w-0 pl-1">{lesson}</li>)}</ul>
        <div className="mt-6 grid items-stretch gap-4 sm:grid-cols-2">{[["Start free", "Watch a preview lesson before you sign up."], ["Check what you learned", "Quizzes and study materials for each module."]].map(([title, text]) => <div key={title} className="min-w-0 rounded-xl border border-white/15 bg-white/5 p-4"><h3 className="text-sm font-semibold">{title}</h3><p className="mt-2 text-sm leading-6 text-muted-foreground">{text}</p></div>)}</div>
      </div>
      <ProductWindow image="academy" caption="Academy · Investment Masterclass" alt={SCREENS[2].alt} />
    </div></section>

    <div className={`${CONTAINER} py-[72px]`}><section aria-labelledby="founder-heading" className="grid gap-6 rounded-2xl border border-border bg-card p-6 lg:grid-cols-[200px_1fr] lg:gap-8">
        <div role="img" aria-label="Founder photo placeholder" className="flex h-[200px] w-[200px] max-w-full items-center justify-center rounded-2xl border border-dashed border-border bg-secondary/40 text-sm text-muted-foreground">Founder photo</div>
        <div><p className="text-xs font-semibold tracking-[0.16em] text-primary">WHY I BUILT ASSET LABS</p><h2 id="founder-heading" className="mt-3 max-w-3xl font-display text-2xl font-bold leading-tight sm:text-3xl">The best investors I worked with never guessed. They did their homework.</h2><p className="mt-4 text-base leading-7 text-muted-foreground">I spent a decade running a successful family office and investing across strategies, time frames and asset classes. The best investments come from deep research to uncover hidden value where others are unable to, and properly managing the risk of how much money to throw into any one idea. Asset Labs is the analyst I'd want next to me, built for individual investors.</p><p className="mt-5 text-sm font-semibold">Chris Stanford · Founder</p></div>
      </section></div>

    <section aria-label="Depth, people, clarity and automation" className="bg-card/60 py-[72px]"><div className={`${CONTAINER} grid items-stretch gap-4 md:grid-cols-2 xl:grid-cols-4`}>
      {[
        ["01 · DEPTH", "Do the homework in minutes", "We read company reports, financials and news on every stock, and pull out what matters."],
        ["02 · PEOPLE", "Ideas from real investors", "Learn from fund managers and members who share what they own and why."],
        ["03 · CLARITY", "Answers, not data dumps", "Every number comes with what it means for you, based on how much risk you're comfortable with."],
        ["04 · AUTOMATION · COMING", "Put your plan on autopilot", "Test an idea on past prices today. Soon, let it run automatically within limits you set."],
      ].map(([eyebrow, title, text], index) => <article key={title} className="min-w-0 rounded-2xl border border-border bg-card p-6"><p className="text-xs font-semibold leading-5 tracking-wider" style={{ color: index === 3 ? "#C4B5FD" : BLUE }}>{eyebrow}</p><h2 className="mt-4 font-display text-xl font-bold">{title}</h2><p className="mt-3 text-sm leading-6 text-muted-foreground">{text}</p></article>)}
    </div></section>

    <section aria-labelledby="analyst-heading" className="py-[72px]"><div className={CONTAINER}><h2 id="analyst-heading" className={`text-center ${HEADING}`}>Your analyst does the reading</h2><div className="mx-auto mt-8 grid max-w-[980px] items-center gap-8 md:grid-cols-[minmax(0,360px)_1fr] lg:gap-12">
      <ProductWindow image="decision" caption="Stock research · Business answers and your decision" alt={SCREENS[0].alt} className="mx-auto w-full max-w-[360px]" />
      <div className="min-w-0 space-y-8">{[
        ["Five questions, one per tab", "Chart: can you handle the swings? Business: strong business at a fair price? Themes: is it growing? Portfolio impact: does it fit? Each answer comes with the evidence."],
        ["Sized to you", "Set how much you'd invest and the biggest drop you could live with. Every answer is checked against your limits."],
        ["Your call, with the math shown", "Buy, watch or pass. We show the evidence and your rules; you make the decision."],
      ].map(([title, text], index) => <div key={title} className="border-l-2 border-primary/40 pl-5"><span aria-hidden="true" className="text-xs font-semibold" style={{ color: BLUE }}>0{index + 1}</span><h3 className="mt-2 font-display text-xl font-bold">{title}</h3><p className="mt-3 text-base leading-7 text-muted-foreground">{text}</p></div>)}</div>
    </div></div></section>

    <div className={`${CONTAINER} pb-[72px]`}><section aria-labelledby="closing-heading" className="rounded-2xl border border-primary/30 bg-primary/5 p-6 text-center sm:p-8"><h2 id="closing-heading" className={HEADING}>Invest without the guesswork.</h2><p className="mx-auto mt-4 max-w-2xl text-base leading-7 text-muted-foreground">Pick any stock and ask. Your first answer takes about a minute, and no account is needed to try.</p><div className="mt-6 flex justify-center"><ResearchActions /></div></section></div>
  </div>;
}
