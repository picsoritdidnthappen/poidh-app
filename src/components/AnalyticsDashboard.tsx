'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import Navbar from '@/components/global/Navbar';
import { ACTION_GROUPS, CHAINS, type ActionGroup, type AnalyticsSummary, type ChainKey, type DailyPoint } from '@/poidhAnalytics';

type Range = '7d' | '30d' | '90d' | 'all' | 'custom';
type Period = 'day' | 'week' | 'quarter' | 'cumulative';
type Dimension = 'chain' | 'action';
type Metric = 'transactions' | 'eth';
type WalletScope = 'wallet' | 'bounties';
type WalletFilter = { wallet: string; scope: WalletScope };
const isWalletAddress = (value: string) => /^0x[0-9a-f]{40}$/i.test(value);
const MAX_WALLET_PATTERN_LENGTH = 4096;
const displayWalletPattern = (pattern: string) => pattern.split('|').map((term) =>
  isWalletAddress(term) ? `${term.slice(0, 6)}…${term.slice(-4)}` : term
).join(' | ');

const scopeLabel = (scope: WalletScope) => scope === 'wallet' ? 'activity by wallet' : 'activity on wallet’s bounties';
const addWalletFilter = (params: URLSearchParams, filter: WalletFilter | null) => {
  if (filter) { params.set('wallet', filter.wallet); params.set('scope', filter.scope); }
  return params;
};
const filteredUrl = (params: URLSearchParams, filter: WalletFilter | null, detail = false) => {
  addWalletFilter(params, filter);
  if (filter && detail) params.set('detail', '1');
  const path = filter ? '/api/analytics/wallet' : detail ? '/api/analytics/transactions' : '/api/analytics';
  const query = params.toString();
  return query ? `${path}?${query}` : path;
};
type SeriesKey = ChainKey | ActionGroup;
type Bucket = { start: string; end: string; label: string; count: Record<SeriesKey, number> };
type Detail = {
  tx: string;
  timestamp: number;
  chainId: number;
  chain: string;
  action: string;
  group: string;
  bountyId: number;
  title: string;
  bountyUrl: string;
  explorerUrl: string;
};
type DetailResponse = { items: Detail[]; total: number; hasMore: boolean; error?: string };

const CHAIN_COLORS: Record<ChainKey, string> = { ethereum: '#dce9ff', arbitrum: '#55c0f9', base: '#f16d73' };
const ACTION_COLORS: Record<ActionGroup, string> = {
  claims: '#8bdeca', bounties: '#f16d73', funding: '#f7d485',
  voting: '#acafff', accepted: '#69c8fa', other: '#bec9d5',
};
const CARD = 'rounded-2xl border border-white/20 bg-white/10 backdrop-blur-sm';
const BUTTON = 'rounded-full border px-3 py-1.5 text-sm transition-colors';
const VISIBLE_ACTION_GROUPS = ACTION_GROUPS.filter((group) => group !== 'other');
const KEYS: SeriesKey[] = [...CHAINS.map((c) => c.key), ...ACTION_GROUPS];
const emptyCounts = () => Object.fromEntries(KEYS.map((key) => [key, 0])) as Record<SeriesKey, number>;
const addDays = (date: string, count: number) => new Date(Date.parse(`${date}T00:00:00Z`) + count * 86400000).toISOString().slice(0, 10);
const formatNumber = (value: number) => new Intl.NumberFormat('en-US').format(value);
const formatEth = (value: number) => new Intl.NumberFormat('en-US', { maximumFractionDigits: Math.abs(value) < 0.01 ? 6 : 4 }).format(value);
const formatMetric = (value: number, metric: Metric) => metric === 'eth' ? `${formatEth(value)} ETH` : formatNumber(value);
const niceDate = (date: string) => new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const download = (name: string, body: string, mime: string) => {
  const url = URL.createObjectURL(new Blob([body], { type: mime }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  URL.revokeObjectURL(url);
};

function toBucket(point: DailyPoint, metric: Metric): Bucket {
  const count = emptyCounts();
  for (const chain of CHAINS) count[chain.key] = metric === 'eth' ? point.eth[chain.key] : point[chain.key];
  for (const action of ACTION_GROUPS) count[action] = metric === 'eth' ? point.eth.by[action] : point.by[action];
  return { start: point.date, end: point.date, label: niceDate(point.date), count };
}
function bucketize(days: DailyPoint[], period: Period, metric: Metric): Bucket[] {
  if (period !== 'week' && period !== 'quarter') return days.map((point) => toBucket(point, metric));
  const result: Bucket[] = [];
  for (const point of days) {
    const date = new Date(`${point.date}T00:00:00Z`);
    let start: string;
    let label: string;

    if (period === 'quarter') {
      const year = date.getUTCFullYear();
      const quarter = Math.floor(date.getUTCMonth() / 3);
      start = new Date(Date.UTC(year, quarter * 3, 1)).toISOString().slice(0, 10);
      label = `Q${quarter + 1} ${year}`;
    } else {
      const weekday = date.getUTCDay();
      start = new Date(date.getTime() - ((weekday + 6) % 7) * 86400000).toISOString().slice(0, 10);
      label = niceDate(start);
    }

    let latest = result[result.length - 1];
    if (!latest || latest.start !== start) {
      latest = { start, end: point.date, label, count: emptyCounts() };
      result.push(latest);
    }
    latest.end = point.date;
    const item = toBucket(point, metric);
    for (const key of KEYS) latest.count[key] += item.count[key];
  }
  return result;
}

// Keep headroom above the tallest bar and use at most six evenly spaced intervals.
function getYAxis(peak: number, metric: Metric) {
  const whole = metric === 'transactions';
  const target = peak > 0 ? peak * 1.12 : whole ? 5 : 1;
  const minimumStep = whole ? Math.max(1, target / 6) : target / 6;
  const unit = 10 ** Math.floor(Math.log10(minimumStep));
  const spacing = [1, 2, 2.5, 5, 10]
    .map(factor => factor * unit)
    .find(n => n >= minimumStep && (!whole || Number.isInteger(n))) ?? 10 * unit;
  const count = Math.ceil(target / spacing);
  const formatter = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 10 });
  const ticks = Array.from({ length: count + 1 }, (_, i) => {
    const value = Number((i * spacing).toPrecision(10));
    return { value, label: formatter.format(value) };
  });
  return { max: ticks[count].value, ticks };
}

