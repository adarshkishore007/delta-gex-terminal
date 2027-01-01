import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Briefcase,
  CheckCircle2,
  Download,
  Layers,
  RefreshCw,
  ShoppingCart,
  Trash2,
  XCircle,
} from 'lucide-react';
import type { BuilderLeg } from '../lib/confluenceEngine';
import type { LiveOptionsTrade } from '../lib/optionsPredictions';
import type { FuturesTradeIdea, SmartMoneyAsset } from '../lib/smartMoneyEngine';
import {
  clearHubPositions,
  closeHubPosition,
  computeHubPortfolioStats,
  deleteHubPosition,
  exportHubPositionsCsv,
  fetchAllRecommendedTrades,
  loadHubPositions,
  placeFuturesPaperTrade,
  placeOptionsPaperTrade,
  refreshHubPositionsLive,
  type HubPosition,
  type HubTradeStatus,
  type RecommendedTradesBundle,
} from '../lib/tradeHubEngine';

export interface TradeHubPageProps {
  onOpenInBuilder?: (asset: SmartMoneyAsset, legs: BuilderLeg[]) => void;
}

type HubTab = 'recommended' | 'open' | 'history';

const QTY_PRESETS = [10, 50, 100, 250, 500];

const fmtUsd = (v: number, sign = false) =>
  `${v < 0 ? '-' : sign && v > 0 ? '+' : ''}$${Math.abs(v).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const fmtPx = (v: number) =>
  '$' +
  v.toLocaleString('en-US', {
    minimumFractionDigits: v >= 1000 ? 0 : 2,
    maximumFractionDigits: v >= 1000 ? 1 : 2,
  });

const STATUS_CLS: Record<HubTradeStatus, string> = {
  OPEN: 'border-cyan-500/35 bg-cyan-500/15 text-cyan-300',
  CLOSED: 'border-slate-500/35 bg-slate-500/15 text-slate-300',
  HIT_TP: 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300',
  HIT_SL: 'border-rose-500/35 bg-rose-500/15 text-rose-300',
  EXPIRED: 'border-amber-500/35 bg-amber-500/15 text-amber-300',
};

export const TradeHubPage: React.FC<TradeHubPageProps> = ({ onOpenInBuilder }) => {
  const [tab, setTab] = useState<HubTab>('recommended');
  const [defaultQty, setDefaultQty] = useState<number>(100);
  const [autoRefreshSec, setAutoRefreshSec] = useState<0 | 15 | 30 | 60>(0);

  const [assetFilter, setAssetFilter] = useState<'ALL' | SmartMoneyAsset>('ALL');
  const [kindFilter, setKindFilter] = useState<'ALL' | 'OPTIONS' | 'FUTURES'>('ALL');
  const [historyFilter, setHistoryFilter] = useState<'ALL' | Exclude<HubTradeStatus, 'OPEN'>>('ALL');

  const [bundle, setBundle] = useState<RecommendedTradesBundle | null>(null);
  const [positions, setPositions] = useState<HubPosition[]>(() => loadHubPositions());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  const flashToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3200);
  };

  const refreshAll = useCallback(async (qty: number) => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setLoading(true);
    setError(null);
    try {
      const [rec, updatedPos] = await Promise.all([
        fetchAllRecommendedTrades(['BTC', 'XAUT', 'ETH'], qty, ctrl.signal),
        refreshHubPositionsLive(loadHubPositions(), ctrl.signal),
      ]);
      setBundle(rec);
      setPositions(updatedPos);
      if (rec.errors.length > 0) {
        setError(`Partial feed warnings: ${rec.errors.join(' · ')}`);
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setError(err instanceof Error ? err.message : 'Failed to refresh Trade Hub');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshAll(defaultQty);
    return () => abortRef.current?.abort();
  }, [defaultQty, refreshAll]);

  useEffect(() => {
    if (autoRefreshSec === 0) return;
    const id = window.setInterval(() => {
      void refreshAll(defaultQty);
    }, autoRefreshSec * 1000);
    return () => window.clearInterval(id);
  }, [autoRefreshSec, defaultQty, refreshAll]);

  const stats = useMemo(() => computeHubPortfolioStats(positions), [positions]);
  const openPositions = useMemo(
    () => positions.filter((p) => p.status === 'OPEN'),
    [positions]
  );
  const closedPositions = useMemo(
    () =>
      positions.filter((p) => {
        if (p.status === 'OPEN') return false;
        if (historyFilter !== 'ALL' && p.status !== historyFilter) return false;
        return true;
      }),
    [positions, historyFilter]
  );

  const recOptions = useMemo(
    () =>
      (bundle?.options ?? []).filter((o) =>
        (assetFilter === 'ALL' || o.asset === assetFilter) &&
        (kindFilter === 'ALL' || kindFilter === 'OPTIONS')
      ),
    [bundle, assetFilter, kindFilter]
  );
  const recFutures = useMemo(
    () =>
      (bundle?.futures ?? []).filter((f) =>
        (assetFilter === 'ALL' || f.asset === assetFilter) &&
        (kindFilter === 'ALL' || kindFilter === 'FUTURES')
      ),
    [bundle, assetFilter, kindFilter]
  );

  const handlePlaceOptions = (asset: SmartMoneyAsset, trade: LiveOptionsTrade) => {
    const spot = bundle?.spots[asset] ?? 0;
    const pos = placeOptionsPaperTrade(trade, spot, asset, defaultQty);
    setPositions(loadHubPositions());
    flashToast(`Paper-placed ${asset} ${pos.title} (${pos.qtyContracts} lots)`);
  };

  const handlePlaceFutures = (asset: SmartMoneyAsset, idea: FuturesTradeIdea) => {
    const spot = bundle?.spots[asset] ?? 0;
    const pos = placeFuturesPaperTrade(idea, spot, asset, defaultQty);
    setPositions(loadHubPositions());
    flashToast(`Paper-placed ${asset} ${idea.direction} ${pos.title} (${pos.qtyContracts} lots)`);
  };

  const handleClosePos = (id: string) => {
    const closed = closeHubPosition(id);
    setPositions(loadHubPositions());
    if (closed) flashToast(`Closed ${closed.title} · Net ${fmtUsd(closed.netPnlUsd, true)}`);
  };

  const handleExportCsv = () => {
    const csv = exportHubPositionsCsv(positions);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `delta_trade_hub_positions.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {/* Header & Portfolio PnL Bar */}
      <div className="desk-card rounded-2xl p-4 space-y-4">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <Briefcase className="h-5 w-5 text-lime-400" />
              <h1 className="font-display text-xl font-semibold tracking-tight text-white">
                Trade Hub
              </h1>
            </div>
            <span className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-amber-300">
              PAPER EXECUTION · Live Delta India Prices
            </span>

            {/* Global Qty */}
            <div className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#090d14] px-2.5 py-1">
              <span className="text-[10px] text-slate-400">Qty:</span>
              <input
                type="number"
                min={1}
                step={1}
                value={defaultQty}
                onChange={(e) => setDefaultQty(Math.max(1, parseInt(e.target.value || '1', 10)))}
                className="w-16 bg-transparent font-mono-num text-xs font-semibold text-white focus:outline-none"
              />
              {QTY_PRESETS.map((q) => (
                <button
                  key={q}
                  onClick={() => setDefaultQty(q)}
                  className={`rounded px-1.5 py-0.5 font-mono-num text-[10px] transition ${
                    defaultQty === q
                      ? 'bg-lime-500/20 text-lime-300'
                      : 'text-slate-500 hover:text-slate-200'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Auto-refresh */}
            <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-[#090d14] p-1">
              <span className="px-1 text-[10px] uppercase text-slate-500">Auto</span>
              {([0, 15, 30, 60] as const).map((sec) => (
                <button
                  key={sec}
                  onClick={() => setAutoRefreshSec(sec)}
                  className={`rounded-lg px-2 py-1 font-mono-num text-[11px] font-medium transition ${
                    autoRefreshSec === sec
                      ? 'bg-lime-500/20 text-lime-300'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {sec === 0 ? 'Off' : `${sec}s`}
                </button>
              ))}
            </div>

            <button
              onClick={() => void refreshAll(defaultQty)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-lime-400/40 bg-lime-500/15 px-3 py-1.5 text-xs font-semibold text-lime-200 transition hover:bg-lime-500/25 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              {loading ? 'Refreshing...' : 'Refresh Live'}
            </button>
          </div>
        </div>

        {/* Portfolio KPI Cards */}
        <div className="grid grid-cols-2 gap-2.5 border-t border-white/10 pt-3 sm:grid-cols-3 xl:grid-cols-6">
          <div
            className={`rounded-xl border p-3 ${
              stats.totalNetPnlUsd >= 0
                ? 'border-emerald-500/25 bg-emerald-500/[0.05]'
                : 'border-rose-500/25 bg-rose-500/[0.05]'
            }`}
          >
            <div className="text-[10px] uppercase text-slate-400">Combined Net PnL</div>
            <div
              className={`mt-1 font-mono-num text-lg font-bold ${
                stats.totalNetPnlUsd >= 0 ? 'text-emerald-300' : 'text-rose-300'
              }`}
            >
              {fmtUsd(stats.totalNetPnlUsd, true)}
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#090d14]/80 p-3">
            <div className="text-[10px] uppercase text-slate-400">Live Unrealized</div>
            <div
              className={`mt-1 font-mono-num text-lg font-bold ${
                stats.unrealizedPnlUsd >= 0 ? 'text-cyan-300' : 'text-rose-300'
              }`}
            >
              {fmtUsd(stats.unrealizedPnlUsd, true)}
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#090d14]/80 p-3">
            <div className="text-[10px] uppercase text-slate-400">Realized PnL</div>
            <div
              className={`mt-1 font-mono-num text-lg font-bold ${
                stats.realizedPnlUsd >= 0 ? 'text-emerald-300' : 'text-rose-300'
              }`}
            >
              {fmtUsd(stats.realizedPnlUsd, true)}
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#090d14]/80 p-3">
            <div className="text-[10px] uppercase text-slate-400">Options / Futures</div>
            <div className="mt-1 font-mono-num text-xs font-semibold">
              <div className="text-cyan-300">Opt {fmtUsd(stats.optionsPnlUsd, true)}</div>
              <div className="text-amber-300">Fut {fmtUsd(stats.futuresPnlUsd, true)}</div>
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#090d14]/80 p-3">
            <div className="text-[10px] uppercase text-slate-400">Total Fees (GST)</div>
            <div className="mt-1 font-mono-num text-lg font-bold text-amber-300">
              -{fmtUsd(stats.totalFeesUsd)}
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#090d14]/80 p-3">
            <div className="text-[10px] uppercase text-slate-400">Open / Closed / WR</div>
            <div className="mt-1 font-mono-num text-sm font-bold text-white">
              {stats.openCount} / {stats.closedCount}{' '}
              <span className="text-xs text-lime-300">{stats.winRatePct.toFixed(0)}%</span>
            </div>
          </div>
        </div>

        {toast && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            {toast}
          </div>
        )}
        {error && (
          <div className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
            <AlertTriangle className="h-4 w-4 text-amber-400" />
            {error}
          </div>
        )}
      </div>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setTab('recommended')}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
              tab === 'recommended'
                ? 'border-lime-400/45 bg-lime-500/15 text-lime-200'
                : 'border-transparent bg-white/5 text-slate-400 hover:text-slate-200'
            }`}
          >
            <ShoppingCart className="h-3.5 w-3.5" />
            Recommended Trades ({recOptions.length + recFutures.length})
          </button>
          <button
            onClick={() => setTab('open')}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
              tab === 'open'
                ? 'border-cyan-400/45 bg-cyan-500/15 text-cyan-200'
                : 'border-transparent bg-white/5 text-slate-400 hover:text-slate-200'
            }`}
          >
            <Briefcase className="h-3.5 w-3.5" />
            Live Open Trades ({openPositions.length})
          </button>
          <button
            onClick={() => setTab('history')}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
              tab === 'history'
                ? 'border-amber-400/45 bg-amber-500/15 text-amber-200'
                : 'border-transparent bg-white/5 text-slate-400 hover:text-slate-200'
            }`}
          >
            Closed History &amp; PnL ({positions.length - openPositions.length})
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={handleExportCsv}
            disabled={positions.length === 0}
            className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-white/10 disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            CSV
          </button>
          <button
            onClick={() => {
              clearHubPositions();
              setPositions([]);
              flashToast('Cleared paper trade ledger');
            }}
            disabled={positions.length === 0}
            className="inline-flex items-center gap-1 rounded-lg border border-rose-500/25 bg-rose-500/10 px-2.5 py-1.5 text-xs text-rose-300 hover:bg-rose-500/20 disabled:opacity-40"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear
          </button>
        </div>
      </div>

      {/* TAB 1: RECOMMENDED TRADES */}
      {tab === 'recommended' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1">
              {(['ALL', 'BTC', 'XAUT', 'ETH'] as const).map((a) => (
                <button
                  key={a}
                  onClick={() => setAssetFilter(a)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                    assetFilter === a
                      ? 'border-amber-400/45 bg-amber-500/15 text-amber-200'
                      : 'border-white/10 bg-[#090d14] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {a}
                  {a !== 'ALL' && bundle?.spots[a]
                    ? ` $${bundle.spots[a].toLocaleString('en-US', { maximumFractionDigits: 0 })}`
                    : ''}
                </button>
              ))}
            </div>
            <div className="flex gap-1">
              {(['ALL', 'OPTIONS', 'FUTURES'] as const).map((k) => (
                <button
                  key={k}
                  onClick={() => setKindFilter(k)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                    kindFilter === k
                      ? 'border-cyan-400/45 bg-cyan-500/15 text-cyan-200'
                      : 'border-white/10 bg-[#090d14] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {k}
                </button>
              ))}
            </div>
          </div>

          {!bundle && loading ? (
            <div className="desk-card flex h-48 items-center justify-center rounded-2xl text-sm text-slate-400">
              Aggregating live recommended Options &amp; Futures trades across BTC, XAUT &amp; ETH...
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {recOptions.map(({ asset, source, trade }, i) => {
                const isCredit = trade.netCreditUsd >= 0;
                return (
                  <div key={`opt-${asset}-${trade.id}-${i}`} className="desk-card flex flex-col rounded-2xl p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-white">
                          {asset}
                        </span>
                        <span className="rounded border border-cyan-500/30 bg-cyan-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-300">
                          OPTIONS · {trade.direction}
                        </span>
                      </div>
                      <span className="text-[10px] text-amber-300">{source}</span>
                    </div>
                    <h3 className="mt-2 font-display text-sm font-semibold text-white">
                      {trade.name}
                    </h3>
                    <div className="mt-1 font-mono-num text-[11px] text-slate-400">
                      {trade.expiry} ({trade.dte}d) · POP{' '}
                      <span className="text-cyan-300">{trade.popPct.toFixed(0)}%</span> · Fees ~
                      <span className="text-amber-300">{fmtUsd(trade.estimatedFeesUsd)}</span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1 font-mono-num text-[10px]">
                      {trade.legs.map((l, idx) => (
                        <span
                          key={idx}
                          className={`rounded border px-1.5 py-0.5 ${
                            l.side === 'SELL'
                              ? 'border-rose-500/25 bg-rose-500/10 text-rose-300'
                              : 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300'
                          }`}
                        >
                          {l.side === 'SELL' ? '-' : '+'}
                          {l.symbol}
                        </span>
                      ))}
                    </div>
                    <div className="mt-3 grid grid-cols-3 gap-2 font-mono-num text-[11px]">
                      <div className="rounded-lg border border-white/10 bg-[#090d14]/80 p-1.5">
                        <div className="text-[9px] text-slate-500">{isCredit ? 'Credit' : 'Debit'}</div>
                        <div className={`font-bold ${isCredit ? 'text-emerald-300' : 'text-amber-300'}`}>
                          {fmtUsd(trade.netCreditUsd, isCredit)}
                        </div>
                      </div>
                      <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/[0.05] p-1.5">
                        <div className="text-[9px] text-emerald-400">TP</div>
                        <div className="font-bold text-emerald-300">{fmtUsd(trade.tpUsd, true)}</div>
                      </div>
                      <div className="rounded-lg border border-rose-500/20 bg-rose-500/[0.05] p-1.5">
                        <div className="text-[9px] text-rose-400">SL</div>
                        <div className="font-bold text-rose-300">{fmtUsd(trade.slUsd, true)}</div>
                      </div>
                    </div>
                    <div className="mt-auto flex flex-wrap justify-end gap-2 pt-3">
                      {onOpenInBuilder && (
                        <button
                          onClick={() =>
                            onOpenInBuilder(
                              asset,
                              trade.legs.map((l, idx) => ({ ...l, id: `${l.symbol}-${idx}` }))
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-xl border border-sky-400/40 bg-sky-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/25"
                        >
                          <Layers className="h-3 w-3" />
                          Builder
                        </button>
                      )}
                      <button
                        onClick={() => handlePlaceOptions(asset, trade)}
                        className="inline-flex items-center gap-1 rounded-xl border border-lime-400/45 bg-lime-500/15 px-3 py-1.5 text-[11px] font-semibold text-lime-200 hover:bg-lime-500/25"
                      >
                        Place Trade
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                );
              })}

              {recFutures.map(({ asset, source, idea }, i) => (
                <div key={`fut-${asset}-${idea.id}-${i}`} className="desk-card flex flex-col rounded-2xl p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-white">
                        {asset}
                      </span>
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                          idea.direction === 'LONG'
                            ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
                            : idea.direction === 'SHORT'
                            ? 'border-rose-500/35 bg-rose-500/15 text-rose-300'
                            : 'border-cyan-500/35 bg-cyan-500/15 text-cyan-300'
                        }`}
                      >
                        FUTURES · {idea.direction}
                      </span>
                    </div>
                    <span className="text-[10px] text-amber-300">{source}</span>
                  </div>
                  <h3 className="mt-2 font-display text-sm font-semibold text-white">
                    {idea.title}
                  </h3>
                  <div className="mt-1 font-mono-num text-[11px] text-slate-400">
                    {idea.timeframe} · R:R <span className="text-amber-300">{idea.riskReward}</span> ·
                    Conf <span className="text-cyan-300">{idea.confidencePct}%</span>
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2 font-mono-num text-[11px]">
                    <div className="rounded-lg border border-white/10 bg-[#090d14]/80 p-1.5">
                      <div className="text-[9px] text-slate-500">Entry</div>
                      <div className="truncate font-semibold text-slate-100">{idea.entryZone}</div>
                    </div>
                    <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/[0.05] p-1.5">
                      <div className="text-[9px] text-emerald-400">TP1</div>
                      <div className="font-bold text-emerald-300">{fmtPx(idea.tp1)}</div>
                    </div>
                    <div className="rounded-lg border border-rose-500/20 bg-rose-500/[0.05] p-1.5">
                      <div className="text-[9px] text-rose-400">SL</div>
                      <div className="font-bold text-rose-300">{fmtPx(idea.stopLoss)}</div>
                    </div>
                  </div>
                  <p className="mt-2 line-clamp-2 text-[11px] text-slate-400">{idea.whyGoodTrade}</p>
                  <div className="mt-auto flex justify-end pt-3">
                    <button
                      onClick={() => handlePlaceFutures(asset, idea)}
                      className="inline-flex items-center gap-1 rounded-xl border border-lime-400/45 bg-lime-500/15 px-3 py-1.5 text-[11px] font-semibold text-lime-200 hover:bg-lime-500/25"
                    >
                      Place Trade
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: LIVE OPEN TRADES */}
      {tab === 'open' && (
        <div className="desk-card overflow-hidden rounded-2xl">
          {openPositions.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <div className="text-sm font-medium text-slate-200">No open paper trades yet.</div>
              <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
                Head to <span className="text-lime-300">Recommended Trades</span> and click{' '}
                <strong>Place Trade</strong> to start tracking combined live Options + Futures PnL
                against real Delta Exchange India prices.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px] border-collapse text-left font-mono-num text-xs">
                <thead className="bg-[#090d14]/90 text-[10px] uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="px-3 py-2.5">Asset / Kind</th>
                    <th className="px-3 py-2.5">Position</th>
                    <th className="px-3 py-2.5 text-right">Qty</th>
                    <th className="px-3 py-2.5 text-right">Entry → Live Spot</th>
                    <th className="px-3 py-2.5 text-right">TP / SL $</th>
                    <th className="px-3 py-2.5 text-right">Fees</th>
                    <th className="px-3 py-2.5 text-right">Live Net PnL</th>
                    <th className="px-3 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {openPositions.map((p) => (
                    <tr key={p.id} className="hover:bg-white/[0.03]">
                      <td className="px-3 py-2">
                        <span className="font-bold text-white">{p.asset}</span>{' '}
                        <span className="rounded bg-white/5 px-1 py-0.5 text-[9px] text-slate-400">
                          {p.kind}
                        </span>
                      </td>
                      <td className="px-3 py-2 font-sans">
                        <div className="font-medium text-slate-100">{p.title}</div>
                        <div className="text-[10px] text-slate-500">
                          {p.direction} · {p.openedAt.slice(0, 16).replace('T', ' ')}
                        </div>
                      </td>
                      <td className="px-3 py-2 text-right text-slate-300">{p.qtyContracts}</td>
                      <td className="px-3 py-2 text-right text-slate-300">
                        {fmtPx(p.entrySpot)} → {fmtPx(p.liveSpot)}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <span className="text-emerald-300">{fmtUsd(p.tpUsd, true)}</span>
                        <span className="mx-1 text-slate-600">/</span>
                        <span className="text-rose-300">{fmtUsd(p.slUsd, true)}</span>
                      </td>
                      <td className="px-3 py-2 text-right text-amber-300">
                        -{fmtUsd(p.entryFeesUsd + p.exitFeesUsd)}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <div className={`font-bold ${p.netPnlUsd >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                          {fmtUsd(p.netPnlUsd, true)}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {p.pnlPct >= 0 ? '+' : ''}
                          {p.pnlPct.toFixed(1)}%
                        </div>
                      </td>
                      <td className="px-3 py-2 text-right">
                        <button
                          onClick={() => handleClosePos(p.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/15 px-2.5 py-1 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/25"
                        >
                          <XCircle className="h-3 w-3" />
                          Close Trade
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: CLOSED HISTORY */}
      {tab === 'history' && (
        <div className="desk-card overflow-hidden rounded-2xl">
          <div className="flex flex-wrap gap-1.5 border-b border-white/10 bg-[#090d14]/60 px-4 py-2.5">
            {(['ALL', 'HIT_TP', 'HIT_SL', 'CLOSED', 'EXPIRED'] as const).map((st) => (
              <button
                key={st}
                onClick={() => setHistoryFilter(st)}
                className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                  historyFilter === st
                    ? 'border-amber-400/45 bg-amber-500/15 text-amber-200'
                    : 'border-white/10 text-slate-400 hover:text-slate-200'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          {closedPositions.length === 0 ? (
            <div className="px-6 py-10 text-center text-xs text-slate-500">
              No closed paper trades matching this filter yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[920px] border-collapse text-left font-mono-num text-xs">
                <thead className="bg-[#090d14]/90 text-[10px] uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="px-3 py-2">Asset / Kind</th>
                    <th className="px-3 py-2">Position</th>
                    <th className="px-3 py-2 text-right">Gross</th>
                    <th className="px-3 py-2 text-right">Fees</th>
                    <th className="px-3 py-2 text-right">Net PnL</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Notes</th>
                    <th className="px-3 py-2 text-right">Del</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {closedPositions.map((p) => (
                    <tr key={p.id} className="hover:bg-white/[0.03]">
                      <td className="px-3 py-2">
                        <span className="font-bold text-white">{p.asset}</span>{' '}
                        <span className="rounded bg-white/5 px-1 py-0.5 text-[9px] text-slate-400">
                          {p.kind}
                        </span>
                      </td>
                      <td className="px-3 py-2 font-sans text-slate-200">{p.title}</td>
                      <td className="px-3 py-2 text-right text-slate-300">
                        {fmtUsd(p.grossPnlUsd, true)}
                      </td>
                      <td className="px-3 py-2 text-right text-amber-300">
                        -{fmtUsd(p.entryFeesUsd + p.exitFeesUsd)}
                      </td>
                      <td
                        className={`px-3 py-2 text-right font-bold ${
                          p.netPnlUsd >= 0 ? 'text-emerald-300' : 'text-rose-300'
                        }`}
                      >
                        {fmtUsd(p.netPnlUsd, true)}
                      </td>
                      <td className="px-3 py-2">
                        <span className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${STATUS_CLS[p.status]}`}>
                          {p.status}
                        </span>
                      </td>
                      <td className="max-w-xs px-3 py-2 font-sans text-[11px] text-slate-400">
                        {p.notes}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <button
                          onClick={() => {
                            deleteHubPosition(p.id);
                            setPositions(loadHubPositions());
                          }}
                          className="rounded p-1 text-slate-500 hover:bg-rose-500/15 hover:text-rose-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
