import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { createChart, CrosshairMode, LineStyle, PriceScaleMode, type IChartApi, type ISeriesApi, type SeriesType, type SeriesMarker, type Time, type UTCTimestamp } from 'lightweight-charts';
import { Bell, Camera, ChevronDown, Expand, Maximize2, Minimize2, MoreHorizontal, Ruler, Search, X } from 'lucide-react';
import { toast } from 'sonner';
import { L } from '@/lib/decision/questionSets';
import type { ExperienceLevel } from '@/hooks/useExperienceLevel';
import { snapPrice, validPrices, type TradePrices } from '@/lib/decision/tradePlan';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import type { Goal } from '@/lib/decision/goals';
import { filterBadBars, type PriceBar } from '@/lib/decision/priceStats';
import type { ResolvedMetrics } from '@/lib/metrics/resolveMetrics';
import { closeDay, priceSummary } from '@/lib/decision/format';
import { Skeleton } from '@/components/ui/skeleton';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger, DropdownMenuCheckboxItem } from '@/components/ui/dropdown-menu';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { AuthGateDialog } from '@/components/auth/AuthGateDialog';
import { MathDialog } from './MathDialog';
import { FOCUS, SELECTED, UNSELECTED, radioKeys, rove } from './ui';
import { computeIndicator, heikinAshi, indicatorAudit, indicatorName, INDICATORS, MAX_INDICATORS, measure, type ChartBar, type IndicatorKind, type IndicatorOutput, type IndicatorSpec } from '@/lib/chart/indicators';
import { barTimeFor, dailyBars, groupDaily, intradayBars, INTRADAY_SIZES, isIntraday, nyParts, rangeStart, type CandleSize, type ChartRange } from '@/lib/chart/bars';
import type { ChartSettings, ChartType, ScaleMode } from '@/lib/chart/settings';
import { useChartSettings } from '@/hooks/useChartSettings';
import { useChartEvents, useClosestPeer, useCompareBars, useCreatePriceAlert, useIntradayBars, type ChartEvent } from '@/hooks/useStockChartData';
import { sectorEtf } from '@/lib/decision/tradeRecord';
import { barAudit, comparisonAudit } from '@/lib/chart/audits';
import type { Audit } from '@/lib/decision/provenance';

/** Resolves a theme token to rgba(), which the chart library can parse (it rejects space-separated hsl). */
function css(v: string, alpha?: number) {
  const el = document.createElement('span'); el.style.color = `hsl(${getComputedStyle(document.documentElement).getPropertyValue(v).trim()})`;
  document.body.appendChild(el); const c = getComputedStyle(el).color; el.remove();
  const m = c.match(/[\d.]+/g); return m && m.length >= 3 ? `rgba(${m[0]},${m[1]},${m[2]},${alpha ?? m[3] ?? 1})` : '#888888';
}
const t = (s: number) => s as UTCTimestamp;
const RANGES: ChartRange[] = ['1D', '5D', '1M', '3M', '6M', 'YTD', '1Y', '5Y', 'MAX'];
const SIZES: CandleSize[] = ['5m', '15m', '1h', 'D', 'W', 'M'];
const SIZE_LABEL: Record<CandleSize, string> = { '5m': '5 min', '15m': '15 min', '1h': '1 hour', D: 'Daily', W: 'Weekly', M: 'Monthly' };
const TYPES: ChartType[] = ['candles', 'line', 'area', 'bars', 'heikin'];
const INTRADAY_NA = "Intraday prices aren't available yet";
const LINE_COLORS = ['--warning', '--cta', '--accent', '--primary', '--success', '--destructive'];
const COMPARE_TOKENS = ['--chart-compare-1', '--chart-compare-2', '--chart-compare-3'];
const typeLabel = (k: ChartType, pro: boolean) => ({ candles: 'Candles', line: 'Line', area: 'Area', bars: pro ? 'OHLC bars' : 'Bars', heikin: pro ? 'Heikin-Ashi' : 'Smoothed candles' })[k];
const scaleLabel = (s: ScaleMode) => ({ linear: 'Linear', log: 'Log', pct: '%' })[s];
const num = (x: number | null | undefined, d = 2) => (x == null || !Number.isFinite(x) ? '—' : x.toFixed(d));
const vol = (x: number | null | undefined) => (x == null ? '—' : x >= 1e9 ? `${(x / 1e9).toFixed(2)}B` : x >= 1e6 ? `${(x / 1e6).toFixed(2)}M` : x >= 1e3 ? `${(x / 1e3).toFixed(1)}K` : String(Math.round(x)));
const pctTxt = (x: number | null | undefined) => (x == null || !Number.isFinite(x) ? '—' : `${x >= 0 ? '+' : '−'}${Math.abs(x * 100).toFixed(2)}%`);

type Props = {
  bars: PriceBar[]; goal: Goal; since: string | null; metrics: ResolvedMetrics; dayLow?: number | null; dayHigh?: number | null;
  price?: number | null; loading?: boolean; error?: boolean; compactLayout?: boolean; bare?: boolean; ticker?: string; sector?: string | null;
  simple?: boolean; healthText?: string; tradePrices?: TradePrices | null; floor?: number | null; level?: ExperienceLevel; onPlanChange?: (p: TradePrices) => void;
};

/** Stock chart with TradingView-style tools, sharing verified bars with the decision evidence. */
export function PriceStrip(props: Props) {
  const box = props.bare ? 'p-1' : 'rounded-2xl border border-border bg-card p-4 md:p-6';
  if (props.loading) return <section aria-label="Stock price chart" aria-busy="true" className={box}><Skeleton className="h-5 w-2/3" /><Skeleton className="mt-4 h-[280px]" /></section>;
  if (props.error || !props.bars.length) {
    return <section aria-label="Stock price chart" className={box}><p className="text-sm text-muted-foreground">{props.error ? 'The price chart couldn\'t load. Reload the page to try again.' : '— · Not available yet'}</p></section>;
  }
  return <Chart {...props} />;
}

type Pt = { x: number; y: number; price: number; index: number; time?: number };
type Menu = { x: number; y: number; price: number } | null;

