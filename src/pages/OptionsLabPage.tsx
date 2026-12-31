import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  BookOpen,
  Calendar,
  CheckCircle2,
  FlaskConical,
  ListChecks,
  Play,
  RefreshCw,
  ShieldAlert,
  SlidersHorizontal,
  Trophy,
} from 'lucide-react';
import {
  fetchLiveOptionsData,
  getCachedSnapshot,
  type LabAsset,
  type LabResolution,
  type LiveOptionsSnapshot,
} from '../lib/optionsLabData';
import {
  runLeaderboard,
  runOptionsBacktest,
  type BacktestParams,
  type BacktestResult,
  type DaysFilter,
  type ExpiryDte,
  type FeeTier,
  type LeaderboardRow,
} from '../lib/optionsLabEngine';
import {
  OPTIONS_STRATEGY_CATALOG,
  STRATEGY_BY_ID,
  STRATEGY_CATEGORY_META,
  type StrategyCategory,
  type StrategyId,
} from '../lib/optionsStrategyCatalog';
import { PnlBreakdownCards } from '../components/optionsLab/PnlBreakdownCards';
import { EquityDrawdownChart } from '../components/optionsLab/EquityDrawdownChart';
import { LeaderboardTable } from '../components/optionsLab/LeaderboardTable';
import { TradeLogTable } from '../components/optionsLab/TradeLogTable';
import { PayoffDiagram } from '../components/optionsLab/PayoffDiagram';
import { adaptCatalogLegsToPayoff } from '../components/optionsLab/legAdapter';

export interface OptionsLabPreset {
  strategyId: StrategyId;
  asset?: LabAsset;
  expiryDte?: ExpiryDte;
  /** Incrementing key so clicking the same strategy twice still triggers reload */
  nonce?: number;
}

export interface OptionsLabPageProps {
  initialPreset?: OptionsLabPreset | null;
  onOpenLibrary?: () => void;
}

const EXPIRY_OPTIONS: ExpiryDte[] = [1, 2, 3, 7, 14, 30];
const DAY_PRESETS: Array<{ id: DaysFilter; label: string }> = [
  { id: 7, label: '7D' },
  { id: 14, label: '14D' },
  { id: 30, label: '30D' },
  { id: 60, label: '60D' },
  { id: 90, label: '90D' },
  { id: 180, label: '180D' },
  { id: 365, label: '1Y' },
  { id: 'all', label: 'ALL' },
];
const QTY_PRESETS = [10, 50, 100, 250, 500, 1000];
const SLIP_PRESETS = [0, 0.5, 1, 1.5, 2, 3];

