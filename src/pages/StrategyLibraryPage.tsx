import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Filter,
  Layers,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  OPTIONS_STRATEGY_CATALOG,
  STRATEGY_CATEGORY_META,
  type StrategyCategory,
  type StrategyCatalogItem,
  type StrategyRiskProfile,
} from '../lib/optionsStrategyCatalog';
import { PayoffDiagram } from '../components/optionsLab/PayoffDiagram';
import { adaptCatalogLegsToPayoff } from '../components/optionsLab/legAdapter';

export interface StrategyLibraryPageProps {
  onSelectStrategy: (
    strategyId: StrategyCatalogItem['id'],
    preferredAsset?: 'BTC' | 'XAUT' | 'ETH',
    preferredExpiry?: number
  ) => void;
  onOpenInBuilder?: (
    strategyId: StrategyCatalogItem['id'],
    preferredAsset?: 'BTC' | 'XAUT' | 'ETH'
  ) => void;
}

const CATEGORY_FILTERS: Array<{ id: StrategyCategory | 'all'; label: string }> = [
  { id: 'all', label: 'All (27)' },
  { id: 'income', label: 'Income / VRP' },
  { id: 'neutral', label: 'Neutral' },
  { id: 'directional', label: 'Directional' },
  { id: 'volatility', label: 'Volatility' },
  { id: 'hedge', label: 'Hedge' },
  { id: 'perp', label: 'Perp' },
];

const RISK_FILTERS: Array<{ id: StrategyRiskProfile | 'all'; label: string }> = [
  { id: 'all', label: 'Any Risk' },
  { id: 'defined', label: 'Defined Risk' },
  { id: 'capped_one_side', label: 'Capped 1-Side' },
  { id: 'undefined', label: 'Undefined Risk' },
];

const REGIME_LABELS: Record<StrategyCatalogItem['regime'], string> = {
  low_iv: 'Low IV',
  high_iv: 'High IV',
  trending: 'Trending',
  range: 'Range-Bound',
  any: 'All Regimes',
};

const RISK_BADGE: Record<StrategyRiskProfile, { label: string; cls: string }> = {
  defined: {
    label: 'Defined',
    cls: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  },
  capped_one_side: {
    label: '1-Side Cap',
    cls: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
  },
  undefined: {
    label: 'Undefined',
    cls: 'border-rose-500/30 bg-rose-500/10 text-rose-300',
  },
};

