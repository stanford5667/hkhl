import { useEffect, useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Area, AreaChart, ResponsiveContainer } from "recharts";
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronRight,
  GraduationCap,
  PieChart,
  MessagesSquare,
  Play,
  Search,
  Sparkles,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { BacktestDemo } from "@/components/demos/BacktestDemo";
import { CoursePreviewPlayer } from "@/components/academy/CoursePreviewPlayer";
import { TestimonialsSection } from "@/components/academy/TestimonialsSection";
import { Button } from "@/components/ui/button";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { COMPARISON_FEATURES } from "@/config/pricing";
import Research from "./Research";

const SAMPLE_GROWTH = [
  { label: "Start", value: 100000 },
  { label: "Year 1", value: 108000 },
  { label: "Year 2", value: 116000 },
  { label: "Year 3", value: 127000 },
  { label: "Year 4", value: 143000 },
  { label: "Year 5", value: 164000 },
];

const SAMPLE_ALLOCATIONS = [
  { symbol: "VOO", label: "US stocks", weight: 60, bar: "bg-primary" },
  { symbol: "BND", label: "Bonds", weight: 30, bar: "bg-success" },
  { symbol: "GLD", label: "Gold", weight: 10, bar: "bg-warning" },
];

const FAQS = [
  {
    question: "Is it really free?",
    answer:
      "Yes. The free plan includes stock overviews and charts, trending tickers, and the earnings calendar. No credit card is required to start.",
  },
  {
    question: "Do I need investing experience?",
    answer:
      "No. Start with beginner lessons, then try a simulated portfolio or backtest. You can learn the basics before exploring more advanced tools.",
  },
  {
    question: "Is this real money?",
    answer:
      "No. Research, backtests, and sim trading are educational tools only. Asset Labs AI does not place real-money trades for you.",
  },
  {
    question: "Where does the data come from?",
    answer:
      "Market data comes from Polygon and company filings come from SEC EDGAR. Lessons and community content are provided by Asset Labs AI.",
  },
  {
    question: "Can I cancel Pro anytime?",
    answer:
      "Yes. You can manage or cancel your subscription through your account's billing portal. Access follows the billing terms shown at checkout.",
  },
];

function SectionIntro({
  eyebrow,
  title,
  id,
  children,
}: {
  eyebrow?: string;
  title: string;
  id?: string;
  children?: ReactNode;
}) {
  return (
    <div className="mb-6 max-w-2xl sm:mb-8">
      {eyebrow && (
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.16em] text-primary">
          {eyebrow}
        </p>
      )}
      <h2 id={id} className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
        {title}
      </h2>
      {children && <div className="mt-2 text-sm leading-relaxed text-muted-foreground sm:text-base">{children}</div>}
    </div>
  );
}

function PortfolioPreview() {
  return (
    <div className="rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5" aria-label="Simulated sample portfolio">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">A simple first mix</p>
          <h2 className="mt-1 text-lg font-semibold text-card-foreground">Your portfolio, at a glance</h2>
        </div>
        <span className="whitespace-nowrap rounded-full border border-border bg-secondary px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
          Simulated
        </span>
      </div>

      <div className="mt-5 space-y-3">
        {SAMPLE_ALLOCATIONS.map((asset) => (
          <div key={asset.symbol}>
            <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
              <span className="font-medium text-card-foreground">
                <span className="mr-2 font-mono text-xs text-primary">{asset.symbol}</span>
                {asset.label}
              </span>
              <span className="font-mono text-xs text-muted-foreground">{asset.weight}%</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-secondary">
              <div className={`h-full rounded-full ${asset.bar}`} style={{ width: `${asset.weight}%` }} />
            </div>
          </div>
        ))}
      </div>

      <div className="mt-5 rounded-xl border border-border/70 bg-background/50 p-3">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-xs text-muted-foreground">Illustrative growth</p>
            <p className="mt-1 font-mono text-lg font-semibold text-foreground">$100k → $164k</p>
          </div>
          <p className="text-right text-xs text-muted-foreground">over 5 yrs<br />(simulated)</p>
        </div>
        <div className="mt-2 h-24 w-full" role="img" aria-label="Simulated portfolio growth from $100,000 to $164,000 over five years">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={SAMPLE_GROWTH} margin={{ top: 8, right: 0, bottom: 0, left: 0 }}>
              <Area
                type="monotone"
                dataKey="value"
                stroke="hsl(var(--chart-1))"
                strokeWidth={2}
                fill="hsl(var(--chart-1))"
                fillOpacity={0.12}
                dot={false}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
        An example only, not a forecast or investment recommendation.
      </p>
    </div>
  );
}

function LessonPreviewDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const navigate = useNavigate();
  const { data: lesson, isLoading, isError } = useQuery({
    queryKey: ["home-lesson-preview"],
    enabled: open,
    staleTime: 10 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("course_lessons")
        .select("id, title, video_url, video_provider, video_duration")
        .eq("is_preview", true)
        .not("video_url", "is", null)
        .order("order_index", { ascending: true })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>Watch a free lesson</DialogTitle>
          <DialogDescription>Learn a practical investing idea from the Asset Labs AI Academy.</DialogDescription>
        </DialogHeader>
        {isLoading ? (
          <div className="flex min-h-48 items-center justify-center text-sm text-muted-foreground">Loading lesson preview…</div>
        ) : lesson?.video_url ? (
          <CoursePreviewPlayer
            lessonTitle={lesson.title}
            lessonNumberLabel="Free Academy preview"
            videoUrl={lesson.video_url}
            videoProvider={lesson.video_provider}
            videoDuration={lesson.video_duration}
            hasAccess={false}
            onOpenLesson={() => {
              onOpenChange(false);
              navigate(`/academy/lesson/${lesson.id}`);
            }}
            onUpgrade={() => {
              onOpenChange(false);
              navigate("/upgrade");
            }}
          />
        ) : (
          <div className="rounded-lg border border-border bg-card p-6 text-center">
            <p className="text-sm text-muted-foreground">
              {isError ? "The lesson preview is temporarily unavailable." : "No free lesson preview is available yet."}
            </p>
            <Button asChild variant="outline" className="mt-4">
              <Link to="/academy">Explore the Academy</Link>
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function HomePage() {
  const [lessonOpen, setLessonOpen] = useState(false);
  const { data: reviews } = useQuery({
    queryKey: ["home-course-reviews"],
    staleTime: 10 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("course_reviews")
        .select("id, rating, review, created_at")
        .order("created_at", { ascending: false })
        .limit(3);
      if (error) return [];
      return data ?? [];
    },
  });

  useEffect(() => {
    const previousTitle = document.title;
    const description = document.querySelector('meta[name="description"]');
    const previousDescription = description?.getAttribute("content") ?? null;
    document.title = "Asset Labs AI — Build a smarter portfolio";
    description?.setAttribute(
      "content",
      "Research stocks in plain English, learn from fund managers, and share trade ideas in a live community chat. Free to start with Asset Labs AI.",
    );
    return () => {
      document.title = previousTitle;
      if (description && previousDescription !== null) description.setAttribute("content", previousDescription);
    };
  }, []);

  const openSearch = () => window.dispatchEvent(new Event("assetlabs:open-search"));

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <section className="grid items-center gap-8 py-7 sm:py-12 lg:grid-cols-[1.05fr_0.95fr] lg:gap-14 lg:py-16" aria-labelledby="home-heading">
          <div>
            <p className="mb-3 text-xs font-semibold uppercase tracking-[0.16em] text-primary">Research · Learn · Share ideas</p>
            <h1 id="home-heading" className="max-w-xl text-3xl font-bold leading-[1.12] tracking-tight text-foreground sm:text-5xl lg:text-[3.35rem]">
              Research stocks, learn investing, and share ideas — in one place
            </h1>
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-lg">
              Plain-English research on 12,000+ tickers, lessons from fund managers, and a live chat room where members trade ideas. Free to start.
            </p>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Button asChild size="lg" className="w-full gap-2 sm:w-auto">
                <Link to="/research">
                  Start researching free
                  <ArrowRight aria-hidden="true" />
                </Link>
              </Button>
              <Button type="button" variant="outline" size="lg" className="w-full gap-2 sm:w-auto" onClick={() => setLessonOpen(true)}>
                <Play aria-hidden="true" />
                Watch a 2-min lesson
              </Button>
            </div>
            <p className="mt-3 text-xs text-muted-foreground">Free forever plan · No credit card</p>
            <ul className="mt-5 flex flex-wrap gap-2" aria-label="What's inside">
              {[
                { icon: Search, text: "Stock research" },
                { icon: GraduationCap, text: "92 lessons" },
                { icon: MessagesSquare, text: "Trade-idea chat" },
              ].map((p) => (
                <li key={p.text} className="flex items-center gap-1.5 rounded-full border border-border bg-card/60 px-3 py-1 text-xs text-muted-foreground">
                  <p.icon className="h-3.5 w-3.5 text-primary" aria-hidden="true" />{p.text}
                </li>
              ))}
            </ul>
          </div>
          <PortfolioPreview />
        </section>

        <section className="border-t border-border py-10 sm:py-14" aria-labelledby="start-heading">
          <SectionIntro id="start-heading" eyebrow="Choose your first step" title="Where do you want to start?">
            <p>Pick the path that sounds like you. You can explore the rest whenever you&apos;re ready.</p>
          </SectionIntro>
          <div className="grid gap-3 md:grid-cols-3">
            <Link to="/academy" className="group rounded-xl border border-border bg-card p-5 transition-colors hover:border-primary/50 hover:bg-card/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <div className="flex items-start justify-between gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary"><GraduationCap aria-hidden="true" /></span>
                <ChevronRight className="text-muted-foreground transition-transform group-hover:translate-x-1" aria-hidden="true" />
              </div>
              <h3 className="mt-5 text-lg font-semibold text-card-foreground">I&apos;m new to investing</h3>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">Start with the free beginner lessons</p>
            </Link>
            <Link to="/portfolio-visualizer" className="group rounded-xl border border-border bg-card p-5 transition-colors hover:border-primary/50 hover:bg-card/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <div className="flex items-start justify-between gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary"><PieChart aria-hidden="true" /></span>
                <ChevronRight className="text-muted-foreground transition-transform group-hover:translate-x-1" aria-hidden="true" />
              </div>
              <h3 className="mt-5 text-lg font-semibold text-card-foreground">I want to build a portfolio</h3>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">Pick assets, set weights, see how it would have done</p>
            </Link>
            <button type="button" onClick={openSearch} className="group rounded-xl border border-border bg-card p-5 text-left transition-colors hover:border-primary/50 hover:bg-card/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <div className="flex items-start justify-between gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary"><Search aria-hidden="true" /></span>
                <ChevronRight className="text-muted-foreground transition-transform group-hover:translate-x-1" aria-hidden="true" />
              </div>
              <h3 className="mt-5 text-lg font-semibold text-card-foreground">I have a stock in mind</h3>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">Research any of 12,000+ tickers</p>
            </button>
          </div>
        </section>

        <section className="border-t border-border py-10 sm:py-14" aria-labelledby="how-heading">
          <SectionIntro id="how-heading" eyebrow="Everything in one place" title="Three ways Asset Labs AI helps you invest">
            <p>Each part works on its own, and they work best together.</p>
          </SectionIntro>
          <div className="grid gap-4 md:grid-cols-3">
            {[
              { number: "1", icon: Search, title: "Research", to: "/research", link: "Explore research", text: "Charts, financials, news and filings for any stock, explained in plain English with every number traceable to its source." },
              { number: "2", icon: BookOpen, title: "Education", to: "/academy", link: "Browse lessons", text: "Short video lessons and quizzes from experienced fund managers, from first steps to advanced strategy." },
              { number: "3", icon: MessagesSquare, title: "Trade-idea chat room", to: "/community", link: "See the community", text: "Share ideas, post research and discuss setups with other members in live chat rooms." },
            ].map((step) => (
              <div key={step.number} className="flex flex-col rounded-xl border border-border bg-card/50 p-5">
                <div className="flex items-center gap-3">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 font-mono text-sm font-semibold text-primary">{step.number}</span>
                  <step.icon className="h-5 w-5 text-primary" aria-hidden="true" />
                  <h3 className="text-lg font-semibold text-foreground">{step.title}</h3>
                </div>
                <p className="mt-3 flex-1 text-sm leading-relaxed text-muted-foreground">{step.text}</p>
                <Link to={step.to} className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded">
                  {step.link}<ChevronRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="border-y border-border bg-card/30 py-10 sm:py-14" aria-labelledby="demo-heading">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <SectionIntro id="demo-heading" eyebrow="Try it yourself" title="See how an idea would have performed">
            <p>Switch between three simple examples. No account needed to explore the preview.</p>
          </SectionIntro>
          <BacktestDemo beginner />
          <div className="mt-5 flex justify-center">
            <Button asChild size="lg" className="w-full gap-2 sm:w-auto">
              <Link to="/backtester">
                Try it with your own idea
                <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <section className="border-b border-border py-10 sm:py-14" aria-label="Asset Labs AI at a glance">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {[
              { value: "92", label: "lessons" },
              { value: "12,000+", label: "tickers to research" },
              { value: "Decades", label: "of historical data" },
            ].map((stat) => (
              <div key={stat.label} className="rounded-xl border border-border bg-card/50 p-5 text-center">
                <p className="font-mono text-2xl font-semibold text-primary sm:text-3xl">{stat.value}</p>
                <p className="mt-1 text-sm text-muted-foreground">{stat.label}</p>
              </div>
            ))}
          </div>
          {reviews && reviews.length > 0 && (
            <div className="mx-auto mt-8 max-w-3xl">
              <TestimonialsSection reviews={reviews} />
            </div>
          )}
        </section>

        <section className="border-b border-border py-10 sm:py-14" aria-labelledby="plans-heading">
          <SectionIntro id="plans-heading" eyebrow="Start at your own pace" title="Free to start. More when you want it.">
            <p>Use the essentials for free, then unlock the full learning and research toolkit with Pro.</p>
          </SectionIntro>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="flex flex-col rounded-xl border border-border bg-card p-5 sm:p-6">
              <div>
                <h3 className="text-xl font-semibold text-card-foreground">Free</h3>
                <p className="mt-1 text-sm text-muted-foreground">A practical place to begin.</p>
              </div>
              <ul className="mt-5 flex-1 space-y-3">
                {COMPARISON_FEATURES.filter((feature) => feature.free).map((feature) => (
                  <li key={feature.name} className="flex items-start gap-2 text-sm text-card-foreground">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" />
                    {feature.name}
                  </li>
                ))}
              </ul>
              <Button asChild className="mt-6 w-full">
                <Link to="/auth" state={{ mode: "signup", from: "/" }}>Start free</Link>
              </Button>
            </div>
            <div className="flex flex-col rounded-xl border border-primary/30 bg-primary/5 p-5 sm:p-6">
              <div>
                <h3 className="text-xl font-semibold text-foreground">Pro</h3>
                <p className="mt-1 text-sm text-muted-foreground">Everything in Free, plus:</p>
              </div>
              <ul className="mt-5 flex-1 space-y-3">
                {COMPARISON_FEATURES.filter((feature) => feature.pro && !feature.free).map((feature) => (
                  <li key={feature.name} className="flex items-start gap-2 text-sm text-foreground">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                    {feature.name}
                  </li>
                ))}
              </ul>
              <Button asChild variant="outline" className="mt-6 w-full">
                <Link to="/upgrade">See all plans</Link>
              </Button>
            </div>
          </div>
        </section>

        <section className="border-b border-border py-10 sm:py-14" aria-labelledby="faq-heading">
          <SectionIntro id="faq-heading" eyebrow="Questions, answered" title="New here? Start with these." />
          <Accordion type="single" collapsible className="w-full">
            {FAQS.map((faq, index) => (
              <AccordionItem key={faq.question} value={`faq-${index}`} className="border-border">
                <AccordionTrigger className="text-left text-sm font-semibold text-foreground sm:text-base">{faq.question}</AccordionTrigger>
                <AccordionContent className="max-w-3xl text-sm leading-relaxed text-muted-foreground">{faq.answer}</AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </section>

        <section className="py-10 sm:py-14" aria-labelledby="final-cta-heading">
          <div className="rounded-2xl border border-primary/30 bg-primary/10 px-5 py-8 text-center sm:px-10 sm:py-10">
            <Sparkles className="mx-auto h-6 w-6 text-primary" aria-hidden="true" />
            <h2 id="final-cta-heading" className="mt-3 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">Your first portfolio takes about 2 minutes</h2>
            <p className="mx-auto mt-2 max-w-xl text-sm text-muted-foreground">Choose a few assets, set your weights, and see what you can learn.</p>
            <Button asChild size="lg" className="mt-6 w-full gap-2 sm:w-auto">
              <Link to="/portfolio-visualizer">
                Build my first portfolio
                <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </section>
      </div>

      <footer className="border-t border-border py-6">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <p>Asset Labs AI · Research and education, not investment advice.</p>
          <nav className="flex flex-wrap gap-x-4 gap-y-2" aria-label="Legal">
            <Link className="transition-colors hover:text-foreground" to="/terms">Terms</Link>
            <Link className="transition-colors hover:text-foreground" to="/disclosures">Disclosures</Link>
            <Link className="transition-colors hover:text-foreground" to="/privacy">Privacy</Link>
          </nav>
        </div>
      </footer>

      <LessonPreviewDialog open={lessonOpen} onOpenChange={setLessonOpen} />
    </div>
  );
}

export default function Home() {
  const { user } = useAuth();
  return user ? <Research /> : <HomePage />;
}