function Chart({ bars: rawBars, goal, since, metrics, price, tradePrices, floor, level = 'intermediate', onPlanChange, bare, ticker = '', sector, simple = false, healthText = 'Peer comparison unavailable' }: Props) {
  const pro = level === 'pro';
  const { bars: verified, ignored } = useMemo(() => filterBadBars(rawBars), [rawBars]);
  const { settings: savedSettings, save } = useChartSettings();
  const [advanced, setAdvanced] = useState(false);
  const clean = simple && !advanced;
  const settings = useMemo(() => clean ? { ...savedSettings, type: 'area' as const, scale: 'linear' as const, indicators: [], compare: [], events: false } : savedSettings, [savedSettings, clean]);
  const set = useCallback((patch: Partial<ChartSettings>) => save({ ...savedSettings, ...patch }), [savedSettings, save]);
  const [range, setRangeState] = useState<ChartRange>(goal === 'trade' ? '3M' : goal === 'hold' && since ? 'SINCE' : '1Y');
  const [size, setSizeState] = useState<CandleSize>(simple || goal === 'trade' ? 'D' : 'W');
  const [expanded, setExpanded] = useState(false);
  const [measuring, setMeasuring] = useState(false);
  const [ruler, setRuler] = useState<{ a: Pt; b: Pt } | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [audit, setAudit] = useState<{ title: string; audit: Audit } | null>(null);
  const [menu, setMenu] = useState<Menu>(null);
  const [card, setCard] = useState<{ x: number; y: number; ev: ChartEvent; move: string | null } | null>(null);
  const [indOpen, setIndOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [width, setWidth] = useState(800);
  const [mainVer, setMainVer] = useState(0);
  const [eventsOpen, setEventsOpen] = useState(false);
  const [visibleFrom, setVisibleFrom] = useState<number | null>(null);
  const [compareOpen, setCompareOpen] = useState(false);
  useEffect(() => { if (clean) { setSizeState('D'); setRangeState(r => ['1M', '3M', '1Y', '5Y'].includes(r) ? r : '1Y'); setRuler(null); setMenu(null); setMeasuring(false); } }, [clean]);
  const intraday = !clean && isIntraday(range);
  const intradayQ = useIntradayBars(ticker, intraday && !!ticker);
  const intradayNA = intradayQ.isError || (intradayQ.isSuccess && !intradayQ.data.length);
  const peer = useClosestPeer(ticker);
  const events = useChartEvents(ticker, settings.events && !!ticker);
  const createAlert = useCreatePriceAlert();
  const sectorFund = sectorEtf(sector)?.ticker;

  const setRange = (r: ChartRange) => {
    if (isIntraday(r) && intradayNA) return;
    setRangeState(r);
    if (isIntraday(r) && !INTRADAY_SIZES.includes(size)) setSizeState(r === '1D' ? '5m' : '15m');
    if (!isIntraday(r) && INTRADAY_SIZES.includes(size)) setSizeState(['5Y', 'MAX'].includes(r) ? 'W' : 'D');
  };
  const setSize = (s: CandleSize) => {
    if (INTRADAY_SIZES.includes(s) && intradayNA) return;
    setSizeState(s);
    if (INTRADAY_SIZES.includes(s) && !intraday) setRangeState('5D');
    if (!INTRADAY_SIZES.includes(s) && intraday) setRangeState('1M');
  };
  useEffect(() => { if (intraday && intradayNA) { toast(INTRADAY_NA); setRangeState('3M'); setSizeState('D'); } }, [intraday, intradayNA]);

  const daily = useMemo(() => dailyBars(verified), [verified]);
  const base: ChartBar[] = useMemo(() => {
    if (intraday) return intradayQ.data ? intradayBars(intradayQ.data, (INTRADAY_SIZES.includes(size) ? size : '5m') as '5m') : [];
    return groupDaily(daily, (INTRADAY_SIZES.includes(size) ? 'D' : size) as 'D');
  }, [intraday, intradayQ.data, daily, size]);
  const shown = useMemo(() => (settings.type === 'heikin' ? heikinAshi(base) : base), [base, settings.type]);
  const timeIndex = useMemo(() => new Map(base.map((b, i) => [b.time, i])), [base]);
  const outputs = useMemo(() => settings.indicators.map(s => {
    const inputBars = !intraday && (s.kind === 'sma' || s.kind === 'ema') ? daily : base;
    const computed = s.kind === 'vwap' && !intraday ? null : computeIndicator(s, inputBars);
    const indexes = base.map((b,i) => inputBars === base ? i : (i + 1 < base.length ? inputBars.findIndex(d => d.time >= base[i+1].time) - 1 : inputBars.length-1));
    const out = computed && inputBars !== base ? { lines: Object.fromEntries(Object.entries(computed.lines).map(([k,a]) => [k,indexes.map(i => a[i] ?? null)])) } : computed;
    return {spec:s,out,computed,inputBars,indexes};
  }), [settings.indicators, base, daily, intraday]);

  const compareSyms = settings.compare;
  const compareQ = useCompareBars(compareSyms, intraday ? base[0]?.session : base[0]?.label?.slice(0, 10), intraday ? new Date().toISOString().slice(0, 10) : base[base.length - 1]?.label?.slice(0, 10), intraday);
  const compareBars = useMemo(() => {
    const out: Record<string, ChartBar[] | null> = {};
    for (const s of compareSyms) {
      const rows = compareQ.data?.[s];
      if (!rows) { out[s] = rows === null ? null : []; continue; }
      out[s] = intraday ? intradayBars(rows, (INTRADAY_SIZES.includes(size) ? size : '5m') as '5m')
        : groupDaily(dailyBars(rows.map(r => ({ date: nyParts(r.t).date, open: r.o, high: r.h, low: r.l, close: r.c, volume: r.v }))), (INTRADAY_SIZES.includes(size) ? 'D' : size) as 'D');
    }
    return out;
  }, [compareQ.data, compareSyms, intraday, size]);

  const sectionRef = useRef<HTMLElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const mainRef = useRef<ISeriesApi<SeriesType> | null>(null);
  const extraRef = useRef<ISeriesApi<SeriesType>[]>([]);
  const compareRef = useRef<ISeriesApi<'Line'>[]>([]);
  const planLive = useRef({ prices: tradePrices, onChange: onPlanChange });
  planLive.current = { prices: clean ? null : tradePrices, onChange: clean ? undefined : onPlanChange };
  const measureLive = useRef(measuring); measureLive.current = measuring;
  const eventMap = useRef(new Map<string, ChartEvent>());

  // Chart instance (created once; survives expand/close so zoom, range and tools are kept).
  useEffect(() => {
    if (!boxRef.current) return;
    const muted = css('--muted-foreground'), border = css('--border');
    const chart = createChart(boxRef.current, {
      autoSize: true,
      layout: { background: { color: 'transparent' }, textColor: muted, fontSize: 12, attributionLogo: false } as never,
      grid: { vertLines: { visible: false }, horzLines: { color: border } },
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: { borderColor: border },
      timeScale: { borderColor: border, rightOffset: 4, lockVisibleTimeRangeOnResize: true, timeVisible: true, secondsVisible: false },
      handleScale: { mouseWheel: true, pinch: true, axisPressedMouseMove: true },
      handleScroll: { mouseWheel: false, pressedMouseMove: true, horzTouchDrag: true },
      kineticScroll: { touch: false, mouse: false },
    });
    chartRef.current = chart;
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    if (sectionRef.current) ro.observe(sectionRef.current);
    return () => { ro.disconnect(); chart.remove(); chartRef.current = null; mainRef.current = null; };
  }, []);

  // Main price series for the chosen chart type.
  useEffect(() => {
    const chart = chartRef.current; if (!chart) return;
    const up = css('--success'), down = css('--destructive'), line = css('--cta');
    const s = settings.type === 'line' ? chart.addLineSeries({ color: line, lineWidth: 2 })
      : settings.type === 'area' ? chart.addAreaSeries({ lineColor: line, topColor: css('--cta', 0.35), bottomColor: css('--cta', 0.02), lineWidth: 2 })
      : settings.type === 'bars' ? chart.addBarSeries({ upColor: up, downColor: down, thinBars: false })
      : chart.addCandlestickSeries({ upColor: up, downColor: down, borderVisible: false, wickUpColor: up, wickDownColor: down });
    s.priceScale().applyOptions({ autoScale: true });
    mainRef.current = s; setMainVer(v => v + 1);
    return () => { if (chartRef.current) chart.removeSeries(s); if (mainRef.current === s) mainRef.current = null; };
  }, [settings.type]);

  useEffect(() => {
    const s = mainRef.current; if (!s) return;
    const ohlc = settings.type !== 'line' && settings.type !== 'area';
    s.setData(shown.map(b => ohlc ? { time: t(b.time), open: b.open, high: b.high, low: b.low, close: b.close } : { time: t(b.time), value: b.close }) as never);
  }, [shown, mainVer, settings.type]);

  // Panes below price (volume, RSI, MACD) share the time axis on their own scales, stacked from the bottom.
  const below = settings.indicators.filter(s => INDICATORS[s.kind].pane === 'below');
  useEffect(() => {
    const chart = chartRef.current; if (!chart || !mainRef.current) return;
    for (const s of extraRef.current) chart.removeSeries(s);
    extraRef.current = [];
    const paneH = below.length ? Math.min(0.2, 0.5 / below.length) : 0;
    mainRef.current.priceScale().applyOptions({ scaleMargins: { top: 0.1, bottom: below.length ? paneH * below.length + 0.04 : 0.06 } });
    const data = (arr: (number | null)[]) => base.flatMap((b, i) => arr[i] == null ? [] : [{ time: t(b.time), value: arr[i] as number }]);
    let colour = 0;
    outputs.forEach(({ spec, out }) => {
      if (!out) return;
      const pane = below.indexOf(spec);
      const scaleId = pane < 0 ? 'right' : `pane-${spec.id}`;
      const opts = { priceScaleId: scaleId, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false } as const;
      const add = (s: ISeriesApi<SeriesType>) => { extraRef.current.push(s); return s; };
      if (spec.kind === 'volume') {
        const h = add(chart.addHistogramSeries({ ...opts, priceFormat: { type: 'volume' } }));
        h.setData(base.flatMap(b => b.volume == null ? [] : [{ time: t(b.time), value: b.volume, color: css(b.close >= b.open ? '--success' : '--destructive', 0.5) }]) as never);
      } else if (spec.kind === 'macd') {
        add(chart.addHistogramSeries({ ...opts })).setData(base.flatMap((b, i) => out.lines.histogram[i] == null ? [] : [{ time: t(b.time), value: out.lines.histogram[i] as number, color: css((out.lines.histogram[i] as number) >= 0 ? '--success' : '--destructive', 0.5) }]) as never);
        add(chart.addLineSeries({ ...opts, color: css('--cta'), lineWidth: 1 })).setData(data(out.lines.macd) as never);
        add(chart.addLineSeries({ ...opts, color: css('--warning'), lineWidth: 1 })).setData(data(out.lines.signal) as never);
      } else if (spec.kind === 'rsi') {
        const r = add(chart.addLineSeries({ ...opts, color: css('--chart-compare-1'), lineWidth: 1, autoscaleInfoProvider: () => ({ priceRange: { minValue: 0, maxValue: 100 } }) }));
        r.setData(data(out.lines.value) as never);
        for (const lvl of [70, 30]) r.createPriceLine({ price: lvl, color: css('--muted-foreground', 0.6), lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false, title: String(lvl) });
      } else if (spec.kind === 'bb') {
        const c = css('--primary', 0.7);
        for (const k of ['upper', 'middle', 'lower']) add(chart.addLineSeries({ ...opts, color: c, lineWidth: 1, lineStyle: k === 'middle' ? LineStyle.Dashed : LineStyle.Solid, autoscaleInfoProvider: () => null })).setData(data(out.lines[k]) as never);
      } else {
        add(chart.addLineSeries({ ...opts, color: css(LINE_COLORS[colour++ % LINE_COLORS.length]), lineWidth: spec.kind === 'vwap' ? 2 : 1, autoscaleInfoProvider: () => null })).setData(data(out.lines.value) as never);
      }
      if (pane >= 0) chart.priceScale(scaleId).applyOptions({ visible: false, scaleMargins: { top: 1 - paneH * (below.length - pane) + 0.02, bottom: paneH * (below.length - pane - 1) }, mode: PriceScaleMode.Normal });
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [outputs, base, mainVer]);

  // Compare lines share the price scale, which switches to % so each line starts at 0% in view.
  useEffect(() => {
    const chart = chartRef.current; if (!chart || !mainRef.current) return;
    for (const s of compareRef.current) chart.removeSeries(s);
    compareRef.current = compareSyms.flatMap((sym, i) => {
      const bs = compareBars[sym]; if (!bs?.length) return [];
      const s = chart.addLineSeries({ color: css(COMPARE_TOKENS[i]), lineWidth: 2, priceLineVisible: false, title: sym, lastValueVisible: true });
      s.setData(bs.map(b => ({ time: t(b.time), value: b.close })));
      return [s];
    });
  }, [compareBars, compareSyms, mainVer]);

  const effectiveScale: ScaleMode = compareSyms.length ? 'pct' : settings.scale;
  useEffect(() => {
    mainRef.current?.priceScale().applyOptions({ mode: effectiveScale === 'log' ? PriceScaleMode.Logarithmic : effectiveScale === 'pct' ? PriceScaleMode.Percentage : PriceScaleMode.Normal });
  }, [effectiveScale, mainVer]);

  // Visible range follows the range buttons.
  const rangeKey = `${range}|${size}|${base.length}|${base[0]?.time}`;
  useEffect(() => {
    const chart = chartRef.current; const last = base[base.length - 1]; if (!chart || !last) return;
    const from = rangeStart(range, base, since);
    if (from != null) chart.timeScale().setVisibleRange({ from: t(Math.max(from, base[0].time)), to: t(last.time) });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rangeKey, mainVer]);
  const autoFit = () => { chartRef.current?.timeScale().fitContent(); mainRef.current?.priceScale().applyOptions({ autoScale: true }); };

  // Event markers (earnings, dividends, splits, your decisions and triggered alerts).
  const dailyClose = useMemo(() => verified.map(b => ({ date: b.date, close: b.close })), [verified]);
  useEffect(() => {
    const s = mainRef.current; if (!s) return;
    eventMap.current.clear();
    if (!settings.events || !events.data) { s.setMarkers([]); return; }
    const marks: SeriesMarker<Time>[] = [];
    events.data.events.forEach((ev, n) => {
      if (ev.date > (base[base.length-1]?.session ?? '')) return;
      const time = intraday ? base.find(b => b.session === ev.date)?.time ?? null : barTimeFor(ev.date, base);
      if (time == null || time > base[base.length - 1].time) return;
      const id = `ev-${n}`; eventMap.current.set(id, ev);
      const spec = { earnings: ['E', '--cta'], dividend: ['D', '--success'], split: ['S', '--warning'], decision: ['✓', '--primary'], alert: ['Alert', '--destructive'] }[ev.kind];
      marks.push({ id, time: t(time), position: ev.kind === 'decision' || ev.kind === 'alert' ? 'aboveBar' : 'belowBar', shape: ev.kind === 'alert' ? 'arrowDown' : 'circle', color: css(spec[1]), text: spec[0], size: 1 });
    });
    s.setMarkers(marks.sort((a, b) => (a.time as number) - (b.time as number)));
  }, [events.data, settings.events, base, intraday, mainVer]);

  // Crosshair legend + marker clicks.
  useEffect(() => {
    const chart = chartRef.current; if (!chart) return;
    const visible = () => { const r = chart.timeScale().getVisibleRange(); setVisibleFrom(r?.from as number ?? null); };
    chart.timeScale().subscribeVisibleTimeRangeChange(visible); visible();
    const move = (p: { time?: Time }) => setHover(p.time == null ? null : timeIndex.get(p.time as number) ?? null);
    const click = (p: { hoveredObjectId?: unknown; point?: { x: number; y: number } }) => {
      const ev = p.hoveredObjectId ? eventMap.current.get(String(p.hoveredObjectId)) : undefined;
      if (!ev || !p.point) { setCard(null); return; }
      let mv: string | null = null;
      if (ev.kind === 'earnings') {
        const i = dailyClose.findIndex(b => b.date >= ev.date);
        if (i >= 0 && dailyClose[i + 1]) mv = `moved ${pctTxt(dailyClose[i + 1].close / dailyClose[i].close - 1)} the next session (close to close)`;
      }
      setCard({ x: p.point.x, y: p.point.y, ev, move: mv });
    };
    chart.subscribeCrosshairMove(move as never); chart.subscribeClick(click as never);
    return () => { chart.unsubscribeCrosshairMove(move as never); chart.unsubscribeClick(click as never); chart.timeScale().unsubscribeVisibleTimeRangeChange(visible); };
  }, [timeIndex, dailyClose]);

  // Trade plan lines.
  useEffect(() => {
    const s = mainRef.current;
    if (!s || clean || goal !== 'trade' || !tradePrices) return;
    s.applyOptions({ autoscaleInfoProvider: (original: () => { priceRange: { minValue: number; maxValue: number } } | null) => { const info = original(); if (!info) return null; return { ...info, priceRange: { minValue: Math.max(0, Math.min(info.priceRange.minValue, tradePrices.stop, floor ?? tradePrices.stop)), maxValue: Math.max(info.priceRange.maxValue, tradePrices.target) } }; } } as never);
    const names = { entry: L({ level }, 'Buy at', 'Entry'), stop: L({ level }, 'Sell if', 'Stop'), target: L({ level }, 'Take profit', 'Target') };
    const lines = (['entry', 'stop', 'target'] as const).map(key => s.createPriceLine({ price: tradePrices[key], color: css(key === 'entry' ? '--cta' : key === 'stop' ? '--destructive' : '--success'), lineWidth: 2, lineStyle: LineStyle.Solid, axisLabelVisible: true, title: `${names[key]} ${tradePrices[key].toFixed(2)}` }));
    if (floor != null && floor < tradePrices.entry) lines.push(s.createPriceLine({ price: floor, color: css('--muted-foreground'), lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: `${L({ level }, 'Floor', 'Support')} ${floor.toFixed(2)}` }));
    return () => { if (mainRef.current !== s) return; for (const line of lines) s.removePriceLine(line); s.applyOptions({ autoscaleInfoProvider: undefined } as never); };
  }, [tradePrices?.entry, tradePrices?.stop, tradePrices?.target, floor, level, goal, mainVer, clean]);

  // Pointer tools: drag plan lines, measure (ruler or Shift+drag), long-press menu.
  useEffect(() => {
    const el = boxRef.current, chart = chartRef.current;
    if (!el || !chart) return;
    let dragging: keyof TradePrices | null = null;
    let measureStart: Pt | null = null;
    let press: { timer: number; x: number; y: number } | null = null;
    const pt = (e: PointerEvent): Pt | null => {
      const r = el.getBoundingClientRect(); const x = e.clientX - r.left, y = e.clientY - r.top;
      const p = mainRef.current?.coordinateToPrice(y); const idx = chart.timeScale().coordinateToLogical(x);
      const bar = base[Math.max(0,Math.min(base.length-1,Math.round(idx ?? 0)))];
      return p == null || idx == null ? null : { x, y, price: p, index: idx, time: bar?.time };
    };
    const lock = (on: boolean) => chart.applyOptions({ handleScroll: { pressedMouseMove: !on, horzTouchDrag: !on }, handleScale: { axisPressedMouseMove: !on, mouseWheel: true, pinch: true } });
    const down = (e: PointerEvent) => {
      const sr = mainRef.current; if (!sr || e.button === 2) return;
      if (e.pointerType === 'touch') press = { timer: window.setTimeout(() => { const p = pt(e); if (p) setMenu({ x: p.x, y: p.y, price: p.price }); press = null; }, 600), x: e.clientX, y: e.clientY };
      const plan = planLive.current.prices;
      if (goal === 'trade' && plan && planLive.current.onChange) {
        const y = e.clientY - el.getBoundingClientRect().top;
        const near = (['entry', 'stop', 'target'] as const).map(key => ({ key, distance: Math.abs((sr.priceToCoordinate(plan[key]) ?? -10000) - y) })).sort((a, b) => a.distance - b.distance)[0];
        if (near && near.distance <= 10) { dragging = near.key; e.preventDefault(); e.stopImmediatePropagation(); el.setPointerCapture(e.pointerId); lock(true); return; }
      }
      if (measureLive.current || e.shiftKey) {
        const p = pt(e); if (!p) return;
        measureStart = p; setRuler({ a: p, b: p }); e.preventDefault(); e.stopImmediatePropagation(); el.setPointerCapture(e.pointerId); lock(true);
      }
    };
    const move = (e: PointerEvent) => {
      if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 8) { clearTimeout(press.timer); press = null; }
      if (measureStart) { const p = pt(e); if (p) setRuler({ a: measureStart, b: p }); e.stopImmediatePropagation(); return; }
      const current = planLive.current;
      if (!dragging || !current.prices) return;
      e.preventDefault(); e.stopImmediatePropagation();
      const p = mainRef.current?.coordinateToPrice(e.clientY - el.getBoundingClientRect().top);
      if (p == null) return;
      const next = { ...current.prices, [dragging]: snapPrice(p) };
      if (validPrices(next)) current.onChange?.(next);
    };
    const up = (e: PointerEvent) => {
      if (press) { clearTimeout(press.timer); press = null; }
      if (!dragging && !measureStart) return;
      dragging = null; measureStart = null; e.stopImmediatePropagation();
      if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
      lock(false);
    };
    const ctx = (e: MouseEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect(); const y = e.clientY - r.top;
      const p = mainRef.current?.coordinateToPrice(y);
      if (p != null && p > 0) setMenu({ x: e.clientX - r.left, y, price: p });
    };
    el.addEventListener('pointerdown', down, true); el.addEventListener('pointermove', move, true); el.addEventListener('pointerup', up, true); el.addEventListener('pointercancel', up, true); el.addEventListener('contextmenu', ctx);
    return () => { el.removeEventListener('pointerdown', down, true); el.removeEventListener('pointermove', move, true); el.removeEventListener('pointerup', up, true); el.removeEventListener('pointercancel', up, true); el.removeEventListener('contextmenu', ctx); };
  }, [goal, base]);

  // Expanded overlay: lock page scroll; F toggles from anywhere on the page, Esc closes.
  useEffect(() => {
    if (!expanded) return;
    const prev = document.body.style.overflow; document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [expanded]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.defaultPrevented || indOpen || audit || authOpen || e.metaKey || e.ctrlKey || e.altKey || el?.closest('input, textarea, select, [contenteditable="true"], [role="dialog"], [role="menu"]')) return;
      if (e.key === 'f' || e.key === 'F') { e.preventDefault(); setExpanded(v => !v); }
      else if (e.key === 'Escape') { setMenu(null); setCard(null); if (ruler || measuring) { setRuler(null); setMeasuring(false); } else setExpanded(false); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [ruler, measuring, indOpen, audit, authOpen]);

  const chartKeys = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const ts = chartRef.current?.timeScale(); if (!ts) return;
    const r = ts.getVisibleLogicalRange();
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); ts.scrollToPosition(ts.scrollPosition() + (e.key === 'ArrowLeft' ? -5 : 5), false); }
    else if ((e.key === '+' || e.key === '=' || e.key === '-') && r) {
      e.preventDefault(); const span = r.to - r.from, mid = (r.from + r.to) / 2, k = e.key === '-' ? 1.25 : 0.8;
      ts.setVisibleLogicalRange({ from: mid - (span * k) / 2, to: mid + (span * k) / 2 });
    } else if (e.key === 'Home') { e.preventDefault(); ts.scrollToRealTime(); }
  };

  const snapshot = () => {
    const chart = chartRef.current; if (!chart) return;
    const shot = chart.takeScreenshot();
    const c = document.createElement('canvas'); c.width = shot.width; c.height = shot.height + 64;
    const g = c.getContext('2d'); if (!g) return; 
    g.fillStyle = css('--background'); g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = css('--foreground'); g.font = '600 16px system-ui, sans-serif';
    g.fillText(`${ticker} · ${range === 'SINCE' ? 'Since buy' : range} · ${SIZE_LABEL[size]} · ${typeLabel(settings.type, pro)}`, 12, 24);
    g.drawImage(shot, 0, 36);
    g.font = '12px system-ui, sans-serif'; g.fillStyle = css('--muted-foreground');
    g.fillText(`Prices: Polygon.io · through ${base[base.length - 1]?.label ?? '—'} · Charts by TradingView`, 12, c.height - 10);
    const a = document.createElement('a'); a.download = `${ticker}-${range}-${size}.png`; a.href = c.toDataURL('image/png'); a.click();
  };

  const addIndicator = (spec: Omit<IndicatorSpec, 'id'>) => {
    if (settings.indicators.length >= MAX_INDICATORS) { toast(`Up to ${MAX_INDICATORS} indicators at once. Remove one first.`); return; }
    const id = `${spec.kind}-${spec.length ?? ''}-${Date.now().toString(36)}`;
    if (settings.indicators.some(i => i.kind === spec.kind && i.length === spec.length && (spec.kind !== 'sma' && spec.kind !== 'ema' ? true : i.length === spec.length))) { toast('Already on the chart'); return; }
    set({ indicators: [...settings.indicators, { ...spec, id }] });
  };
  const removeIndicator = (id: string) => set({ indicators: settings.indicators.filter(i => i.id !== id) });
  const toggleCompare = (sym: string) => {
    const s = sym.trim().toUpperCase(); if (!/^[A-Z.\-]{1,10}$/.test(s) || s === ticker) return;
    if (compareSyms.includes(s)) set({ compare: compareSyms.filter(x => x !== s) });
    else if (compareSyms.length >= 3) toast('Compare up to 3 symbols.');
    else set({ compare: [...compareSyms, s] });
  };

  const alertAt = async (p: number) => {
    setMenu(null);
    const res = await createAlert(ticker, Number(p.toFixed(2)));
    if ('needsAuth' in res) { setAuthOpen(true); return; }
    if (res.error) toast.error("Couldn't save the alert. Try again."); else toast.success(`We'll notify you when ${ticker}'s daily range reaches $${p.toFixed(2)}.`);
  };
  const setPlan = (key: keyof TradePrices, p: number) => {
    setMenu(null);
    const cur = planLive.current.prices; if (!cur || !onPlanChange) return;
    const next = { ...cur, [key]: snapPrice(p) };
    if (validPrices(next)) onPlanChange(next); else toast('That price would put Sell if above Buy at, or Take profit below it.');
  };

  // Legend values at the hovered (or latest) bar.
  const idx = hover ?? base.length - 1;
  const bar = shown[idx], prev = shown[idx - 1];
  const r3m = metrics.return_3m.value, r1y = metrics.return_1y.value;
  const summary = priceSummary(r3m, r1y, price ?? verified[verified.length - 1]?.close ?? null, metrics.sma50.value).replace(/\bUp\b/g, 'Rising').replace(/\bDown\b/g, 'Falling');
  const showRuler = ruler && Math.abs(ruler.a.x - ruler.b.x) + Math.abs(ruler.a.y - ruler.b.y) > 4 ? { ...ruler, m: measure(ruler.a, ruler.b) } : null;
  const wide = width >= 1180;
  const pill = (active: boolean) => cn('h-8 min-w-[36px] rounded-md px-2 text-xs font-medium', FOCUS, active ? SELECTED : UNSELECTED);
  const iconBtn = cn('h-8 w-8 shrink-0 p-0', FOCUS);
  const rangeName = (r: ChartRange) => (r === 'SINCE' ? 'Since buy' : r === 'MAX' ? 'Max' : r);
  const ranges = since ? [...RANGES, 'SINCE' as ChartRange] : RANGES;

  const RangeMenu = <DropdownMenu><DropdownMenuTrigger asChild><Button variant="outline" size="sm" className={cn('h-8 gap-1 px-2 text-xs', FOCUS)} aria-label={`Range: ${rangeName(range)}`}>{rangeName(range)}<ChevronDown className="h-3 w-3" /></Button></DropdownMenuTrigger>
    <DropdownMenuContent align="start"><DropdownMenuLabel>Range</DropdownMenuLabel><DropdownMenuRadioGroup value={range} onValueChange={v => setRange(v as ChartRange)}>
      {ranges.map(r => <DropdownMenuRadioItem key={r} value={r} disabled={isIntraday(r) && intradayNA}>{rangeName(r)}{isIntraday(r) && intradayNA ? ` · ${INTRADAY_NA}` : ''}</DropdownMenuRadioItem>)}</DropdownMenuRadioGroup></DropdownMenuContent></DropdownMenu>;
  const radioMenu = <T extends string>(label: string, value: T, items: T[], name: (v: T) => string, onChange: (v: T) => void, disabled?: (v: T) => boolean) => (
    <DropdownMenu><DropdownMenuTrigger asChild><Button variant="outline" size="sm" className={cn('h-8 gap-1 px-2 text-xs', FOCUS)} aria-label={`${label}: ${name(value)}`}>{name(value)}<ChevronDown className="h-3 w-3" /></Button></DropdownMenuTrigger>
      <DropdownMenuContent align="start"><DropdownMenuLabel>{label}</DropdownMenuLabel><DropdownMenuRadioGroup value={value} onValueChange={v => onChange(v as T)}>
        {items.map(v => <DropdownMenuRadioItem key={v} value={v} disabled={disabled?.(v)}>{name(v)}{disabled?.(v) ? ` · ${INTRADAY_NA}` : ''}</DropdownMenuRadioItem>)}</DropdownMenuRadioGroup></DropdownMenuContent></DropdownMenu>);
  const sizeMenu = radioMenu('Candle size', size, SIZES, v => SIZE_LABEL[v], setSize, v => INTRADAY_SIZES.includes(v) && intradayNA);
  const typeMenu = radioMenu('Chart type', settings.type, TYPES, v => typeLabel(v, pro), v => set({ type: v }));
  const compareDefaults = [...new Set(['SPY', sectorFund, peer.data].filter((s): s is string => !!s && s !== ticker))];
  const ComparePop = <Popover open={compareOpen} onOpenChange={setCompareOpen}><PopoverTrigger asChild><Button variant="outline" size="sm" className={cn('h-8 px-2 text-xs', FOCUS, compareSyms.length && SELECTED)}>Compare{compareSyms.length ? ` · ${compareSyms.length}` : ''}</Button></PopoverTrigger>
    <PopoverContent className="w-72 space-y-3" align="start">
      <p className="text-sm font-semibold">Compare as % change</p>
      <div className="flex flex-wrap gap-2">{compareDefaults.map(s => <Button key={s} variant="outline" size="sm" className={cn('h-8 text-xs', compareSyms.includes(s) ? SELECTED : UNSELECTED)} aria-pressed={compareSyms.includes(s)} onClick={() => toggleCompare(s)}>{s}{s === sectorFund ? ' · sector' : s === peer.data ? ' · peer' : s === 'SPY' ? ' · market' : ''}</Button>)}</div>
      <form className="flex gap-2" onSubmit={e => { e.preventDefault(); const f = new FormData(e.currentTarget); toggleCompare(String(f.get('sym') ?? '')); e.currentTarget.reset(); }}>
        <Input name="sym" aria-label="Symbol to compare" placeholder="Symbol, e.g. AMD" className="h-8 text-xs" /><Button type="submit" size="sm" variant="outline" className="h-8 text-xs">Add</Button>
      </form>
      <p className="text-xs text-muted-foreground">Up to 3. Peer = most-traded stock in the same industry. Each line starts at 0% at the left edge of the view.</p>
    </PopoverContent></Popover>;
  const scaleMenu = radioMenu('Scale', settings.scale, ['linear', 'log', 'pct'] as ScaleMode[], scaleLabel, v => set({ scale: v }));

  return (
    <TooltipProvider delayDuration={200}>
    <section ref={sectionRef} aria-label="Stock price chart" data-expanded={expanded || undefined}
      className={cn('flex min-w-0 flex-col gap-2', expanded ? 'chart-expanded fixed inset-0 z-[10010] h-[100dvh] w-screen bg-background p-2 md:p-4' : 'h-full flex-1', !bare && !expanded && 'rounded-2xl border border-border bg-card p-4 md:p-6')}>
      {expanded && <div className="flex items-center justify-between gap-2"><p className="truncate text-sm font-semibold">{ticker} · {rangeName(range)} · {SIZE_LABEL[size]}</p><Button variant="outline" size="sm" className={cn('h-8', FOCUS)} onClick={() => setExpanded(false)}><X className="mr-1 h-4 w-4" />Close</Button></div>}
      <div role="toolbar" aria-label="Chart tools" className="flex min-w-0 flex-nowrap items-center gap-1.5">
        {!clean && (wide ? <div role="radiogroup" aria-label="Chart range" onKeyDown={radioKeys} className="flex gap-1">
          {ranges.map((r, n) => {
            const na = isIntraday(r) && intradayNA;
            const b = <Button variant="outline" type="button" role="radio" aria-checked={range === r} aria-disabled={na} tabIndex={rove(range === r, n, true)} onClick={() => setRange(r)} className={cn(pill(range === r), na && 'opacity-50')}>{rangeName(r)}</Button>;
            return na ? <Tooltip key={r}><TooltipTrigger asChild>{b}</TooltipTrigger><TooltipContent>{INTRADAY_NA}</TooltipContent></Tooltip> : <span key={r}>{b}</span>;
          })}
        </div> : RangeMenu)}
        {!clean && <>{sizeMenu}
        {width >= 480 && typeMenu}
        <Button variant="outline" size="sm" className={cn('h-8 px-2 text-xs', FOCUS)} onClick={() => setIndOpen(true)}>Indicators</Button>
        {wide && <>{ComparePop}{scaleMenu}
          <Tooltip><TooltipTrigger asChild><Button variant="outline" className={cn(iconBtn, settings.events && SELECTED)} aria-pressed={settings.events} aria-label="Show events" onClick={() => set({ events: !settings.events })}><Bell className="h-4 w-4" /></Button></TooltipTrigger><TooltipContent>Events: earnings, dividends, splits, your decisions and alerts</TooltipContent></Tooltip>
          <Tooltip><TooltipTrigger asChild><Button variant="outline" className={cn(iconBtn, measuring && SELECTED)} aria-pressed={measuring} aria-label="Measure" onClick={() => { setMeasuring(v => !v); setRuler(null); }}><Ruler className="h-4 w-4" /></Button></TooltipTrigger><TooltipContent>Measure (or Shift + drag)</TooltipContent></Tooltip>
          <Tooltip><TooltipTrigger asChild><Button variant="outline" className={iconBtn} aria-label="Auto-fit" onClick={autoFit}><Maximize2 className="h-4 w-4" /></Button></TooltipTrigger><TooltipContent>Auto-fit</TooltipContent></Tooltip>
          <Tooltip><TooltipTrigger asChild><Button variant="outline" className={iconBtn} aria-label="Download chart image" onClick={snapshot}><Camera className="h-4 w-4" /></Button></TooltipTrigger><TooltipContent>Download as PNG</TooltipContent></Tooltip>
        </>}
        {!wide && <span className="hidden">{ComparePop}</span>}
        {!wide && <DropdownMenu><DropdownMenuTrigger asChild><Button variant="outline" size="sm" className={cn('h-8 gap-1 px-2 text-xs', FOCUS)} aria-label="More chart tools"><MoreHorizontal className="h-4 w-4" />More</Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="max-h-[70dvh] w-60 overflow-auto">
            {width < 480 && <><DropdownMenuLabel>Chart type</DropdownMenuLabel><DropdownMenuRadioGroup value={settings.type} onValueChange={v => set({ type: v as ChartType })}>{TYPES.map(k => <DropdownMenuRadioItem key={k} value={k}>{typeLabel(k, pro)}</DropdownMenuRadioItem>)}</DropdownMenuRadioGroup><DropdownMenuSeparator /></>}
            <DropdownMenuLabel>Scale</DropdownMenuLabel><DropdownMenuRadioGroup value={settings.scale} onValueChange={v => set({ scale: v as ScaleMode })}>{(['linear', 'log', 'pct'] as ScaleMode[]).map(k => <DropdownMenuRadioItem key={k} value={k}>{scaleLabel(k)}</DropdownMenuRadioItem>)}</DropdownMenuRadioGroup>
            <DropdownMenuSeparator /><DropdownMenuLabel>Compare as % change</DropdownMenuLabel>
            {compareDefaults.map(s => <DropdownMenuCheckboxItem key={s} checked={compareSyms.includes(s)} onCheckedChange={() => toggleCompare(s)} onSelect={e => e.preventDefault()}>{s}{s === sectorFund ? ' · sector' : s === peer.data ? ' · peer' : ' · market'}</DropdownMenuCheckboxItem>)}
            <DropdownMenuItem onSelect={() => setCompareOpen(true)}>Add another symbol…</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuCheckboxItem checked={settings.events} onCheckedChange={v => set({ events: !!v })}>Events</DropdownMenuCheckboxItem>
            <DropdownMenuItem onSelect={() => setEventsOpen(true)}>Event details…</DropdownMenuItem>
            <DropdownMenuCheckboxItem checked={measuring} onCheckedChange={v => { setMeasuring(!!v); setRuler(null); }}>Measure</DropdownMenuCheckboxItem>
            <DropdownMenuItem onSelect={autoFit}>Auto-fit</DropdownMenuItem>
            <DropdownMenuItem onSelect={snapshot}>Download as PNG</DropdownMenuItem>
          </DropdownMenuContent></DropdownMenu>}
        </>}
        {clean && <div role="group" aria-label="Chart range" className="grid flex-1 grid-cols-4 gap-1">{(['1M', '3M', '1Y', '5Y'] as ChartRange[]).map(r => <button key={r} type="button" aria-pressed={range === r} className={pill(range === r)} onClick={() => setRange(r)}>{r}</button>)}</div>}
        {!clean && <Button variant="outline" size="sm" className={cn('ml-auto h-8 shrink-0 gap-1 px-2 text-xs', FOCUS)} onClick={() => setExpanded(v => !v)} aria-label={expanded ? 'Close full screen chart' : 'Expand chart'} aria-keyshortcuts="F">
          {expanded ? <Minimize2 className="h-4 w-4" /> : <Expand className="h-4 w-4" />}{width >= 400 && (expanded ? 'Close' : 'Expand')}
        </Button>}
      </div>

      <div className={cn('relative min-w-0 flex-1', expanded ? 'min-h-0' : goal === 'trade' ? 'min-h-[420px]' : 'min-h-[340px]')}>
        <div ref={boxRef} tabIndex={0} onKeyDown={chartKeys} data-testid="candle-chart" role="img"
          aria-label={`${typeLabel(settings.type, pro)} price chart. ${summary}${!clean && tradePrices ? `. Buy at ${tradePrices.entry.toFixed(2)}, Sell if ${tradePrices.stop.toFixed(2)}, Take profit ${tradePrices.target.toFixed(2)}${floor != null ? `, Floor ${floor.toFixed(2)}` : ''}` : ''}. Arrow keys pan, plus and minus zoom, Home jumps to latest, F expands.`}
          className={cn('absolute inset-0 rounded-md', FOCUS, measuring && 'cursor-crosshair')} />
        {intraday && intradayQ.isLoading && <div className="absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">Loading intraday prices…</div>}
        {/* Legend */}
        {!clean && <div className="pointer-events-none absolute left-1 top-1 z-10 max-w-[calc(100%_-_70px)] space-y-0.5 rounded-md bg-background/80 px-2 py-1 text-xs leading-5 backdrop-blur-sm" data-testid="chart-legend">
          <Button variant="ghost" type="button" onClick={() => setAudit({title: settings.type === 'heikin' ? 'Smoothed candles' : 'Price bars', audit:barAudit(base,shown,idx,settings.type === 'heikin')})} className={cn("pointer-events-auto h-auto whitespace-normal p-0 block text-left tabular-nums text-foreground",FOCUS)} aria-label="Check the math: price bars"><span className="font-semibold">{bar?.label ?? '—'}</span>{' '}
            <span className="text-muted-foreground">O</span> {num(bar?.open)} <span className="text-muted-foreground">H</span> {num(bar?.high)} <span className="text-muted-foreground">L</span> {num(bar?.low)} <span className="text-muted-foreground">C</span> {num(bar?.close)}{' '}
            <span className={cn(bar && prev && bar.close >= prev.close ? 'text-success' : 'text-destructive')}>{bar && prev ? pctTxt(bar.close / prev.close - 1) : '—'}</span>{' '}
            <span className="text-muted-foreground">Vol</span> {vol(bar?.volume)}</Button>
          {outputs.map(({ spec, out, computed, inputBars, indexes }) => <LegendRow key={spec.id} spec={spec} out={out} idx={idx} pro={pro} compact={width < 480} onRemove={() => removeIndicator(spec.id)}
            onAudit={() => out && setAudit({ title: indicatorName(spec, pro), audit: indicatorAudit(spec, inputBars, indexes[idx], computed ?? out, pro) })} />)}
          {compareSyms.map((s, i) => {
            const bs = compareBars[s];
            return <p key={s} className="pointer-events-auto flex items-center gap-1"><span className="h-2 w-2 rounded-full" style={{ background: css(COMPARE_TOKENS[i]) }} aria-hidden /><span>{s}</span>
              <Button variant="ghost" type="button" className={cn('h-auto rounded p-0 tabular-nums hover:underline',FOCUS)} onClick={() => bs?.length && setAudit({title:`${s} comparison`,audit:comparisonAudit(s,bs,visibleFrom ?? base[0]?.time,base[idx]?.time).audit})}>{bs === null || !bs?.length && !compareQ.isLoading ? '— · Not available yet' : compareQ.isLoading ? 'loading…' : comparisonAudit(s,bs ?? [],visibleFrom ?? base[0]?.time,base[idx]?.time).result}</Button>
              <Button variant="ghost" type="button" className={cn('h-auto rounded p-0.5 text-muted-foreground hover:text-foreground', FOCUS)} aria-label={`Remove ${s}`} onClick={() => toggleCompare(s)}><X className="h-3 w-3" /></Button></p>;
          })}
        </div>}
        {showRuler && <>
          <div className="pointer-events-none absolute z-10 border border-cta bg-cta/10" style={{ left: Math.min(showRuler.a.x, showRuler.b.x), top: Math.min(showRuler.a.y, showRuler.b.y), width: Math.abs(showRuler.a.x - showRuler.b.x), height: Math.abs(showRuler.a.y - showRuler.b.y) }} />
          <div role="status" className="absolute z-20 rounded-md border border-border bg-popover px-2 py-1 text-xs tabular-nums shadow" style={{ left: Math.min(showRuler.b.x + 8, width - 180), top: Math.max(0, showRuler.b.y - 40) }}>
            <Button variant="ghost" className="h-auto p-0 text-xs" aria-label="Check the math: measurement" onClick={() => setAudit({title:'Measurement',audit:{result:`$${showRuler.m.change.toFixed(2)} · ${pctTxt(showRuler.m.pct)} · ${showRuler.m.bars} bars`,rule:'A measured move between two chart coordinates, not a forecast.',method:'Price change = end − start; percent = (end / start − 1) × 100; bars = difference between rounded bar indices; days = elapsed seconds / 86400.',verify:'Recompute from the two selected points.',methodVersion:'chart-measure-v1',computedAt:new Date().toISOString(),steps:[{label:'Start price',value:String(showRuler.a.price),kind:'user',source:'Your ruler point',asOf:base[Math.round(showRuler.a.index)]?.label},{label:'End price',value:String(showRuler.b.price),kind:'user',source:'Your ruler point',asOf:base[Math.round(showRuler.b.index)]?.label},{label:'Bars',value:String(showRuler.m.bars),kind:'calculated',source:`Rounded indices ${Math.round(showRuler.b.index)} and ${Math.round(showRuler.a.index)}`},{label:'Days',value:String(showRuler.m.days ?? '—'),kind:'calculated',source:'Elapsed chart time / 86400'}]}})}>{showRuler.m.change >= 0 ? '+' : '−'}${Math.abs(showRuler.m.change).toFixed(2)} · {pctTxt(showRuler.m.pct)} · {showRuler.m.bars} bars{showRuler.m.days != null ? ` · ${showRuler.m.days.toFixed(1)} calendar days` : ''}</Button>
          </div></>}
        {menu && <div role="menu" aria-label={`Actions at $${menu.price.toFixed(2)}`} className="absolute z-30 w-56 rounded-md border border-border bg-popover p-1 text-sm shadow-lg" style={{ left: Math.min(menu.x, width - 230), top: menu.y }}>
          <Button variant="ghost" role="menuitem" autoFocus className={cn('h-auto flex w-full items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-secondary', FOCUS)} onClick={() => alertAt(menu.price)}><Bell className="h-4 w-4" />Alert me at ${menu.price.toFixed(2)}</Button>
          {goal === 'trade' && tradePrices && onPlanChange && (['entry', 'stop', 'target'] as const).map(k => <Button variant="ghost" key={k} role="menuitem" className={cn('h-auto w-full rounded px-2 py-1.5 text-left hover:bg-secondary', FOCUS)} onClick={() => setPlan(k, menu.price)}>Set as {k === 'entry' ? L({ level }, 'Buy at', 'Entry') : k === 'stop' ? L({ level }, 'Sell if', 'Stop') : L({ level }, 'Take profit', 'Target')}</Button>)}
          <Button variant="ghost" role="menuitem" className={cn('h-auto w-full rounded px-2 py-1.5 text-left text-muted-foreground hover:bg-secondary', FOCUS)} onClick={() => setMenu(null)}>Cancel</Button>
        </div>}
        {card && <div role="dialog" aria-label="Event details" className="absolute z-30 w-64 rounded-md border border-border bg-popover p-3 text-sm shadow-lg" style={{ left: Math.min(card.x, width - 270), top: Math.max(0, card.y - 90) }}>
          <div className="flex items-start justify-between gap-2"><p className="font-semibold">{card.ev.kind === 'alert' && <Bell className="mr-1 inline h-4 w-4" />}{card.ev.text}</p><Button variant="ghost" aria-label="Close" className={cn('h-auto rounded p-0.5', FOCUS)} onClick={() => setCard(null)}><X className="h-4 w-4" /></Button></div>
          <p className="text-xs text-muted-foreground">{closeDay(card.ev.date)}{card.move ? ` · ${card.move}` : ''}</p>
          <p className="mt-1 text-xs text-muted-foreground">Source: {card.ev.source}{card.ev.kind === 'earnings' ? ' · Prices: Polygon.io daily closes' : ''}</p>
        </div>}
      </div>
      {!expanded && !clean && <p className="pt-2 text-sm font-semibold leading-5 text-foreground">{summary || 'Price history'}</p>}
      {clean && <div className="grid grid-cols-3 gap-2">{[
        { label: 'Last 3 months', value: r3m == null ? 'Unavailable' : `${r3m >= 0 ? '+' : '−'}${Math.abs(r3m).toFixed(1)}%` },
        { label: 'Last year', value: r1y == null ? 'Unavailable' : `${r1y >= 0 ? '+' : '−'}${Math.abs(r1y).toFixed(1)}%` },
        { label: 'Health vs peers', value: healthText },
      ].map(f => <div key={f.label} className="min-w-0 rounded-xl bg-secondary/40 p-3"><p className="text-xs text-muted-foreground">{f.label}</p><p className="mt-1 break-normal text-sm font-semibold">{f.value}</p></div>)}</div>}
      {simple && <button type="button" aria-pressed={advanced} className={cn('self-start rounded text-xs text-cta', FOCUS)} onClick={() => setAdvanced(v => !v)}>Advanced chart {advanced ? '▴' : '▾'}</button>}
      <details open={clean ? undefined : true} className="text-xs text-muted-foreground"><summary className={cn('cursor-pointer', FOCUS)}>About this chart</summary>
      <p className="mt-2 text-xs text-muted-foreground">
        Prices: Polygon.io · {SIZE_LABEL[size].toLowerCase()}{intraday ? ', regular session, New York time' : `, through ${closeDay(rawBars[rawBars.length - 1]?.date)} close`}{ignored.length && !intraday ? ` · ${ignored.length} bad price bar${ignored.length > 1 ? 's' : ''} ignored` : ''}
        {settings.events && events.data && !events.data.actionsAvailable ? ' · Dividends and splits: — · Not available yet' : ''}
        {goal === 'trade' && tradePrices ? ' · Drag the Buy, Sell-if and Take-profit lines to change your plan.' : ''}
        {settings.type === 'heikin' ? ' · Smoothed candles are calculated, not tradeable prices' : ''}{compareSyms.length ? ' · Scale: % from first visible bar' : ''}{' · '}<Button variant="link" size="sm" className="h-auto p-0 text-xs text-muted-foreground" onClick={() => setEventsOpen(true)}>Event details</Button>{' · '}<a href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-foreground">Charts by TradingView</a>
      </p></details>

      <Dialog open={eventsOpen} onOpenChange={setEventsOpen}><DialogContent className="max-h-[85dvh] max-w-md overflow-auto"><DialogTitle>Chart events</DialogTitle><DialogDescription>Recorded events only. Prices are daily closes, not trade fills.</DialogDescription>
        {!events.data?.events.length ? <p className="text-sm text-muted-foreground">— · Not available yet</p> : <ul className="divide-y divide-border">{events.data.events.filter(e => base.some(b => b.session === e.date) || barTimeFor(e.date,base) != null && e.date <= (base[base.length-1]?.label ?? '')).sort((a,b) => b.date.localeCompare(a.date)).map((ev,i) => <li key={i} className="py-2"><Button variant="ghost" className="h-auto w-full whitespace-normal justify-start text-left" onClick={() => {setEventsOpen(false); const index=dailyClose.findIndex(b => b.date>=ev.date);const next=dailyClose[index+1];setCard({x:30,y:160,ev,move:ev.kind==='earnings' && index>=0 && next ? `moved ${pctTxt(next.close/dailyClose[index].close-1)} the next session (close to close)` : null});}}>{ev.kind==='alert' && <Bell className="mr-2 h-4 w-4 shrink-0"/>}{ev.text} · {closeDay(ev.date)}</Button><p className="px-4 text-xs text-muted-foreground">{ev.source}</p></li>)}</ul>}
      </DialogContent></Dialog>
      <IndicatorDialog open={indOpen} onOpenChange={setIndOpen} active={settings.indicators} pro={pro} intraday={intraday} onAdd={addIndicator} onRemove={removeIndicator} />
      <MathDialog ticker={ticker} title={audit?.title ?? ''} audit={audit?.audit ?? null} onClose={() => setAudit(null)} />
      <AuthGateDialog open={authOpen} onOpenChange={setAuthOpen} />
    </section>
    </TooltipProvider>
  );
}

function LegendRow({ spec, out, idx, pro, compact, onRemove, onAudit }: { spec: IndicatorSpec; out: IndicatorOutput | null; idx: number; pro: boolean; compact?: boolean; onRemove: () => void; onAudit: () => void }) {
  const info = INDICATORS[spec.kind];
  const vals = out ? Object.entries(out.lines).map(([k, arr]) => (k === 'value' ? '' : `${k} `) + (spec.kind === 'volume' ? vol(arr[idx]) : num(arr[idx]))).join(' · ') : '— · Not available yet (intraday only)';
  return (
    <p className="pointer-events-auto flex items-center gap-1">
      <Tooltip><TooltipTrigger asChild><span className="cursor-help text-muted-foreground underline decoration-dotted underline-offset-2" tabIndex={0}>{compact ? `${info.pro}${spec.length ? ` ${spec.length}` : ''}` : indicatorName(spec, pro)}</span></TooltipTrigger>
        <TooltipContent className="max-w-xs text-xs">{info.explain}</TooltipContent></Tooltip>
      <Button variant="ghost" type="button" disabled={!out} onClick={onAudit} className={cn('h-auto rounded px-0.5 tabular-nums text-foreground underline-offset-2 hover:underline disabled:no-underline', FOCUS)} aria-label={`Check the math: ${indicatorName(spec, pro)} ${vals}`}>{vals}</Button>
      <Button variant="ghost" type="button" onClick={onRemove} className={cn('h-auto rounded p-0.5 text-muted-foreground hover:text-foreground', FOCUS)} aria-label={`Remove ${indicatorName(spec, pro)}`}><X className="h-3 w-3" /></Button>
    </p>
  );
}

function IndicatorDialog({ open, onOpenChange, active, pro, intraday, onAdd, onRemove }: { open: boolean; onOpenChange: (v: boolean) => void; active: IndicatorSpec[]; pro: boolean; intraday: boolean; onAdd: (s: Omit<IndicatorSpec, 'id'>) => void; onRemove: (id: string) => void }) {
  const [q, setQ] = useState('');
  const [len, setLen] = useState<Record<string, string>>({ sma: '', ema: '20' });
  const kinds = (Object.keys(INDICATORS) as IndicatorKind[]).filter(k => { const i = INDICATORS[k]; return !q || `${i.plain} ${i.pro} ${i.explain}`.toLowerCase().includes(q.toLowerCase()); });
  const custom = (k: 'sma' | 'ema') => { const n = Math.round(Number(len[k])); if (n >= 2 && n <= 500) onAdd({ kind: k, length: n }); else toast('Enter a length from 2 to 500 bars.'); };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] max-w-xl overflow-auto">
        <DialogTitle>Indicators</DialogTitle>
        <DialogDescription>{active.length} of {MAX_INDICATORS} on the chart. Each value in the legend opens Check the math.</DialogDescription>
        {active.length > 0 && <div className="flex flex-wrap gap-2">{active.map(s => <span key={s.id} className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-xs">{indicatorName(s, pro)}<Button variant="ghost" aria-label={`Remove ${indicatorName(s, pro)}`} className={cn('h-auto rounded p-0', FOCUS)} onClick={() => onRemove(s.id)}><X className="h-3 w-3" /></Button></span>)}</div>}
        <div className="relative"><Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" /><Input value={q} onChange={e => setQ(e.target.value)} placeholder="Search indicators" aria-label="Search indicators" className="pl-8" /></div>
        <ul className="space-y-3">
          {kinds.map(k => { const i = INDICATORS[k]; return (
            <li key={k} className="rounded-xl border border-border p-3">
              <div className="flex items-start justify-between gap-2">
                <div><p className="font-semibold">{pro ? i.pro : i.plain}{!pro && i.pro !== i.plain && !i.plain.includes(i.pro) ? <span className="ml-1 text-xs font-normal text-muted-foreground">({i.pro})</span> : null} <span className="text-xs font-normal text-muted-foreground">· {i.pane === 'price' ? 'on the price' : 'below the price'}</span></p>
                  <p className="text-sm text-muted-foreground">{i.explain}</p>
                  <p className="mt-1 text-xs text-muted-foreground"><span className="font-medium text-foreground">How traders use it:</span> {i.howUsed}</p>
                  {i.intradayOnly && !intraday && <p className="mt-1 text-xs text-muted-foreground">Shows on 1D and 5D charts only.</p>}
                </div>
                {k !== 'sma' && k !== 'ema' && <Button size="sm" variant="outline" className="shrink-0" onClick={() => onAdd({ kind: k, ...(i.defaultLength ? { length: i.defaultLength } : {}) })}>Add</Button>}
              </div>
              {k === 'sma' && <div className="mt-2 flex flex-wrap items-center gap-2">{[20, 50, 200].map(n => <Button key={n} size="sm" variant="outline" className="h-8" onClick={() => onAdd({ kind: 'sma', length: n })}>{n}</Button>)}
                <Input inputMode="numeric" aria-label="Custom moving average length" placeholder="Custom" value={len.sma} onChange={e => setLen({ ...len, sma: e.target.value })} className="h-8 w-24" /><Button size="sm" variant="outline" className="h-8" onClick={() => custom('sma')}>Add</Button></div>}
              {k === 'ema' && <div className="mt-2 flex items-center gap-2"><Input inputMode="numeric" aria-label="Fast-reacting average length" value={len.ema} onChange={e => setLen({ ...len, ema: e.target.value })} className="h-8 w-24" /><Button size="sm" variant="outline" className="h-8" onClick={() => custom('ema')}>Add</Button></div>}
            </li>); })}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