function MiniChart({ buckets, series, colors, cumulative, dailyAverage, onSelect, selected, metric } : {
  buckets: Bucket[];
  series: SeriesKey[];
  colors: Record<string, string>;
  cumulative: boolean;
  dailyAverage: boolean;
  onSelect: (bucket: Bucket) => void;
  selected: Bucket | null;
  metric: Metric;
}) {
  // Size the entire timeline to the available card width, instead of expanding
  // the SVG horizontally for longer date ranges.
  const chartRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState(760);
  const [hoveredBucket, setHoveredBucket] = useState<Bucket | null>(null);
  const [focusedBucket, setFocusedBucket] = useState<Bucket | null>(null);
  useEffect(() => {
    const el = chartRef.current;
    if (!el) return;
    const measure = () => setContainerWidth(el.getBoundingClientRect().width);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Reserve a stable label row above the full-height selection on narrow charts.
  const compact = containerWidth < 640;
  const top = compact ? 38 : 20, bottom = 38, height = 300;
  const plotHeight = height - top - bottom;
  const width = Math.max(1, containerWidth);
  const totals = buckets.map((bucket) => series.reduce((sum, key) => sum + bucket.count[key], 0));
  const values = cumulative ? totals.reduce<number[]>((acc, n) => {
    acc.push((acc[acc.length - 1] || 0) + n);
    return acc;
  }, []) : totals;
  const average = dailyAverage ? totals.map((_, index) =>
    totals.slice(Math.max(0, index - 6), index + 1).reduce((sum, n) => sum + n, 0) / Math.min(7, index + 1)
  ) : [];
  const { max, ticks } = getYAxis(Math.max(0, ...values, ...average), metric);
  const left = Math.max(55, ...ticks.map(tick => 15 + tick.label.length * 7));
  const plotWidth = Math.max(1, width - left - 15);
  const step = plotWidth / Math.max(1, buckets.length);
  const barWidth = Math.max(0.5, step * 0.78);
  const bottomY = height - bottom;
  const xx = (i: number) => left + (i + 0.5) * step;
  const yy = (n: number) => bottomY - (n / max) * plotHeight;
  const interval = buckets.length <= 4
    ? 1
    : Math.max(1, Math.ceil(buckets.length / Math.max(3, Math.floor(plotWidth / 85))));
  const labelFontSize = buckets.length <= 4 && step < 65 ? 10 : 11;
  const cumulativePath = values.map((n, i) => `${i ? 'L' : 'M'} ${xx(i)} ${yy(n)}`).join(' ');
  const averagePath = average.map((n, i) => `${i ? 'L' : 'M'} ${xx(i)} ${yy(n)}`).join(' ');
  const selectedIndex = buckets.findIndex((bucket) =>
    selected?.end === bucket.end && selected.start >= bucket.start
  );
  const hoveredIndex = hoveredBucket ? buckets.indexOf(hoveredBucket) : -1;
  const focusedIndex = focusedBucket ? buckets.indexOf(focusedBucket) : -1;
  const activeIndex = hoveredIndex >= 0 ? hoveredIndex : focusedIndex >= 0 ? focusedIndex : selectedIndex;
  const activeLabel = activeIndex >= 0 ? formatMetric(values[activeIndex], metric) : '';
  const valueFontSize = 12;
  // Keep the centered label inside the SVG, including the first and last buckets.
  const labelInset = Math.min(width / 2, activeLabel.length * valueFontSize * 0.32 + 4);
  const activeLabelX = Math.max(labelInset, Math.min(width - labelInset, xx(activeIndex)));

  const pillWidth = Math.min(Math.max(0, width - 4), Math.max(40, activeLabel.length * 9 + 18));
  const pillX = Math.max(2, Math.min(width - pillWidth - 2, xx(activeIndex) - pillWidth / 2));

  if (!buckets.length) return <div ref={chartRef} className='py-24 text-center text-white/70'>no indexed activity for this range</div>;
  return (
    <div ref={chartRef} className='w-full min-w-0 overflow-hidden pb-2' aria-label={`${metric === 'eth' ? 'ETH protocol volume' : 'Transaction activity'} chart; click a bar to see transactions in the selected period`}>
      <svg viewBox={`0 0 ${width} ${height}`} width='100%' height={height} className='block w-full' role='img' aria-label={metric === 'eth' ? 'poidh indexed ETH protocol volume' : 'poidh indexed transaction history'}>
        {ticks.map(({ value, label }) => {
          const y = yy(value);
          return <g key={value}>
            <line x1={left} x2={width - 8} y1={y} y2={y} stroke='white' strokeOpacity={0.17} strokeDasharray='3 5'/>
            <text x={left - 11} y={y + 4} textAnchor='end' fill='white' fillOpacity={0.75} fontSize={11}>{label}</text>
          </g>;
        })}
        {buckets.map((bucket, index) => {
          const x = xx(index);
          let running = 0;
          return <g key={`${bucket.start}-${index}`}>
            {!cumulative && series.map((key) => {
              const value = bucket.count[key];
              const y = yy(running + value);
              const h = (value / max) * plotHeight;
              running += value;
              return <rect key={key} x={x - barWidth / 2} y={y} width={barWidth} height={Math.max(0, h)} fill={colors[key]} rx={1} />;
            })}
            {index % interval === 0 && <text x={x} y={height - 12} fontSize={labelFontSize} textAnchor='middle' fill='white' fillOpacity={0.72}>{bucket.label}</text>}
            {selected?.end === bucket.end && selected.start >= bucket.start && <rect x={x - step * 0.45} y={top} width={Math.max(0.5, step * 0.9)} height={plotHeight} stroke='white' strokeOpacity={0.55} fill='white' fillOpacity={0.04} />}
            <rect x={x - step / 2} y={top} width={step} height={plotHeight} fill='transparent'
              role='button' tabIndex={0} aria-label={`${bucket.start} to ${bucket.end}: ${cumulative ? 'cumulative total ' : ''}${formatMetric(values[index], metric)}. Show transactions in this period`}
              className='cursor-pointer'
              onPointerEnter={(e) => { if (e.pointerType !== 'touch') setHoveredBucket(bucket); }}
              onPointerLeave={() => setHoveredBucket(null)}
              onPointerCancel={() => setHoveredBucket(null)}
              onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) setFocusedBucket(bucket); }}
              onBlur={() => setFocusedBucket(null)}
              onClick={() => {
                setHoveredBucket(null);
                setFocusedBucket(null);
                onSelect(bucket);
              }}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(bucket); } }}
            />
          </g>;
        })}
        {cumulative && <path d={cumulativePath} stroke='#f9fbff' fill='none' strokeWidth={2.5} strokeLinejoin='round' pointerEvents='none' />}
        {dailyAverage && <path d={averagePath} stroke='#fff4bd' fill='none' strokeWidth={2} strokeDasharray='6 4' pointerEvents='none' />}
        {activeIndex >= 0 && compact && (
          <g pointerEvents='none' aria-hidden='true'>
            <path d={`M${xx(activeIndex) - 5} 25 h10 l-5 9 Z`} fill='#fff' />
            <rect x={pillX} y={1} width={pillWidth} height={26} rx={9} fill='#fff' />
            <text x={pillX + pillWidth / 2} y={19} textAnchor='middle'
              fontSize={14} fontWeight={700} fill='#122941'>{activeLabel}</text>
          </g>
        )}
        {activeIndex >= 0 && !compact && (
          <text
            x={activeLabelX}
            y={Math.max(valueFontSize + 2, yy(values[activeIndex]) - 9)}
            textAnchor='middle'
            fontSize={valueFontSize}
            fill='white'
            pointerEvents='none'
            aria-hidden='true'
          >
            {activeLabel}
          </text>
        )}
      </svg>
    </div>
  );
}

