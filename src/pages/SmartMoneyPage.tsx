import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Compass,
  Radar,
  RefreshCw,
  Sparkles,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  fetchSmartMoneySnapshot,
  type SmartMoneyAsset,
  type SmartMoneySnapshot,
} from '../lib/smartMoneyEngine';
import {
  fetchBigPlayersReport,
  type BigPlayersReport,
} from '../lib/bigPlayersEngine';
import {
  buildShortDteBigPlayerTrades,
  type BuilderLeg,
  type ShortDteTrade,
} from '../lib/confluenceEngine';
import {
  buildBestOptionsTrades,
  clearPredictions,
  deletePrediction,
  evaluatePredictions,
  loadPredictions,
  logFuturesPrediction,
  logOptionsPrediction,
  type LiveOptionsTrade,
  type PredictionRecord,
} from '../lib/optionsPredictions';
import { MarketStoryPanel } from '../components/smartMoney/MarketStoryPanel';
import { OiWallsChart } from '../components/smartMoney/OiWallsChart';
import { AlertsTable } from '../components/smartMoney/AlertsTable';
import { FuturesTradeCards } from '../components/smartMoney/FuturesTradeCards';
import { FuturesBacktestTable } from '../components/smartMoney/FuturesBacktestTable';
import { GreeksPlaybook } from '../components/smartMoney/GreeksPlaybook';
import { BestOptionsTradesPanel } from '../components/smartMoney/BestOptionsTradesPanel';
import { PredictionResultsPanel } from '../components/smartMoney/PredictionResultsPanel';
import { BigPlayersPanel } from '../components/smartMoney/BigPlayersPanel';

export interface SmartMoneyPageProps {
  initialAsset?: SmartMoneyAsset;
  onOpenInBuilder?: (asset: SmartMoneyAsset, legs: BuilderLeg[]) => void;
}

type SmartTab = 'overview' | 'bigplayers' | 'spikes' | 'futures' | 'options' | 'greeks';

const fmtPx = (v: number) =>
  '$' +
  v.toLocaleString('en-US', {
    minimumFractionDigits: v >= 1000 ? 0 : 2,
    maximumFractionDigits: v >= 1000 ? 1 : 2,
  });

const fmtCompact = (v: number) => {
  const abs = Math.abs(v);
  if (abs >= 1e9) return `${v < 0 ? '-' : ''}$${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${v < 0 ? '-' : ''}$${(abs / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${v < 0 ? '-' : ''}$${(abs / 1e3).toFixed(0)}K`;
  return `${v < 0 ? '-' : ''}$${abs.toFixed(0)}`;
};