export const StrategyLibraryPage: React.FC<StrategyLibraryPageProps> = ({
  onSelectStrategy,
  onOpenInBuilder,
}) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<StrategyCategory | 'all'>('all');
  const [risk, setRisk] = useState<StrategyRiskProfile | 'all'>('all');
  const [assetFilter, setAssetFilter] = useState<'all' | 'BTC' | 'XAUT' | 'winners'>('all');
  const [guideStrategy, setGuideStrategy] = useState<StrategyCatalogItem | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return OPTIONS_STRATEGY_CATALOG.filter((s) => {
      if (category !== 'all' && s.category !== category) return false;
      if (risk !== 'all' && s.riskProfile !== risk) return false;
      if (assetFilter === 'BTC' && !s.liveOnDelta.BTC) return false;
      if (assetFilter === 'XAUT' && !s.liveOnDelta.XAUT) return false;
      if (assetFilter === 'winners' && !s.phase1Winner) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.shortName.toLowerCase().includes(q) ||
        s.summary.toLowerCase().includes(q) ||
        s.famousOrigin.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        s.legs.some((l) => l.label.toLowerCase().includes(q))
      );
    });
  }, [query, category, risk, assetFilter]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="desk-card rounded-2xl p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-amber-400">
              <BookOpen className="h-3.5 w-3.5" />
              Institutional Strategy Library
            </div>
            <h1 className="mt-1 font-display text-2xl font-semibold tracking-tight text-white">
              {OPTIONS_STRATEGY_CATALOG.length} Options &amp; Volatility Strategies
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-slate-400">
              Every Delta Exchange India Phase 1 audited winner alongside classic index, gold, and
              crypto option structures. Click <span className="text-cyan-300">Live Backtest</span>{' '}
              on any card to run it directly on live Delta India data with custom quantity, dates,
              fees &amp; slippage.
            </p>
          </div>
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            <div className="rounded-xl border border-white/10 bg-[#0b0f17]/80 px-3 py-2 text-center">
              <div className="font-mono-num text-lg font-semibold text-white">
                {OPTIONS_STRATEGY_CATALOG.length}
              </div>
              <div className="text-[11px] text-slate-400">Strategies</div>
            </div>
            <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 px-3 py-2 text-center">
              <div className="font-mono-num text-lg font-semibold text-amber-300">
                {OPTIONS_STRATEGY_CATALOG.filter((s) => s.phase1Winner).length}
              </div>
              <div className="text-[11px] text-amber-200/70">Phase 1 Winners</div>
            </div>
            <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 px-3 py-2 text-center">
              <div className="font-mono-num text-lg font-semibold text-emerald-300">
                {OPTIONS_STRATEGY_CATALOG.filter((s) => s.liveOnDelta.XAUT).length}
              </div>
              <div className="text-[11px] text-emerald-200/70">Live on XAUT</div>
            </div>
          </div>
        </div>

        {/* Search & Filters */}
        <div className="mt-5 flex flex-col gap-3 border-t border-white/10 pt-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search strategies, origins (e.g. Tastylive, CBOE), or legs (e.g. 20Δ put)..."
                className="w-full rounded-xl border border-white/10 bg-[#090d14] py-2 pl-9 pr-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-500/50 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <Filter className="mr-1 h-3.5 w-3.5 text-slate-500" />
              {(
                [
                  { id: 'all', label: 'All Assets' },
                  { id: 'winners', label: 'Phase 1 Winners' },
                  { id: 'BTC', label: 'Live BTC' },
                  { id: 'XAUT', label: 'Live XAUT' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  onClick={() => setAssetFilter(f.id)}
                  className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                    assetFilter === f.id
                      ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200'
                      : 'border-white/10 bg-white/5 text-slate-400 hover:bg-white/10 hover:text-slate-200'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {CATEGORY_FILTERS.map((f) => (
                <button
                  key={f.id}
                  onClick={() => setCategory(f.id)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                    category === f.id
                      ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                      : 'border-white/10 bg-transparent text-slate-400 hover:bg-white/5 hover:text-slate-200'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {RISK_FILTERS.map((f) => (
                <button
                  key={f.id}
                  onClick={() => setRisk(f.id)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                    risk === f.id
                      ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                      : 'border-white/10 bg-transparent text-slate-400 hover:bg-white/5 hover:text-slate-200'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Results count */}
      <div className="flex items-center justify-between px-1 text-xs text-slate-400">
        <span>
          Showing <span className="font-mono-num font-semibold text-white">{filtered.length}</span>{' '}
          of {OPTIONS_STRATEGY_CATALOG.length} strategies
        </span>
        {(query || category !== 'all' || risk !== 'all' || assetFilter !== 'all') && (
          <button
            onClick={() => {
              setQuery('');
              setCategory('all');
              setRisk('all');
              setAssetFilter('all');
            }}
            className="text-cyan-400 hover:text-cyan-300"
          >
            Reset filters
          </button>
        )}
      </div>

      {/* Strategy Grid */}
      {filtered.length === 0 ? (
        <div className="desk-card rounded-2xl p-12 text-center text-slate-400">
          No strategies match the current filters. Try clearing your search.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((s) => {
            const catMeta = STRATEGY_CATEGORY_META[s.category];
            const riskMeta = RISK_BADGE[s.riskProfile];
            const payoffLegs = adaptCatalogLegsToPayoff(s.legs);
            const btcBench = s.phase1Benchmark?.BTC;
            const xautBench = s.phase1Benchmark?.XAUT;

            return (
              <article
                key={s.id}
                className={`desk-card group flex flex-col rounded-2xl p-4 transition hover:border-cyan-400/35 ${
                  s.phase1Winner ? 'ring-1 ring-amber-500/20' : ''
                }`}
              >
                {/* Top badges */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide ${catMeta.colorClass}`}
                    >
                      {catMeta.label}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${riskMeta.cls}`}
                    >
                      {s.riskProfile === 'defined' ? (
                        <ShieldCheck className="h-3 w-3" />
                      ) : (
                        <ShieldAlert className="h-3 w-3" />
                      )}
                      {riskMeta.label}
                    </span>
                    <span className="rounded-md border border-white/10 bg-white/5 px-1.5 py-0.5 text-[10px] text-slate-300">
                      {REGIME_LABELS[s.regime]}
                    </span>
                  </div>

                  {s.phase1Winner && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                      <Award className="h-3 w-3" />
                      P1 Winner
                    </span>
                  )}
                </div>

                {/* Title & origin */}
                <div className="mt-2.5">
                  <h2 className="font-display text-base font-semibold text-white group-hover:text-cyan-200 transition">
                    {s.name}
                  </h2>
                  <p className="mt-0.5 text-[11px] text-slate-500">{s.famousOrigin}</p>
                </div>

                {/* Payoff diagram */}
                <div className="mt-3">
                  <PayoffDiagram legs={payoffLegs} height={92} compact label={s.name} />
                </div>

                {/* Summary & legs */}
                <p className="mt-3 text-xs leading-relaxed text-slate-300">{s.summary}</p>
                <div className="mt-2.5 flex flex-wrap gap-1">
                  {s.legs.map((leg, idx) => (
                    <span
                      key={idx}
                      className={`rounded border px-1.5 py-0.5 font-mono-num text-[10px] ${
                        leg.side === 'short'
                          ? 'border-rose-500/25 bg-rose-500/10 text-rose-300'
                          : 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300'
                      }`}
                    >
                      {leg.side === 'short' ? '-' : '+'}
                      {leg.qty} {leg.label}
                    </span>
                  ))}
                </div>

                {/* Phase 1 Benchmark Strip */}
                {(btcBench || xautBench) && (
                  <div className="mt-3 space-y-1.5 rounded-xl border border-white/10 bg-[#090d14]/80 p-2.5">
                    <div className="flex items-center gap-1 text-[10px] font-medium uppercase tracking-wide text-slate-400">
                      <Sparkles className="h-3 w-3 text-amber-400" />
                      Phase 1 Audited Benchmark
                    </div>
                    {btcBench && (
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-medium text-amber-300">
                          BTC · {btcBench.expiry}
                        </span>
                        <span className="font-mono-num text-slate-200">
                          <span
                            className={
                              btcBench.netReturnPct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                            }
                          >
                            {btcBench.netReturnPct >= 0 ? '+' : ''}
                            {btcBench.netReturnPct.toFixed(1)}%
                          </span>
                          <span className="mx-1.5 text-slate-600">|</span>
                          <span className="text-rose-300">
                            DD {btcBench.maxDrawdownPct.toFixed(1)}%
                          </span>
                          <span className="mx-1.5 text-slate-600">|</span>
                          <span className="text-cyan-300">Sh {btcBench.sharpe.toFixed(2)}</span>
                        </span>
                      </div>
                    )}
                    {xautBench && (
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-medium text-[#e5b84b]">
                          XAUT · {xautBench.expiry}
                          {!xautBench.liveToday && (
                            <span className="ml-1 text-[9px] text-slate-500">(TH.)</span>
                          )}
                        </span>
                        <span className="font-mono-num text-slate-200">
                          <span
                            className={
                              xautBench.netReturnPct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                            }
                          >
                            {xautBench.netReturnPct >= 0 ? '+' : ''}
                            {xautBench.netReturnPct.toFixed(1)}%
                          </span>
                          <span className="mx-1.5 text-slate-600">|</span>
                          <span className="text-rose-300">
                            DD {xautBench.maxDrawdownPct.toFixed(2)}%
                          </span>
                          <span className="mx-1.5 text-slate-600">|</span>
                          <span className="text-cyan-300">Sh {xautBench.sharpe.toFixed(2)}</span>
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {/* TP / SL Quick Lines */}
                <div className="mt-3 space-y-1.5">
                  <div className="flex items-start gap-1.5 rounded-lg border border-emerald-500/20 bg-emerald-500/[0.06] px-2.5 py-1.5 text-[11px] leading-snug text-emerald-200/95">
                    <Target className="mt-0.5 h-3 w-3 shrink-0 text-emerald-400" />
                    <span className="line-clamp-2">
                      <span className="font-semibold text-emerald-300">TP: </span>
                      {s.takeProfitRule}
                    </span>
                  </div>
                  <div className="flex items-start gap-1.5 rounded-lg border border-rose-500/20 bg-rose-500/[0.06] px-2.5 py-1.5 text-[11px] leading-snug text-rose-200/95">
                    <ShieldAlert className="mt-0.5 h-3 w-3 shrink-0 text-rose-400" />
                    <span className="line-clamp-2">
                      <span className="font-semibold text-rose-300">SL: </span>
                      {s.stopLossRule}
                    </span>
                  </div>
                </div>

                {/* When to use / Risk note */}
                <div className="mt-2.5 space-y-1 text-[11px] text-slate-400">
                  <div>
                    <span className="font-medium text-slate-300">Best when:</span> {s.whenToUse}
                  </div>
                </div>

                {/* Footer: Live compatibility + Guide & Backtest CTAs */}
                <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3 mt-4">
                  <div className="flex items-center gap-1.5 text-[10px]">
                    <span
                      className={`rounded px-1.5 py-0.5 font-medium ${
                        s.liveOnDelta.BTC
                          ? 'bg-amber-500/15 text-amber-300'
                          : 'bg-white/5 text-slate-500 line-through'
                      }`}
                    >
                      BTC
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 font-medium ${
                        s.liveOnDelta.XAUT
                          ? 'bg-[#e5b84b]/15 text-[#e5b84b]'
                          : 'bg-white/5 text-slate-500'
                      }`}
                      title={
                        s.liveOnDelta.XAUT
                          ? 'Live on Delta India (1DTE/2DTE daily)'
                          : 'Theoretical expiry on XAUT (not listed yet)'
                      }
                    >
                      XAUT{s.liveOnDelta.XAUT ? '' : '*'}
                    </span>
                    <span className="hidden text-slate-500 sm:inline">
                      <TrendingUp className="mr-0.5 inline h-3 w-3" />
                      {s.preferredExpiry}D
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      onClick={() => setGuideStrategy(s)}
                      className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/5 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 transition hover:bg-white/10 hover:text-white"
                    >
                      <BookOpen className="h-3 w-3" />
                      Full Guide
                    </button>
                    {onOpenInBuilder && s.category !== 'perp' && s.id !== 'buy_and_hold' && (
                      <button
                        onClick={() => onOpenInBuilder(s.id, s.preferredAsset)}
                        className="inline-flex items-center gap-1 rounded-xl border border-sky-400/40 bg-sky-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-sky-200 transition hover:bg-sky-500/25 hover:text-white"
                      >
                        <Layers className="h-3 w-3" />
                        Builder
                      </button>
                    )}
                    <button
                      onClick={() => onSelectStrategy(s.id, s.preferredAsset, s.preferredExpiry)}
                      className="inline-flex items-center gap-1 rounded-xl border border-cyan-400/40 bg-cyan-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-cyan-200 transition hover:bg-cyan-500/25 hover:text-white"
                    >
                      Backtest
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Full Strategy Guide Modal */}
      {guideStrategy && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setGuideStrategy(null)}
        >
          <div
            className="desk-card max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-white/15 bg-[#0b1018] p-5 shadow-2xl sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`rounded-md border px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide ${
                      STRATEGY_CATEGORY_META[guideStrategy.category].colorClass
                    }`}
                  >
                    {STRATEGY_CATEGORY_META[guideStrategy.category].label}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${
                      RISK_BADGE[guideStrategy.riskProfile].cls
                    }`}
                  >
                    {RISK_BADGE[guideStrategy.riskProfile].label}
                  </span>
                  <span className="rounded-md border border-white/10 bg-white/5 px-1.5 py-0.5 text-[10px] text-slate-300">
                    {REGIME_LABELS[guideStrategy.regime]}
                  </span>
                  {guideStrategy.phase1Winner && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                      <Award className="h-3 w-3" />
                      Phase 1 Winner
                    </span>
                  )}
                </div>
                <h2 className="mt-2 font-display text-xl font-semibold text-white">
                  {guideStrategy.name}
                </h2>
                <p className="text-xs text-slate-500">{guideStrategy.famousOrigin}</p>
              </div>
              <button
                onClick={() => setGuideStrategy(null)}
                className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
                aria-label="Close guide"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Description + Payoff */}
            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-12">
              <div className="space-y-3 md:col-span-7">
                <div>
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    What It Is &amp; Why It Works
                  </h3>
                  <p className="mt-1 text-sm leading-relaxed text-slate-200">
                    {guideStrategy.fullDescription}
                  </p>
                </div>
                <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/[0.05] p-3">
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
                    Entry Rule
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-200">
                    {guideStrategy.entryRule}
                  </p>
                </div>
              </div>
              <div className="md:col-span-5">
                <PayoffDiagram
                  legs={adaptCatalogLegsToPayoff(guideStrategy.legs)}
                  height={130}
                  label={guideStrategy.name}
                />
                <div className="mt-2 flex flex-wrap gap-1">
                  {guideStrategy.legs.map((leg, idx) => (
                    <span
                      key={idx}
                      className={`rounded border px-1.5 py-0.5 font-mono-num text-[10px] ${
                        leg.side === 'short'
                          ? 'border-rose-500/25 bg-rose-500/10 text-rose-300'
                          : 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300'
                      }`}
                    >
                      {leg.side === 'short' ? '-' : '+'}
                      {leg.qty} {leg.label}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Step-by-Step How It Works */}
            <div className="mt-4">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-amber-400">
                How It Works — Step by Step
              </h3>
              <ol className="mt-2 space-y-2">
                {guideStrategy.howItWorks.map((step, i) => (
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

            {/* TP & SL Highlighted Boxes */}
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/[0.07] p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" />
                  Take Profit (TP) Rule
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-emerald-100/90">
                  {guideStrategy.takeProfitRule}
                </p>
              </div>
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/[0.07] p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-rose-300">
                  <ShieldAlert className="h-4 w-4" />
                  Stop Loss (SL) Rule
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-rose-100/90">
                  {guideStrategy.stopLossRule}
                </p>
              </div>
            </div>

            {/* When to use & Risk notes */}
            <div className="mt-4 grid grid-cols-1 gap-3 rounded-xl border border-white/10 bg-white/[0.02] p-3 text-xs text-slate-300 sm:grid-cols-2">
              <div>
                <span className="font-semibold text-white">Best Market Regime: </span>
                {guideStrategy.whenToUse}
              </div>
              <div>
                <span className="font-semibold text-rose-300">Key Risk: </span>
                {guideStrategy.riskNotes}
              </div>
            </div>

            {/* Modal Footer */}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-4">
              <button
                onClick={() => setGuideStrategy(null)}
                className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-white/10"
              >
                Close
              </button>
              <div className="flex flex-wrap items-center gap-2">
                {onOpenInBuilder &&
                  guideStrategy.category !== 'perp' &&
                  guideStrategy.id !== 'buy_and_hold' && (
                    <button
                      onClick={() => {
                        const g = guideStrategy;
                        setGuideStrategy(null);
                        onOpenInBuilder(g.id, g.preferredAsset);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/50 bg-sky-500/20 px-4 py-2 text-xs font-semibold text-sky-200 transition hover:bg-sky-500/30 hover:text-white"
                    >
                      <Layers className="h-3.5 w-3.5" />
                      Open in Strategy Builder
                    </button>
                  )}
                <button
                  onClick={() => {
                    const g = guideStrategy;
                    setGuideStrategy(null);
                    onSelectStrategy(g.id, g.preferredAsset, g.preferredExpiry);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/50 bg-cyan-500/20 px-4 py-2 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/30 hover:text-white"
                >
                  Live Backtest {guideStrategy.shortName} on {guideStrategy.preferredAsset}
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