export const OptionsLabPage: React.FC<OptionsLabPageProps> = ({
  initialPreset,
  onOpenLibrary,
}) => {
  const [asset, setAsset] = useState<LabAsset>(initialPreset?.asset ?? 'BTC');
  const [resolution, setResolution] = useState<LabResolution>('1d');
  const [strategyId, setStrategyId] = useState<StrategyId>(
    initialPreset?.strategyId ?? 'short_strangle_dh'
  );
  const [expiryDte, setExpiryDte] = useState<ExpiryDte>(initialPreset?.expiryDte ?? 3);
  const [daysFilter, setDaysFilter] = useState<DaysFilter>(365);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [qtyContracts, setQtyContracts] = useState<number>(100);
  const [initialCapitalUsd, setInitialCapitalUsd] = useState<number>(10000);
  const [feeTier, setFeeTier] = useState<FeeTier>(0.0001);
  const [includeGst, setIncludeGst] = useState(true);
  const [slippageMultiplier, setSlippageMultiplier] = useState<number>(1);
  const [minIvRvFilter, setMinIvRvFilter] = useState<string>('');
  const [maxLossStopMultiple, setMaxLossStopMultiple] = useState<string>('');

  const [snapshot, setSnapshot] = useState<LiveOptionsSnapshot | null>(
    () => getCachedSnapshot(initialPreset?.asset ?? 'BTC', '1d') ?? null
  );
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);

  const [result, setResult] = useState<BacktestResult | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardRow[] | null>(null);
  const [activeTab, setActiveTab] = useState<'equity' | 'leaderboard' | 'trades'>('equity');

  const abortRef = useRef<AbortController | null>(null);

  // Sync preset when user jumps from Strategy Library
  useEffect(() => {
    if (!initialPreset) return;
    setStrategyId(initialPreset.strategyId);
    if (initialPreset.asset) setAsset(initialPreset.asset);
    if (initialPreset.expiryDte) setExpiryDte(initialPreset.expiryDte);
    setActiveTab('equity');
  }, [initialPreset]);

  const loadData = useCallback(
    async (targetAsset: LabAsset, targetRes: LabResolution, force = false) => {
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      setLoadingData(true);
      setDataError(null);
      try {
        const snap = await fetchLiveOptionsData(targetAsset, targetRes, force, ctrl.signal);
        setSnapshot(snap);
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setDataError(err instanceof Error ? err.message : 'Failed to fetch live Delta India data');
        }
      } finally {
        setLoadingData(false);
      }
    },
    []
  );

  // Auto-load on mount and whenever asset/resolution changes
  useEffect(() => {
    void loadData(asset, resolution, false);
    return () => abortRef.current?.abort();
  }, [asset, resolution, loadData]);

  const currentParams: BacktestParams = useMemo(
    () => ({
      strategyId,
      expiryDte,
      qtyContracts: Math.max(1, Math.floor(qtyContracts || 1)),
      initialCapitalUsd: Math.max(100, initialCapitalUsd || 10000),
      feeTier,
      includeGst,
      slippageMultiplier,
      daysFilter,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      minIvRvFilter: minIvRvFilter ? parseFloat(minIvRvFilter) : undefined,
      maxLossStopMultiple: maxLossStopMultiple ? parseFloat(maxLossStopMultiple) : null,
    }),
    [
      strategyId,
      expiryDte,
      qtyContracts,
      initialCapitalUsd,
      feeTier,
      includeGst,
      slippageMultiplier,
      daysFilter,
      startDate,
      endDate,
      minIvRvFilter,
      maxLossStopMultiple,
    ]
  );

  // Auto-run active strategy whenever snapshot or parameters change
  useEffect(() => {
    if (!snapshot) return;
    try {
      const res = runOptionsBacktest(snapshot, currentParams);
      setResult(res);
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Backtest execution error');
    }
  }, [snapshot, currentParams]);

  const handleRunBacktest = () => {
    if (!snapshot) {
      void loadData(asset, resolution, true);
      return;
    }
    const res = runOptionsBacktest(snapshot, currentParams);
    setResult(res);
  };

  const handleCompareAll = () => {
    if (!snapshot) return;
    const rows = runLeaderboard(snapshot, currentParams);
    setLeaderboard(rows);
    setActiveTab('leaderboard');
  };

  const selectedMeta = STRATEGY_BY_ID[strategyId];
  const isTheoreticalXaut = asset === 'XAUT' && expiryDte > 2;

  // Group strategies for dropdown
  const groupedStrategies = useMemo(() => {
    const map = new Map<StrategyCategory, typeof OPTIONS_STRATEGY_CATALOG>();
    for (const s of OPTIONS_STRATEGY_CATALOG) {
      const arr = map.get(s.category) ?? [];
      arr.push(s);
      map.set(s.category, arr);
    }
    return Array.from(map.entries());
  }, []);

  const assetAccent =
    asset === 'BTC'
      ? 'border-amber-500/30 text-amber-300 bg-amber-500/10'
      : asset === 'ETH'
      ? 'border-indigo-500/30 text-indigo-300 bg-indigo-500/10'
      : 'border-[#e5b84b]/35 text-[#e5b84b] bg-[#e5b84b]/10';

  return (
    <div className="space-y-4">
      {/* Live Data Bar */}
      <div className="desk-card rounded-2xl p-4">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <FlaskConical className="h-5 w-5 text-cyan-400" />
              <h1 className="font-display text-xl font-semibold tracking-tight text-white">
                Options Lab
              </h1>
            </div>

            {/* Asset Pills */}
            <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-[#090d14] p-1">
              {(['BTC', 'XAUT', 'ETH'] as LabAsset[]).map((a) => (
                <button
                  key={a}
                  onClick={() => setAsset(a)}
                  className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                    asset === a
                      ? a === 'BTC'
                        ? 'bg-amber-500/20 text-amber-300'
                        : a === 'ETH'
                        ? 'bg-indigo-500/20 text-indigo-300'
                        : 'bg-[#e5b84b]/20 text-[#e5b84b]'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {a}
                </button>
              ))}
            </div>

            {/* Resolution Pills */}
            <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-[#090d14] p-1">
              {(['1d', '1h'] as LabResolution[]).map((r) => (
                <button
                  key={r}
                  onClick={() => setResolution(r)}
                  className={`rounded-lg px-2.5 py-1 font-mono-num text-[11px] font-medium transition ${
                    resolution === r
                      ? 'bg-cyan-500/20 text-cyan-200'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {r.toUpperCase()}
                </button>
              ))}
            </div>

            <button
              onClick={() => void loadData(asset, resolution, true)}
              disabled={loadingData}
              className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/25 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingData ? 'animate-spin' : ''}`} />
              {loadingData ? 'Fetching...' : 'Fetch Live Data'}
            </button>

            {onOpenLibrary && (
              <button
                onClick={onOpenLibrary}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-white/10 hover:text-white"
              >
                <BookOpen className="h-3.5 w-3.5" />
                Library (27)
              </button>
            )}
          </div>

          {/* Live Telemetry Chips */}
          {snapshot && (
            <div className="flex flex-wrap items-center gap-2 font-mono-num text-[11px]">
              <span className={`rounded-lg border px-2 py-1 font-semibold ${assetAccent}`}>
                Spot ${snapshot.liveSpot.toLocaleString('en-US', { maximumFractionDigits: 2 })}
              </span>
              <span className="rounded-lg border border-white/10 bg-[#090d14] px-2 py-1 text-slate-300">
                ATM IV <span className="text-cyan-300">{(snapshot.liveAtmIv * 100).toFixed(1)}%</span>
              </span>
              <span className="rounded-lg border border-white/10 bg-[#090d14] px-2 py-1 text-slate-300">
                Spread <span className="text-amber-300">{snapshot.liveMedianSpreadPct.toFixed(2)}%</span>
              </span>
              <span className="rounded-lg border border-white/10 bg-[#090d14] px-2 py-1 text-slate-400">
                {snapshot.candleCount} bars ({snapshot.dateRangeStart} → {snapshot.dateRangeEnd})
              </span>
              <span className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-2 py-1 text-emerald-300">
                {snapshot.dataSource.toUpperCase()} · {snapshot.liveExpiries.length} live exp
              </span>
            </div>
          )}
        </div>

        {dataError && (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
            {dataError}
          </div>
        )}
      </div>

      {/* Controls Workbench */}
      <div className="desk-card rounded-2xl p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
            <SlidersHorizontal className="h-3.5 w-3.5 text-cyan-400" />
            Strategy, Expiry, Quantity &amp; Delta India Fee Controls
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleRunBacktest}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3.5 py-1.5 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/25"
            >
              <Play className="h-3.5 w-3.5" />
              Run Backtest
            </button>
            <button
              onClick={handleCompareAll}
              disabled={!snapshot}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/15 px-3.5 py-1.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/25 disabled:opacity-50"
            >
              <Trophy className="h-3.5 w-3.5" />
              Compare All 27 Strategies
            </button>
          </div>
        </div>

        {/* Row 1: Strategy + Expiry + Days */}
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
          {/* Strategy */}
          <div className="lg:col-span-4">
            <label className="mb-1 block text-[11px] font-medium text-slate-400">
              Strategy (27 available)
            </label>
            <select
              value={strategyId}
              onChange={(e) => setStrategyId(e.target.value as StrategyId)}
              className="w-full rounded-xl border border-white/10 bg-[#090d14] px-3 py-2 text-xs font-medium text-slate-100 focus:border-cyan-500/50 focus:outline-none"
            >
              {groupedStrategies.map(([cat, list]) => (
                <optgroup key={cat} label={STRATEGY_CATEGORY_META[cat].label}>
                  {list.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} {s.phase1Winner ? '★' : ''}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>

          {/* Expiry */}
          <div className="lg:col-span-4">
            <label className="mb-1 flex items-center justify-between text-[11px] font-medium text-slate-400">
              <span>Expiry / DTE</span>
              {isTheoreticalXaut && (
                <span className="text-[10px] text-amber-400">
                  Theoretical on XAUT (live: 1D/2D)
                </span>
              )}
            </label>
            <div className="flex flex-wrap gap-1">
              {EXPIRY_OPTIONS.map((d) => {
                const isTheo = asset === 'XAUT' && d > 2;
                return (
                  <button
                    key={d}
                    onClick={() => setExpiryDte(d)}
                    className={`rounded-lg border px-2.5 py-1.5 font-mono-num text-xs font-medium transition ${
                      expiryDte === d
                        ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-200'
                        : 'border-white/10 bg-[#090d14] text-slate-400 hover:text-slate-200'
                    }`}
                    title={isTheo ? 'Theoretical expiry on XAUT' : 'Live expiry available'}
                  >
                    {d}D{isTheo ? '*' : ''}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Day Filter */}
          <div className="lg:col-span-4">
            <label className="mb-1 flex items-center gap-1 text-[11px] font-medium text-slate-400">
              <Calendar className="h-3 w-3" />
              Lookback Days
            </label>
            <div className="flex flex-wrap gap-1">
              {DAY_PRESETS.map((p) => (
                <button
                  key={String(p.id)}
                  onClick={() => {
                    setDaysFilter(p.id);
                    setStartDate('');
                    setEndDate('');
                  }}
                  className={`rounded-lg border px-2 py-1.5 font-mono-num text-[11px] font-medium transition ${
                    daysFilter === p.id && !startDate && !endDate
                      ? 'border-amber-400/50 bg-amber-500/20 text-amber-200'
                      : 'border-white/10 bg-[#090d14] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Row 2: Qty + Capital + Fee/GST/Slippage + Custom Dates */}
        <div className="grid grid-cols-1 gap-3 border-t border-white/10 pt-3 md:grid-cols-2 xl:grid-cols-12">
          {/* Qty */}
          <div className="xl:col-span-3">
            <label className="mb-1 block text-[11px] font-medium text-slate-400">
              Quantity (Contracts · {snapshot?.contractValue ?? 0.001} {asset}/lot)
            </label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={1}
                step={1}
                value={qtyContracts}
                onChange={(e) => setQtyContracts(Math.max(1, parseInt(e.target.value || '1', 10)))}
                className="w-24 rounded-lg border border-white/10 bg-[#090d14] px-2.5 py-1.5 font-mono-num text-xs text-white focus:border-cyan-500/50 focus:outline-none"
              />
              <div className="flex flex-wrap gap-1">
                {QTY_PRESETS.map((q) => (
                  <button
                    key={q}
                    onClick={() => setQtyContracts(q)}
                    className={`rounded border px-1.5 py-1 font-mono-num text-[10px] transition ${
                      qtyContracts === q
                        ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-200'
                        : 'border-white/10 bg-white/5 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Fee Tier + GST */}
          <div className="xl:col-span-3">
            <label className="mb-1 block text-[11px] font-medium text-slate-400">
              Delta India Fee Rule (3.5% prem cap)
            </label>
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { rate: 0.0001 as FeeTier, label: '0.01% Live' },
                  { rate: 0.0003 as FeeTier, label: '0.03% Std' },
                ] as const
              ).map((f) => (
                <button
                  key={f.rate}
                  onClick={() => setFeeTier(f.rate)}
                  className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition ${
                    feeTier === f.rate
                      ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                      : 'border-white/10 bg-[#090d14] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {f.label}
                </button>
              ))}
              <button
                onClick={() => setIncludeGst((v) => !v)}
                className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition ${
                  includeGst
                    ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                    : 'border-white/10 bg-[#090d14] text-slate-500'
                }`}
              >
                18% GST {includeGst ? 'ON' : 'OFF'}
              </button>
            </div>
          </div>

          {/* Slippage */}
          <div className="xl:col-span-3">
            <label className="mb-1 block text-[11px] font-medium text-slate-400">
              Slippage Multiplier (live spread ×)
            </label>
            <div className="flex flex-wrap gap-1">
              {SLIP_PRESETS.map((s) => (
                <button
                  key={s}
                  onClick={() => setSlippageMultiplier(s)}
                  className={`rounded-lg border px-2 py-1.5 font-mono-num text-[11px] font-medium transition ${
                    slippageMultiplier === s
                      ? 'border-orange-400/50 bg-orange-500/20 text-orange-200'
                      : 'border-white/10 bg-[#090d14] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {s}x
                </button>
              ))}
            </div>
          </div>

          {/* Capital + Custom Date */}
          <div className="xl:col-span-3">
            <label className="mb-1 block text-[11px] font-medium text-slate-400">
              Capital Base ($) · Optional Dates
            </label>
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                min={100}
                step={1000}
                value={initialCapitalUsd}
                onChange={(e) => setInitialCapitalUsd(Math.max(100, Number(e.target.value) || 10000))}
                className="w-24 rounded-lg border border-white/10 bg-[#090d14] px-2 py-1.5 font-mono-num text-xs text-white focus:border-cyan-500/50 focus:outline-none"
                title="Initial Capital USD"
              />
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-[108px] rounded-lg border border-white/10 bg-[#090d14] px-1.5 py-1.5 font-mono-num text-[10px] text-slate-200 focus:border-cyan-500/50 focus:outline-none"
                title="Custom Start Date"
              />
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-[108px] rounded-lg border border-white/10 bg-[#090d14] px-1.5 py-1.5 font-mono-num text-[10px] text-slate-200 focus:border-cyan-500/50 focus:outline-none"
                title="Custom End Date"
              />
            </div>
          </div>
        </div>

        {/* Optional Filters Strip */}
        <div className="flex flex-wrap items-center gap-4 border-t border-white/5 pt-2 text-[11px] text-slate-400">
          <label className="flex items-center gap-1.5">
            <span>Min IV/RV Gate:</span>
            <input
              type="number"
              step={0.05}
              min={0.5}
              max={2.5}
              placeholder="e.g. 1.05"
              value={minIvRvFilter}
              onChange={(e) => setMinIvRvFilter(e.target.value)}
              className="w-20 rounded border border-white/10 bg-[#090d14] px-2 py-1 font-mono-num text-[11px] text-slate-200 focus:border-cyan-500/50 focus:outline-none"
            />
          </label>
          <label className="flex items-center gap-1.5">
            <span>Custom SL Multiple (× credit):</span>
            <input
              type="number"
              step={0.5}
              min={0.5}
              max={10}
              placeholder="default"
              value={maxLossStopMultiple}
              onChange={(e) => setMaxLossStopMultiple(e.target.value)}
              className="w-20 rounded border border-white/10 bg-[#090d14] px-2 py-1 font-mono-num text-[11px] text-slate-200 focus:border-cyan-500/50 focus:outline-none"
            />
          </label>
          {result && (
            <span className="ml-auto font-mono-num text-[10px] text-slate-500">
              Computed in {result.runtimeMs.toFixed(1)} ms · Skipped {result.cyclesSkippedByFilter} cycles
            </span>
          )}
        </div>
      </div>

      {/* KPI Breakdown & Waterfall */}
      {result && <PnlBreakdownCards result={result} />}

      {/* Inner Lab Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-white/10 pb-2">
        {(
          [
            { id: 'equity', label: 'Equity & Stats', icon: BarChart3 },
            {
              id: 'leaderboard',
              label: `Leaderboard${leaderboard ? ` (${leaderboard.length})` : ''}`,
              icon: Trophy,
            },
            {
              id: 'trades',
              label: `Trade Log${result ? ` (${result.trades.length})` : ''}`,
              icon: ListChecks,
            },
          ] as const
        ).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => {
              if (id === 'leaderboard' && !leaderboard && snapshot) {
                setLeaderboard(runLeaderboard(snapshot, currentParams));
              }
              setActiveTab(id);
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
              activeTab === id
                ? 'border-cyan-400/45 bg-cyan-500/15 text-cyan-200'
                : 'border-transparent bg-white/5 text-slate-400 hover:bg-white/10 hover:text-slate-200'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {activeTab === 'equity' && result && (
        <div className="space-y-4">
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          <div className="xl:col-span-9">
            <EquityDrawdownChart
              points={result.equityCurve}
              initialCapital={result.initialCapitalUsd}
              title={`${selectedMeta.name} · ${asset} ${expiryDte}DTE · ${qtyContracts} lots`}
            />
          </div>

          <div className="space-y-4 xl:col-span-3">
            {/* Payoff Preview */}
            <div className="desk-card rounded-2xl p-4">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="font-display text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Expiry Payoff Profile
                </h3>
                <span className="text-[10px] text-slate-500">Spot = 100</span>
              </div>
              <PayoffDiagram
                legs={adaptCatalogLegsToPayoff(selectedMeta.legs)}
                height={120}
                label={selectedMeta.name}
              />
              <div className="mt-2.5 flex flex-wrap gap-1">
                {selectedMeta.legs.map((l, i) => (
                  <span
                    key={i}
                    className={`rounded border px-1.5 py-0.5 font-mono-num text-[10px] ${
                      l.side === 'short'
                        ? 'border-rose-500/25 bg-rose-500/10 text-rose-300'
                        : 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300'
                    }`}
                  >
                    {l.side === 'short' ? '-' : '+'}
                    {l.qty} {l.label}
                  </span>
                ))}
              </div>
            </div>

            {/* Strategy Quick Stats */}
            <div className="desk-card rounded-2xl p-4 text-xs">
              <div className="mb-2 flex items-center gap-1.5 font-semibold text-white">
                <Activity className="h-3.5 w-3.5 text-amber-400" />
                {selectedMeta.shortName} Stats
              </div>
              <div className="space-y-1.5 font-mono-num text-[11px]">
                <div className="flex justify-between">
                  <span className="text-slate-400">Sortino</span>
                  <span className="text-slate-200">{result.sortino.toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Calmar</span>
                  <span className="text-slate-200">{result.calmar.toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Risk Profile</span>
                  <span className="font-sans text-slate-200">{selectedMeta.riskProfile}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Date Window</span>
                  <span className="text-slate-300">
                    {result.dateRangeStart} → {result.dateRangeEnd}
                  </span>
                </div>
              </div>
              <p className="mt-3 border-t border-white/10 pt-2 text-[11px] leading-relaxed text-slate-400">
                {selectedMeta.riskNotes}
              </p>
            </div>
          </div>
        </div>

        {/* Strategy Guide — How It Works, TP & SL */}
        <div className="desk-card rounded-2xl p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
            <div className="flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-amber-400" />
              <h3 className="font-display text-sm font-semibold text-white">
                Strategy Guide — How It Works, TP &amp; SL: {selectedMeta.name}
              </h3>
            </div>
            {maxLossStopMultiple ? (
              <span className="rounded-lg border border-amber-400/40 bg-amber-500/15 px-2.5 py-0.5 font-mono-num text-[11px] font-semibold text-amber-200">
                Custom SL Override Active: {maxLossStopMultiple}× credit
              </span>
            ) : (
              <span className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-0.5 text-[11px] text-slate-400">
                Using strategy default SL rule
              </span>
            )}
          </div>

          <div className="mt-3 grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-5">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Overview
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-200">
                  {selectedMeta.fullDescription}
                </p>
              </div>
              <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/[0.05] p-3">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-cyan-300">
                  Entry Rule
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-200">
                  {selectedMeta.entryRule}
                </p>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/[0.07] p-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Take Profit (TP)
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-emerald-100/90">
                    {selectedMeta.takeProfitRule}
                  </p>
                </div>
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/[0.07] p-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-rose-300">
                    <ShieldAlert className="h-3.5 w-3.5" />
                    Stop Loss (SL)
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-rose-100/90">
                    {selectedMeta.stopLossRule}
                  </p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-400">
                Step-by-Step Execution
              </div>
              <ol className="mt-2 space-y-2">
                {selectedMeta.howItWorks.map((step, i) => (
                  <li
                    key={i}
                    className="flex items-start gap-2.5 rounded-xl border border-white/5 bg-[#090d14]/80 px-3 py-2 text-xs leading-relaxed text-slate-200"
                  >
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-500/20 font-mono-num text-[10px] font-bold text-amber-300">
                      {i + 1}
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
        </div>
      )}

      {activeTab === 'leaderboard' && leaderboard && (
        <LeaderboardTable
          rows={leaderboard}
          selectedStrategyId={strategyId}
          onSelectRow={(id) => {
            setStrategyId(id);
            setActiveTab('equity');
          }}
        />
      )}

      {activeTab === 'trades' && result && (
        <TradeLogTable
          trades={result.trades}
          filenamePrefix={`${asset}_${strategyId}_${expiryDte}d_${qtyContracts}lots`}
        />
      )}
    </div>
  );
};