export const SmartMoneyPage: React.FC<SmartMoneyPageProps> = ({
  initialAsset = 'BTC',
  onOpenInBuilder,
}) => {
  const [asset, setAsset] = useState<SmartMoneyAsset>(initialAsset);
  const [tab, setTab] = useState<SmartTab>('overview');
  const [autoRefreshSec, setAutoRefreshSec] = useState<0 | 15 | 30 | 60>(0);
  const [snapshot, setSnapshot] = useState<SmartMoneySnapshot | null>(null);
  const [bigPlayers, setBigPlayers] = useState<BigPlayersReport | null>(null);
  const [loadingBig, setLoadingBig] = useState(false);
  const [bestTrades, setBestTrades] = useState<LiveOptionsTrade[]>([]);
  const [shortDteTrades, setShortDteTrades] = useState<ShortDteTrade[]>([]);
  const [optQty, setOptQty] = useState<number>(100);
  const [loadingOpts, setLoadingOpts] = useState(false);
  const [predictions, setPredictions] = useState<PredictionRecord[]>(() => loadPredictions());
  const [loggedIds, setLoggedIds] = useState<Set<string>>(() => new Set());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  const scanLive = useCallback(async (target: SmartMoneyAsset) => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setLoading(true);
    setError(null);
    try {
      const snap = await fetchSmartMoneySnapshot(target, ctrl.signal);
      setSnapshot(snap);
      // Auto-evaluate open forward predictions on every live scan
      setPredictions(evaluatePredictions(target, snap.summary.spot));
      setLoadingOpts(true);
      setLoadingBig(true);
      try {
        const [trades, bp] = await Promise.all([
          buildBestOptionsTrades(snap, optQty, ctrl.signal).catch(() => []),
          fetchBigPlayersReport(target, snap, ctrl.signal).catch(() => null),
        ]);
        setBestTrades(trades);
        setBigPlayers(bp);
        if (bp) {
          const shortTrades = await buildShortDteBigPlayerTrades(snap, bp, optQty, ctrl.signal).catch(() => []);
          setShortDteTrades(shortTrades);
        } else {
          setShortDteTrades([]);
        }
      } finally {
        setLoadingOpts(false);
        setLoadingBig(false);
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setError(err instanceof Error ? err.message : 'Failed to scan Delta India live data');
      }
    } finally {
      setLoading(false);
    }
  }, [optQty]);

  useEffect(() => {
    void scanLive(asset);
    return () => abortRef.current?.abort();
  }, [asset, scanLive]);

  useEffect(() => {
    if (autoRefreshSec === 0) return;
    const id = window.setInterval(() => {
      void scanLive(asset);
    }, autoRefreshSec * 1000);
    return () => window.clearInterval(id);
  }, [autoRefreshSec, asset, scanLive]);

  const s = snapshot?.summary;

  return (
    <div className="space-y-4">
      {/* Header & Live Controls */}
      <div className="desk-card rounded-2xl p-4">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <Radar className="h-5 w-5 text-emerald-400" />
              <h1 className="font-display text-xl font-semibold tracking-tight text-white">
                Smart Money Tracker
              </h1>
            </div>

            {/* Asset Selector */}
            <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-[#090d14] p-1">
              {(['BTC', 'XAUT', 'ETH'] as SmartMoneyAsset[]).map((a) => (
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

            {/* Auto-refresh */}
            <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-[#090d14] p-1">
              <span className="px-1.5 text-[10px] uppercase text-slate-500">Auto</span>
              {([0, 15, 30, 60] as const).map((sec) => (
                <button
                  key={sec}
                  onClick={() => setAutoRefreshSec(sec)}
                  className={`rounded-lg px-2 py-1 font-mono-num text-[11px] font-medium transition ${
                    autoRefreshSec === sec
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {sec === 0 ? 'Off' : `${sec}s`}
                </button>
              ))}
            </div>

            <button
              onClick={() => void scanLive(asset)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/25 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              {loading ? 'Scanning...' : 'Scan Live Now'}
            </button>
          </div>

          {snapshot && (
            <div className="flex flex-wrap items-center gap-2 font-mono-num text-[11px]">
              <span className="rounded-lg border border-white/10 bg-[#090d14] px-2.5 py-1 text-slate-300">
                Poll #{snapshot.pollNumber}
                {snapshot.previousPollAgeSec !== null
                  ? ` · vs ${Math.round(snapshot.previousPollAgeSec)}s ago`
                  : ' · baseline'}
              </span>
              <span className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-2 py-1 text-emerald-300">
                {snapshot.dataSource.toUpperCase()} · {snapshot.latencyMs.toFixed(0)}ms
              </span>
            </div>
          )}
        </div>

        {/* KPI Metrics Strip */}
        {s && (
          <div className="mt-3 grid grid-cols-2 gap-2 border-t border-white/10 pt-3 sm:grid-cols-3 md:grid-cols-5 xl:grid-cols-10">
            <div className="rounded-xl border border-white/5 bg-[#090d14]/80 px-2.5 py-1.5">
              <div className="text-[10px] text-slate-500">Spot</div>
              <div className="font-mono-num text-xs font-bold text-white">{fmtPx(s.spot)}</div>
            </div>
            <div className="rounded-xl border border-white/5 bg-[#090d14]/80 px-2.5 py-1.5">
              <div className="text-[10px] text-slate-500">24h Chg</div>
              <div
                className={`font-mono-num text-xs font-bold ${
                  s.change24hPct >= 0 ? 'text-emerald-300' : 'text-rose-300'
                }`}
              >
                {s.change24hPct >= 0 ? '+' : ''}
                {s.change24hPct.toFixed(2)}%
              </div>
            </div>
            <div className="rounded-xl border border-white/5 bg-[#090d14]/80 px-2.5 py-1.5">
              <div className="text-[10px] text-slate-500">Funding</div>
              <div
                className={`font-mono-num text-xs font-bold ${
                  s.perpFundingRatePct >= 0 ? 'text-amber-300' : 'text-cyan-300'
                }`}
              >
                {s.perpFundingRatePct >= 0 ? '+' : ''}
                {s.perpFundingRatePct.toFixed(4)}%
              </div>
            </div>
            <div className="rounded-xl border border-white/5 bg-[#090d14]/80 px-2.5 py-1.5">
              <div className="text-[10px] text-slate-500">Net GEX</div>
              <div
                className={`font-mono-num text-xs font-bold ${
                  s.netGexUsd >= 0 ? 'text-cyan-300' : 'text-amber-300'
                }`}
              >
                {fmtCompact(s.netGexUsd)}
              </div>
            </div>
            <div className="rounded-xl border border-white/5 bg-[#090d14]/80 px-2.5 py-1.5">
              <div className="text-[10px] text-slate-500">Regime</div>
              <div className="truncate font-sans text-[11px] font-semibold capitalize text-white">
                {s.gammaRegime.replace('_', ' ')}
              </div>
            </div>
            <div className="rounded-xl border border-emerald-500/15 bg-emerald-500/[0.04] px-2.5 py-1.5">
              <div className="text-[10px] text-emerald-400">Call Wall</div>
              <div className="font-mono-num text-xs font-bold text-emerald-200">{fmtPx(s.callWall)}</div>
            </div>
            <div className="rounded-xl border border-rose-500/15 bg-rose-500/[0.04] px-2.5 py-1.5">
              <div className="text-[10px] text-rose-400">Put Wall</div>
              <div className="font-mono-num text-xs font-bold text-rose-200">{fmtPx(s.putWall)}</div>
            </div>
            <div className="rounded-xl border border-violet-500/15 bg-violet-500/[0.04] px-2.5 py-1.5">
              <div className="text-[10px] text-violet-400">Max Pain</div>
              <div className="font-mono-num text-xs font-bold text-violet-200">{fmtPx(s.maxPain)}</div>
            </div>
            <div className="rounded-xl border border-cyan-500/15 bg-cyan-500/[0.04] px-2.5 py-1.5">
              <div className="text-[10px] text-cyan-400">Gamma Flip</div>
              <div className="font-mono-num text-xs font-bold text-cyan-200">{fmtPx(s.gammaFlip)}</div>
            </div>
            <div className="rounded-xl border border-white/5 bg-[#090d14]/80 px-2.5 py-1.5">
              <div className="text-[10px] text-slate-500">PCR · ATM IV</div>
              <div className="font-mono-num text-xs font-bold text-slate-100">
                {s.pcrOi.toFixed(2)} · {(s.atmIv * 100).toFixed(0)}%
              </div>
            </div>
          </div>
        )}

        {error && (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
            {error}
          </div>
        )}
      </div>

      {/* 4 Clean Sub-Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-white/10 pb-2">
        {(
          [
            { id: 'overview', label: 'Overview & Market Story', icon: Compass },
            { id: 'bigplayers', label: 'Big Players (Opt + Fut)', icon: Users },
            {
              id: 'spikes',
              label: `Sudden Spikes & Big Money OI${snapshot ? ` (${snapshot.alerts.length})` : ''}`,
              icon: Radar,
            },
            {
              id: 'futures',
              label: `Futures Trades & Backtests${snapshot ? ` (${snapshot.tradeIdeas.length})` : ''}`,
              icon: TrendingUp,
            },
            {
              id: 'options',
              label: `Best Options & Predictions (${bestTrades.length})`,
              icon: Sparkles,
            },
            { id: 'greeks', label: 'Greeks & OI Playbook', icon: BookOpen },
          ] as const
        ).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
              tab === id
                ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200'
                : 'border-transparent bg-white/5 text-slate-400 hover:bg-white/10 hover:text-slate-200'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* Loading skeleton */}
      {!snapshot && loading && (
        <div className="desk-card flex h-64 items-center justify-center rounded-2xl text-sm text-slate-400">
          Scanning live Delta Exchange India {asset} option chain, OI walls &amp; futures candles...
        </div>
      )}

      {/* Tab Content */}
      {snapshot && tab === 'overview' && (
        <div className="space-y-5">
          <MarketStoryPanel
            story={snapshot.marketStory}
            scenarios={snapshot.futuresScenarios}
            asset={asset}
          />

          {bigPlayers && (
            <div className="desk-card flex flex-col gap-3 rounded-2xl border border-cyan-500/25 bg-cyan-500/[0.04] p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-0.5">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
                  <Users className="h-3.5 w-3.5" />
                  Big Players Right Now (Options + Futures) — {bigPlayers.verdict.stance.replace('_', ' ')}
                </div>
                <div className="font-display text-sm font-semibold text-white">
                  {bigPlayers.verdict.headline}
                </div>
                <div className="font-mono-num text-[11px] text-slate-400">
                  Options OI {fmtCompact(bigPlayers.optionsSummary.totalOiUsd)} · Perp OI{' '}
                  {fmtCompact(bigPlayers.futures.oiUsd)} · Whale Buy{' '}
                  {bigPlayers.futures.whaleBuyPct.toFixed(0)}% · Funding{' '}
                  {bigPlayers.futures.fundingRatePct >= 0 ? '+' : ''}
                  {bigPlayers.futures.fundingRatePct.toFixed(4)}%
                </div>
              </div>
              <button
                onClick={() => setTab('bigplayers')}
                className="shrink-0 rounded-xl border border-cyan-400/40 bg-cyan-500/15 px-3.5 py-2 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/25"
              >
                Open Big Players →
              </button>
            </div>
          )}

          {bestTrades.length > 0 && (
            <div className="desk-card flex flex-col gap-3 rounded-2xl border border-amber-500/25 bg-amber-500/[0.04] p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-300">
                  <Sparkles className="h-3.5 w-3.5" />
                  Best Live {asset} Options Trade Right Now
                </div>
                <div className="mt-1 font-display text-base font-semibold text-white">
                  {bestTrades[0].name}{' '}
                  <span className="font-mono-num text-xs font-normal text-slate-400">
                    ({bestTrades[0].expiry} · POP {bestTrades[0].popPct.toFixed(0)}% · TP +$
                    {bestTrades[0].tpUsd.toFixed(2)} / SL -${Math.abs(bestTrades[0].slUsd).toFixed(2)})
                  </span>
                </div>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                {onOpenInBuilder && (
                  <button
                    onClick={() =>
                      onOpenInBuilder(
                        asset,
                        bestTrades[0].legs.map((l, idx) => ({ ...l, id: `${l.symbol}-${idx}` }))
                      )
                    }
                    className="rounded-xl border border-sky-400/40 bg-sky-500/15 px-3.5 py-2 text-xs font-semibold text-sky-200 transition hover:bg-sky-500/25"
                  >
                    Open in Builder
                  </button>
                )}
                <button
                  onClick={() => setTab('options')}
                  className="rounded-xl border border-amber-400/40 bg-amber-500/15 px-3.5 py-2 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/25"
                >
                  Open Best Options &amp; Predictions →
                </button>
              </div>
            </div>
          )}

          <div>
            <div className="mb-2 flex items-center justify-between px-1">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                Top Probable {asset} Futures Trades
              </span>
              <button
                onClick={() => setTab('futures')}
                className="text-xs font-medium text-cyan-400 hover:text-cyan-300"
              >
                View all trades &amp; backtests →
              </button>
            </div>
            <FuturesTradeCards
              ideas={snapshot.tradeIdeas}
              backtests={snapshot.backtests}
              compact
            />
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between px-1">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                Top Sudden Option Value / OI Spikes
              </span>
              <button
                onClick={() => setTab('spikes')}
                className="text-xs font-medium text-emerald-400 hover:text-emerald-300"
              >
                Open full spike scanner &amp; OI chart →
              </button>
            </div>
            <AlertsTable
              alerts={snapshot.alerts}
              title={`Top 6 ${asset} Unusual Option Signals`}
              compact
            />
          </div>
        </div>
      )}

      {snapshot && tab === 'bigplayers' && (
        <BigPlayersPanel
          report={bigPlayers}
          loading={loadingBig}
          asset={asset}
          snapshot={snapshot}
          optionsTrades={bestTrades}
          shortDteTrades={shortDteTrades}
          loggedIds={loggedIds}
          onLogOptions={(trade) => {
            logOptionsPrediction(trade, snapshot.summary.spot, asset);
            setPredictions(loadPredictions());
            setLoggedIds((prev) => new Set(prev).add(trade.id));
          }}
          onLogFutures={(idea) => {
            logFuturesPrediction(idea, snapshot.summary.spot, asset);
            setPredictions(loadPredictions());
          }}
          onOpenOptionsTab={() => setTab('options')}
          onOpenInBuilder={
            onOpenInBuilder
              ? (trade) =>
                  onOpenInBuilder(
                    asset,
                    trade.legs.map((l, idx) => ({ ...l, id: `${l.symbol}-${idx}` }))
                  )
              : undefined
          }
        />
      )}

      {snapshot && tab === 'spikes' && (
        <div className="space-y-4">
          <OiWallsChart
            levels={snapshot.oiLevels}
            summary={snapshot.summary}
            asset={asset}
          />
          <AlertsTable
            alerts={snapshot.alerts}
            title={`${asset} Sudden Option Value, IV & OI Spike Scanner (${snapshot.alerts.length} contracts)`}
          />
        </div>
      )}

      {snapshot && tab === 'futures' && (
        <div className="space-y-5">
          <FuturesTradeCards ideas={snapshot.tradeIdeas} backtests={snapshot.backtests} />
          <FuturesBacktestTable backtests={snapshot.backtests} asset={asset} />
        </div>
      )}

      {snapshot && tab === 'options' && (
        <div className="space-y-6">
          <BestOptionsTradesPanel
            trades={bestTrades}
            loading={loadingOpts}
            qtyContracts={optQty}
            onQtyChange={(q) => {
              setOptQty(q);
              void (async () => {
                setLoadingOpts(true);
                try {
                  setBestTrades(await buildBestOptionsTrades(snapshot, q));
                } finally {
                  setLoadingOpts(false);
                }
              })();
            }}
            loggedIds={loggedIds}
            asset={asset}
            onLogTrade={(trade) => {
              logOptionsPrediction(trade, snapshot.summary.spot, asset);
              setPredictions(loadPredictions());
              setLoggedIds((prev) => new Set(prev).add(trade.id));
            }}
            onOpenInBuilder={
              onOpenInBuilder
                ? (trade) =>
                    onOpenInBuilder(
                      asset,
                      trade.legs.map((l, idx) => ({ ...l, id: `${l.symbol}-${idx}` }))
                    )
                : undefined
            }
          />

          <PredictionResultsPanel
            records={predictions}
            activeAsset={asset}
            onLogAllCurrent={() => {
              for (const t of bestTrades) {
                logOptionsPrediction(t, snapshot.summary.spot, asset);
                setLoggedIds((prev) => new Set(prev).add(t.id));
              }
              for (const f of snapshot.tradeIdeas.slice(0, 2)) {
                logFuturesPrediction(f, snapshot.summary.spot, asset);
              }
              setPredictions(loadPredictions());
            }}
            onEvaluateLive={() => {
              void scanLive(asset);
            }}
            onDelete={(id) => {
              deletePrediction(id);
              setPredictions(loadPredictions());
            }}
            onClear={() => {
              clearPredictions();
              setPredictions(loadPredictions());
              setLoggedIds(new Set());
            }}
          />
        </div>
      )}

      {snapshot && tab === 'greeks' && (
        <GreeksPlaybook insights={snapshot.greekInsights} asset={asset} />
      )}
    </div>
  );
};