export default function AnalyticsDashboard() {
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [range, setRange] = useState<Range>('30d');
  const [period, setPeriod] = useState<Period>('day');
  const [dimension, setDimension] = useState<Dimension>('action');
  const [metric, setMetric] = useState<Metric>('transactions');
  const [active, setActive] = useState<SeriesKey[]>(KEYS);
  const [customFrom, setCustomFrom] = useState('2026-01-01');
  const [customTo, setCustomTo] = useState(new Date().toISOString().slice(0, 10));
  const [selected, setSelected] = useState<Bucket | null>(null);
  const [detail, setDetail] = useState<Detail[]>([]);
  const [detailTotal, setDetailTotal] = useState(0);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [hasMore, setHasMore] = useState(false);
  const [detailOffset, setDetailOffset] = useState(0);
  const [ready, setReady] = useState(false);
  const [walletFilter, setWalletFilter] = useState<WalletFilter | null>(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const [downloadMenuOpen, setDownloadMenuOpen] = useState(false);
  const chartHeaderRef = useRef<HTMLDivElement>(null);
  const filterButtonRef = useRef<HTMLButtonElement>(null);
  const downloadButtonRef = useRef<HTMLButtonElement>(null);
  const [walletInput, setWalletInput] = useState('');
  const [walletScope, setWalletScope] = useState<WalletScope>('wallet');
  const [filterError, setFilterError] = useState('');
  const [resolving, setResolving] = useState(false);
  const [walletLabel, setWalletLabel] = useState('');
  const resolveRequest = useRef<AbortController | null>(null);
  const detailRequest = useRef<AbortController | null>(null);
  const moreRequest = useRef<AbortController | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const r = params.get('range');
    const p = params.get('period');
    const d = params.get('view');
    const m = params.get('metric');
    if (r && ['7d', '30d', '90d', 'all', 'custom'].includes(r)) setRange(r as Range);
    if (p && ['day', 'week', 'quarter', 'cumulative'].includes(p)) setPeriod(p as Period);
    if (d && ['chain', 'action'].includes(d)) setDimension(d as Dimension);
    if (m === 'eth') setMetric('eth');
    if (params.get('from')) setCustomFrom(params.get('from')!);
    if (params.get('to')) setCustomTo(params.get('to')!);
    const wallet = params.get('wallet');
    const scope = params.get('scope') === 'bounties' ? 'bounties' : 'wallet';
    if (wallet) {
      // The server validates all URL filters, including names and suffixes.
      setWalletFilter({ wallet, scope });
      setWalletInput(wallet);
      setWalletScope(scope);
    }
    setReady(true);
    return () => { resolveRequest.current?.abort(); moreRequest.current?.abort(); };
  }, []);
  useEffect(() => {
    if (!ready) return;
    const params = new URLSearchParams();
    params.set('range', range);
    params.set('period', period);
    params.set('view', dimension);
    params.set('metric', metric);
    if (range === 'custom') { params.set('from', customFrom); params.set('to', customTo); }
    addWalletFilter(params, walletFilter);
    window.history.replaceState(null, '', `/analytics?${params.toString()}`);
  }, [ready, range, period, dimension, metric, customFrom, customTo, walletFilter]);

  useEffect(() => {
    if (!ready) return;
    const controller = new AbortController();
    setLoading(true);
    setError('');
    setSummary(null);
    fetch(filteredUrl(new URLSearchParams(), walletFilter), { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) {
          const failure = await response.json().catch(() => null) as { error?: string } | null;
          throw new Error(failure?.error || 'Could not load indexed transactions');
        }
        return response.json() as Promise<AnalyticsSummary>;
      })
      .then((data) => { if (!controller.signal.aborted) { setSummary(data); setError(''); } })
      .catch((err: Error) => { if (!controller.signal.aborted && err.name !== 'AbortError') setError(err.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [ready, walletFilter]);

  // Close popovers on outside taps/clicks and Escape. Cancel an unfinished lookup.
  useEffect(() => {
    if (!filterOpen && !downloadMenuOpen) return;
    const close = () => {
      resolveRequest.current?.abort();
      setResolving(false);
      setFilterOpen(false);
      setDownloadMenuOpen(false);
    };
    const onPointerDown = (event: PointerEvent) => {
      if (chartHeaderRef.current && event.target instanceof Node && !chartHeaderRef.current.contains(event.target)) close();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      close();
      (filterOpen ? filterButtonRef.current : downloadButtonRef.current)?.focus();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [filterOpen, downloadMenuOpen]);

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 640px)');
    const onChange = () => { if (desktop.matches) setDownloadMenuOpen(false); };
    desktop.addEventListener('change', onChange);
    return () => desktop.removeEventListener('change', onChange);
  }, []);

  const closeFilter = () => {
    resolveRequest.current?.abort();
    setResolving(false);
    setFilterOpen(false);
  };

  const changeWalletFilter = (filter: WalletFilter | null) => {
    detailRequest.current?.abort();
    moreRequest.current?.abort();
    setSelected(null);
    setDetail([]);
    setDetailTotal(0);
    setHasMore(false);
    setDetailLoading(false);
    setSummary(null);
    setLoading(true);
    setError('');
    setWalletFilter(filter);
  };
  const clearWalletFilter = () => {
    resolveRequest.current?.abort();
    setResolving(false);
    setFilterError('');
    setWalletInput('');
    setWalletScope('wallet');
    setWalletLabel('');
    setFilterOpen(false);
    if (walletFilter) changeWalletFilter(null);
  };
  const applyWalletFilter = async () => {
    const input = walletInput.trim();
    if (!input || resolving) return;
    const controller = new AbortController();
    resolveRequest.current?.abort();
    resolveRequest.current = controller;
    setResolving(true);
    setFilterError('');
    try {
      let pattern = input.toLowerCase();
      // Exact addresses need no lookup. All other expressions are validated and
      // canonicalized by the server before they become the active filter.
      if (!isWalletAddress(pattern)) {
        const response = await fetch(`/api/analytics/wallet?name=${encodeURIComponent(input)}`, { signal: controller.signal });
        const result = await response.json() as { pattern?: string; error?: string };
        if (!response.ok || typeof result.pattern !== 'string' || !result.pattern || result.pattern.length > MAX_WALLET_PATTERN_LENGTH) {
          throw new Error(result.error || 'Could not resolve wallet filter.');
        }
        pattern = result.pattern;
      }
      if (controller.signal.aborted) return;
      setWalletLabel(isWalletAddress(input) || input === pattern ? '' : input);
      setWalletInput(input);
      if (walletFilter?.wallet !== pattern || walletFilter?.scope !== walletScope) {
        changeWalletFilter({ wallet: pattern, scope: walletScope });
      }
      setFilterOpen(false);
    } catch (err) {
      if (!controller.signal.aborted) setFilterError(err instanceof Error ? err.message : 'Could not resolve wallet');
    } finally {
      if (!controller.signal.aborted) setResolving(false);
    }
  };

  const days = useMemo(() => {
    if (!summary) return [];
    const finalDay = summary.throughDate;
    const start = range === 'all' ? summary.startDate : range === 'custom' ? customFrom :
      addDays(finalDay, -(range === '7d' ? 6 : range === '30d' ? 29 : 89));
    const end = range === 'custom' ? customTo : finalDay;
    if (end < start) return [];
    return summary.days.filter((day) => day.date >= start && day.date <= end);
  }, [summary, range, customFrom, customTo]);
  const buckets = useMemo(() => bucketize(days, period, metric), [days, period, metric]);
  const series = useMemo(() => (
    (dimension === 'chain' ? CHAINS.map((c) => c.key) : metric === 'eth' ? ['bounties', 'funding', 'accepted'] as ActionGroup[] : VISIBLE_ACTION_GROUPS)
      .filter((key) => active.includes(key))
  ), [dimension, metric, active]);
  const palette: Record<string, string> = dimension === 'chain' ? CHAIN_COLORS : ACTION_COLORS;
  const counts = days.map((day) => series.reduce((sum, key) =>
    sum + (metric === 'eth' ? (key === 'ethereum' || key === 'arbitrum' || key === 'base' ? day.eth[key] : day.eth.by[key]) :
      (key === 'ethereum' || key === 'arbitrum' || key === 'base' ? day[key] : day.by[key])), 0));
  const total = counts.reduce((sum, value) => sum + value, 0);
  const peak = counts.length ? Math.max(...counts) : 0;
  const average = counts.length ? total / counts.length : 0;

  // Avoid loading all historical tx hashes just to draw a chart. Drilldowns are
  // fetched only when a user clicks a bar or date table row.
  useEffect(() => {
    moreRequest.current?.abort();
    if (!selected) { setDetail([]); setDetailLoading(false); setHasMore(false); return; }
    const controller = new AbortController();
    detailRequest.current = controller;
    setDetailLoading(true);
    setDetail([]);
    setDetailTotal(0);
    setDetailOffset(0);
    setDetailError('');
    setHasMore(false);
    const q = new URLSearchParams({ from: selected.start, to: selected.end, offset: '0' });
    fetch(filteredUrl(q, walletFilter, true), { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error('Could not load transaction details');
        return res.json() as Promise<DetailResponse>;
      })
      .then((data) => { if (!controller.signal.aborted) { setDetail(data.items); setDetailTotal(data.total); setHasMore(data.hasMore); setDetailOffset(data.items.length); } })
      .catch((err: Error) => { if (!controller.signal.aborted && err.name !== 'AbortError') setDetailError(err.message); })
      .finally(() => { if (!controller.signal.aborted) setDetailLoading(false); });
    return () => { controller.abort(); moreRequest.current?.abort(); };
  }, [selected, walletFilter]);

  const more = async () => {
    if (!selected || !hasMore || detailLoading) return;
    const controller = new AbortController();
    moreRequest.current?.abort();
    moreRequest.current = controller;
    setDetailLoading(true);
    try {
      const q = new URLSearchParams({ from: selected.start, to: selected.end, offset: String(detailOffset) });
      const response = await fetch(filteredUrl(q, walletFilter, true), { signal: controller.signal });
      if (!response.ok) throw new Error('Could not load more transactions');
      const data = (await response.json()) as DetailResponse;
      if (controller.signal.aborted) return;
      setDetail((old) => [...old, ...data.items]);
      setDetailOffset((old) => old + data.items.length);
      setHasMore(data.hasMore);
    } catch (err) { if (!controller.signal.aborted) setDetailError(err instanceof Error ? err.message : 'Unable to load transactions'); }
    finally { if (!controller.signal.aborted) setDetailLoading(false); }
  };
  const csv = () => {
    const header = ['date_utc', 'ethereum', 'arbitrum', 'base', 'total', ...ACTION_GROUPS].map((h) => metric === 'eth' && h !== 'date_utc' ? `${h}_eth` : h);
    const body = days.map((d) => metric === 'eth' ? [d.date, d.eth.ethereum, d.eth.arbitrum, d.eth.base, d.eth.total, ...ACTION_GROUPS.map((key) => d.eth.by[key])].join(',') :
      [d.date, d.ethereum, d.arbitrum, d.base, d.total, ...ACTION_GROUPS.map((key) => d.by[key])].join(','));
    download(`poidh-${metric === 'eth' ? 'eth-volume' : 'analytics'}${walletFilter ? `-${walletFilter.scope}-${isWalletAddress(walletFilter.wallet) ? walletFilter.wallet : 'filtered'}` : ''}.csv`, [header.join(','), ...body].join('\r\n'), 'text/csv;charset=utf-8');
  };
  const exportJson = () => download('poidh-analytics.json', JSON.stringify({ source: summary?.source, metric, walletFilter, days }, null, 2), 'application/json');
  const selectBucket = (bucket: Bucket) => {
    // If the range starts mid-week or mid-quarter, drill down only into dates actually in range.
    const first = days[0]?.date || bucket.start;
    setSelected({ ...bucket, start: bucket.start < first ? first : bucket.start });
  };

  return <div className='min-h-screen pb-24 px-4 pt-10 text-white font-mono sm:px-8'>
    <main className='max-w-7xl mx-auto space-y-5'>
      <header className='mb-6 text-center space-y-2'>
        <h1 className='text-4xl sm:text-5xl'>poidh analytics 📊</h1>
        <p className='text-sm sm:text-base text-white/75'>indexed v3 transactions across ethereum, arbitrum, and base</p>
      </header>
      {error && <div role='alert' className={`${CARD} p-6 text-center`}>{error} — <button onClick={() => window.location.reload()} className='underline'>try again</button>{walletFilter && <> · <button type='button' onClick={clearWalletFilter} className='underline'>clear wallet filter</button></>}</div>}
      {loading && <div className={`${CARD} p-12 text-center animate-pulse`}>loading indexer activity…</div>}
      {summary && !loading && <>
        <section className='grid grid-cols-2 lg:grid-cols-4 gap-3' aria-label='Summary statistics'>
          {[
            [metric === 'eth' ? 'ETH volume' : 'transactions', formatMetric(total, metric)],
            ['daily average', formatMetric(average, metric)],
            ['peak day', formatMetric(peak, metric)],
            ['days in range', formatNumber(days.length)],
          ].map(([label, value]) => <div key={label} className={`${CARD} p-4 sm:p-5`}>
            <p className='text-xs text-white/65 mb-3'>{label}</p>
            <p className='text-2xl sm:text-3xl font-bold tracking-tight'>{value}</p>
          </div>)}
        </section>
        <section className={`${CARD} relative p-4 sm:p-6 space-y-5 ${filterOpen || downloadMenuOpen ? 'z-20' : ''}`}>
          <div ref={chartHeaderRef} className='relative flex items-center justify-between gap-2 sm:gap-3'>
            <h2 className='min-w-0 text-base min-[360px]:text-lg sm:text-xl font-semibold'>{metric === 'eth' ? 'ETH protocol volume' : 'transaction activity'}</h2>
            <div className='flex shrink-0 items-center gap-2'>
              {/* One export button on mobile; explicit formats on desktop. */}
              <div className='relative sm:hidden'>
                <button ref={downloadButtonRef} type='button' aria-label='Download analytics' aria-expanded={downloadMenuOpen} aria-controls={downloadMenuOpen ? 'analytics-download-menu' : undefined}
                  onClick={() => { closeFilter(); setDownloadMenuOpen((old) => !old); }}
                  className='inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/30 hover:bg-white/20'>
                  <svg width='18' height='18' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='1.8' strokeLinecap='round' strokeLinejoin='round' aria-hidden='true'><path d='M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4'/></svg>
                </button>
                {downloadMenuOpen && <div id='analytics-download-menu' className='absolute right-0 top-full z-30 mt-2 w-36 rounded-xl border border-white/25 bg-[#215887] dark:bg-[#112b45] p-1.5 shadow-xl'>
                  <button type='button' onClick={() => { csv(); setDownloadMenuOpen(false); downloadButtonRef.current?.focus(); }} className='block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-white/15'>↓ csv</button>
                  <button type='button' onClick={() => { exportJson(); setDownloadMenuOpen(false); downloadButtonRef.current?.focus(); }} className='block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-white/15'>↓ json</button>
                </div>}
              </div>
              <button ref={filterButtonRef} type='button' aria-label={walletFilter ? 'Wallet filter active' : 'Filter by wallet'} aria-expanded={filterOpen} aria-controls={filterOpen ? 'analytics-wallet-filter' : undefined}
                onClick={() => { setDownloadMenuOpen(false); if (filterOpen) closeFilter(); else { setFilterError(''); setFilterOpen(true); } }}
                className={`inline-flex h-9 w-9 sm:h-auto sm:w-auto items-center justify-center gap-2 rounded-full border sm:px-3 sm:py-1.5 text-sm transition-colors ${walletFilter ? 'bg-white text-[#173e66] border-white' : 'border-white/30 hover:bg-white/20'}`}>
                <svg width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='1.8' strokeLinecap='round' strokeLinejoin='round' aria-hidden='true'><path d='M4 5h16l-6 7v6l-4 2v-8z'/></svg>
                <span className='hidden sm:inline'>filter{walletFilter ? ' (1)' : ''}</span>
              </button>
              <button type='button' onClick={csv} className={`${BUTTON} hidden sm:inline-flex border-white/30 hover:bg-white/20`}>↓ csv</button>
              <button type='button' onClick={exportJson} className={`${BUTTON} hidden sm:inline-flex border-white/30 hover:bg-white/20`}>↓ json</button>
            </div>
            {filterOpen && <form id='analytics-wallet-filter' aria-label='Wallet filter' className='absolute right-0 top-full z-30 mt-2 w-full max-w-[340px] space-y-3 rounded-2xl border border-white/25 bg-[#215887] dark:bg-[#112b45] p-4 shadow-xl' onSubmit={(e) => { e.preventDefault(); void applyWalletFilter(); }}>
              <label className='block text-sm space-y-1'>
                <span>wallets or names</span>
                <input value={walletInput} onChange={(e) => { setWalletInput(e.target.value); setFilterError(''); }} disabled={resolving} maxLength={MAX_WALLET_PATTERN_LENGTH} autoComplete='off' autoCapitalize='none' spellCheck={false} placeholder='0x… | name.wei | *.wei' className='block w-full rounded-xl border border-white/30 bg-black/15 px-3 py-2 text-base sm:text-sm placeholder:text-white/50 focus:outline-none focus:ring-2 focus:ring-white/50'/>
              </label>
              <p className='text-xs text-white/65'>use | to combine wallets; *.wei or .wei matches cached .wei names. also supports .gwei, .eth and .degen.</p>
              <fieldset className='space-y-2 text-sm' disabled={resolving}>
                <legend className='text-xs text-white/65 mb-2'>show</legend>
                {(['wallet', 'bounties'] as const).map((scope) => <label key={scope} className={`flex items-center gap-2 rounded-xl border px-3 py-2 cursor-pointer ${walletScope === scope ? 'border-white/60 bg-white/10' : 'border-white/20'}`}>
                  <input type='radio' name='analytics-wallet-scope' className='shrink-0 accent-white' checked={walletScope === scope} onChange={() => setWalletScope(scope)}/>
                  <span>{scopeLabel(scope)}</span>
                </label>)}
              </fieldset>
              <p className='text-xs text-white/65'>Names and suffixes use cached poidh profiles, not the live name registry. Cached names may be outdated. Up to 20 terms.</p>
              {walletFilter && <p className='break-all text-xs text-white/65'>active filter: {walletFilter.wallet}</p>}
              {filterError && <p role='alert' className='text-xs text-red-200'>{filterError}</p>}
              <div className='flex justify-end gap-2'>
                <button type='button' onClick={() => { clearWalletFilter(); filterButtonRef.current?.focus(); }} className={`${BUTTON} border-white/30 hover:bg-white/15`}>clear</button>
                <button type='submit' disabled={!walletInput.trim() || resolving} className={`${BUTTON} bg-white text-[#173e66] border-white disabled:opacity-50`}>{resolving ? 'resolving…' : 'apply filter'}</button>
              </div>
            </form>}
          </div>
          {walletFilter && <div className='flex w-fit max-w-full items-center gap-2 rounded-full border border-white/25 bg-white/10 py-1 pl-3 pr-1 text-xs'>
            <span className='min-w-0 truncate' title={walletFilter.wallet}>{walletLabel ? `${walletLabel} · ` : ''}{displayWalletPattern(walletFilter.wallet)} · {walletFilter.scope === 'wallet' ? 'by wallet' : 'wallet’s bounties'}</span>
            <button type='button' onClick={clearWalletFilter} aria-label='Clear wallet filter' className='shrink-0 rounded-full px-2 py-1 hover:bg-white/15'>✕</button>
          </div>}
          <div className='flex flex-wrap items-center gap-2'>
            <div className='inline-flex rounded-full bg-black/15 p-1 gap-1' aria-label='Chart metric'>
              {(['transactions', 'eth'] as const).map((item) => <button key={item} onClick={() => { setMetric(item); setSelected(null); }} aria-pressed={metric === item}
                className={`rounded-full px-4 py-1.5 text-sm ${metric === item ? 'bg-white text-[#173e66]' : 'hover:bg-white/10'}`}>{item === 'eth' ? 'by ETH volume' : 'by transactions'}</button>)}
            </div>
          </div>
          <div className='flex flex-wrap gap-2 items-center'>
            {(['7d', '30d', '90d', 'all', 'custom'] as const).map((item) => <button key={item} onClick={() => { setRange(item); setSelected(null); }}
              aria-pressed={range === item} className={`${BUTTON} ${range === item ? 'bg-poidhRed border-poidhRed' : 'bg-black/10 border-white/25 hover:bg-white/15'}`}>{item === 'all' ? 'since jan 1' : item}</button>)}
          </div>
          {range === 'custom' && <div className='flex flex-wrap gap-3 items-center text-sm'>
            <label className='flex items-center gap-2'>from <input aria-label='From date' type='date' min='2026-01-01' max={summary.throughDate} value={customFrom} onChange={(e) => { setCustomFrom(e.target.value); setSelected(null); }} className='rounded-lg border border-white/30 bg-[#173e66] px-2 py-1'/></label>
            <label className='flex items-center gap-2'>to <input aria-label='To date' type='date' min='2026-01-01' max={summary.throughDate} value={customTo} onChange={(e) => { setCustomTo(e.target.value); setSelected(null); }} className='rounded-lg border border-white/30 bg-[#173e66] px-2 py-1'/></label>
          </div>}
          <div className='flex flex-wrap items-center justify-between gap-3 border-t border-white/15 pt-4'>
            <div className='inline-flex rounded-full bg-black/15 p-1 gap-0.5 sm:gap-1'>
              {(['day', 'week', 'quarter', 'cumulative'] as const).map((item) => <button key={item} onClick={() => { setPeriod(item); setSelected(null); }} aria-pressed={period === item}
                className={`rounded-full px-1 min-[360px]:px-2 sm:px-3 py-1.5 text-[11px] min-[360px]:text-xs sm:text-sm whitespace-nowrap ${period === item ? 'bg-white text-[#173e66]' : 'hover:bg-white/10'}`}>{item === 'day' ? 'daily' : item === 'week' ? 'weekly' : item === 'quarter' ? 'quarterly' : 'cumulative'}</button>)}
            </div>
            <div className='inline-flex rounded-full bg-black/15 p-1 gap-1'>
              {(['chain', 'action'] as const).map((item) => <button key={item} onClick={() => { setDimension(item); setSelected(null); }} aria-pressed={dimension === item}
                className={`rounded-full px-3 py-1.5 text-sm ${dimension === item ? 'bg-white text-[#173e66]' : 'hover:bg-white/10'}`}>by {item}</button>)}
            </div>
          </div>
          <div className='flex flex-wrap gap-2'>
            {(dimension === 'chain' ? CHAINS.map((chain) => ({ key: chain.key, label: chain.label })) : (metric === 'eth' ? VISIBLE_ACTION_GROUPS.filter((g) => g === 'bounties' || g === 'funding' || g === 'accepted') : VISIBLE_ACTION_GROUPS).map((group) => ({ key: group, label: group }))).map(({ key, label }) => {
              const on = active.includes(key);
              return <button key={key} onClick={() => setActive((old) => on ? old.filter((k) => k !== key) : [...old, key])}
                aria-pressed={on} className={`inline-flex items-center gap-2 rounded-full border border-white/25 px-3 py-1.5 text-xs ${on ? 'bg-white/10' : 'opacity-45'}`}>
                  <span aria-hidden='true' className='w-2.5 h-2.5 rounded-full' style={{ backgroundColor: palette[key] }}/>{label}
                </button>;
            })}
          </div>
          {walletFilter && metric === 'eth' && <p className='text-xs text-white/65'>ETH volume is gross protocol activity matching this filter, not wallet earnings or net cash flow.</p>}
          <MiniChart buckets={buckets} series={series} colors={palette} metric={metric} cumulative={period === 'cumulative'} dailyAverage={period === 'day'} onSelect={selectBucket} selected={selected}/>
          <div className='flex flex-wrap justify-between gap-2 text-xs text-white/65'>
            <span>{period === 'day' && <span className='text-[#fff4bd]'>- - 7-day moving average · </span>}click a bar, point, or table row for transactions in that period</span>
            <span>{walletFilter ? 'UTC dates · 5-min cache' : 'UTC dates · updated hourly'}</span>
          </div>
        </section>
        {selected && <section className={`${CARD} p-4 sm:p-6 space-y-4`} aria-label='Selected transactions'>
          <div className='flex items-center justify-between gap-2'>
            <div><h2 className='text-lg font-semibold'>transactions · {selected.start}{selected.end !== selected.start ? ` – ${selected.end}` : ''}</h2>
              <p className='text-xs text-white/65'>{formatNumber(detailTotal)} transactions on the selected date(s), {walletFilter ? 'matching wallet filter, across all chains and actions' : 'across all chains and actions'}</p></div>
            <button aria-label='Close transaction details' onClick={() => setSelected(null)} className={`${BUTTON} border-white/25`}>✕</button>
          </div>
          {detailError && <p role='alert' className='text-red-200'>{detailError}</p>}
          {!detail.length && detailLoading && <p className='text-white/70'>loading details…</p>}
          {!detail.length && !detailLoading && <p className='text-white/70'>no transactions found</p>}
          {!!detail.length && <div className='divide-y divide-white/15'>
            {detail.map((item) => <div key={`${item.chainId}:${item.tx}`} className='flex flex-col sm:flex-row gap-2 sm:items-center sm:justify-between py-3 text-sm'>
              <div className='min-w-0 space-y-1'><div className='flex items-center gap-2 text-xs text-white/65'>
                <span>{item.chain}</span><span>·</span><span>{item.action}</span><span>·</span>
                <time dateTime={new Date(item.timestamp * 1000).toISOString()}>{selected.start !== selected.end ? `${niceDate(new Date(item.timestamp * 1000).toISOString().slice(0, 10))} · ` : ''}{new Date(item.timestamp * 1000).toLocaleTimeString('en-US', { timeZone: 'UTC', hour: '2-digit', minute: '2-digit' })} UTC</time>
              </div><Link href={item.bountyUrl} className='underline decoration-white/30 underline-offset-4 hover:decoration-white break-words'>{item.title}</Link></div>
              <a href={item.explorerUrl} target='_blank' rel='noopener noreferrer' className='text-xs shrink-0 text-[#dce9ff] underline underline-offset-4'>{item.tx.slice(0, 10)}… ↗</a>
            </div>)}
          </div>}
          {hasMore && <button onClick={more} disabled={detailLoading} className={`${BUTTON} border-white/30 hover:bg-white/20 disabled:opacity-60`}>{detailLoading ? 'loading…' : 'load more transactions'}</button>}
        </section>}
        <section className={`${CARD} overflow-hidden`}>
          <div className='flex justify-between items-center gap-2 p-4 sm:p-6 border-b border-white/20'>
            <h2 className='text-lg font-semibold'>{metric === 'eth' ? 'daily ETH volume' : 'daily totals'}</h2>
            <p className='text-xs text-white/65'>{metric === 'eth' ? 'values in ETH · click for transaction links' : 'select a row to inspect transactions'}</p>
          </div>
          <div className='max-h-[440px] overflow-auto'>
            <table className='w-full text-xs sm:text-sm text-left tabular-nums'>
              <thead className='sticky top-0 bg-[#215887] dark:bg-[#112b45]'><tr>
                <th scope='col' className='p-3'>date (utc)</th><th className='p-3 text-right'>ethereum</th>
                <th className='p-3 text-right'>arbitrum</th><th className='p-3 text-right'>base</th><th className='p-3 text-right'>total</th>
              </tr></thead>
              <tbody>{[...days].reverse().map((row) => <tr key={row.date} tabIndex={0} role='button' aria-label={`Show ${row.date} transactions`}
                onClick={() => selectBucket(toBucket(row, metric))}
                onKeyDown={(e) => { if (e.key === 'Enter') selectBucket(toBucket(row, metric)); }}
                className='cursor-pointer border-t border-white/10 hover:bg-white/15 focus:bg-white/15'>
                <td className='p-3 whitespace-nowrap'>{row.date}</td><td className='p-3 text-right'>{metric === 'eth' ? formatEth(row.eth.ethereum) : formatNumber(row.ethereum)}</td><td className='p-3 text-right'>{metric === 'eth' ? formatEth(row.eth.arbitrum) : formatNumber(row.arbitrum)}</td><td className='p-3 text-right'>{metric === 'eth' ? formatEth(row.eth.base) : formatNumber(row.base)}</td>
                <td className='p-3 text-right font-semibold'>{metric === 'eth' ? formatEth(row.eth.total) : formatNumber(row.total)}</td>
              </tr>)}</tbody>
            </table>
          </div>
        </section>
        <footer className='pb-4 space-y-3 text-xs leading-relaxed text-white/65'>
          <div className='space-y-1.5'>
            <p>Data is based on indexed activity from the live poidh v3 contracts on Ethereum Mainnet, Arbitrum, and Base:</p>
            <div className='flex flex-wrap gap-x-5 gap-y-1'>
              <a href='https://etherscan.io/address/0xe731dfadbff20542e10d09d26fc71445c70d4232' target='_blank' rel='noopener noreferrer' className='underline underline-offset-4 hover:text-white'>Ethereum Mainnet ↗</a>
              <a href='https://arbiscan.io/address/0x5555fa783936c260f77385b4e153b9725fef1719' target='_blank' rel='noopener noreferrer' className='underline underline-offset-4 hover:text-white'>Arbitrum ↗</a>
              <a href='https://basescan.org/address/0x5555fa783936c260f77385b4e153b9725fef1719' target='_blank' rel='noopener noreferrer' className='underline underline-offset-4 hover:text-white'>Base ↗</a>
            </div>
            <p>
              Excludes bounties on Degen v3 (retired) and the older poidh v2 and v1 contracts. For protocol history and contract information, visit the{' '}
              <a href='https://docs.poidh.xyz/developers/building-on-poidh.html' target='_blank' rel='noopener noreferrer' className='underline underline-offset-4 hover:text-white'>poidh developer documentation ↗</a>.
            </p>
          </div>
          <p>
            Source: poidh&apos;s indexer-backed PostgreSQL database. Counts unique transaction hashes per chain on v3 bounties, starting January 1, 2026.
            Events within a single transaction count once. Smart-wallet transactions are included; transfers or withdrawals not indexed against a bounty are not included.
            ETH volume measures gross protocol activity, including initial bounty funding, subsequent contributions and completed bounty settlements before fees.
            Initial deposits are reconstructed from indexed bounty balances and funding/withdrawal events. Refunds do not count as additional volume.
            {walletFilter ? 'The first matching indexed event determines the transaction count action category. Wallet activity uses the indexed event address, not necessarily the transaction sender. Recent activity may lag chain state.' : 'The first indexed event determines the transaction count action category. Summary refreshes hourly, and recent activity may lag chain state.'}
            Last generated: {new Date(summary.generatedAt).toLocaleString()}.
          </p>
          <p>
            based on the original dashboard from{' '}
            <a href='https://github.com/swiftbotlab/poidh-daily-txs' target='_blank' rel='noopener noreferrer' className='underline underline-offset-4 hover:text-white'>Swift Bot Labs</a>
          </p>
        </footer>
      </>}
    </main>
    <Navbar type='bounty'/>
  </div>;
}
