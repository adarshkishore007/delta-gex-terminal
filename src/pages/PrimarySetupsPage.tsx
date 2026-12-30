import React, { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Download,
  History,
  LineChart,
  Plus,
  RefreshCw,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  AssetSymbol,
  BacktestSummary,
  GexAnalysis,
  LoggedTrade,
} from '../types';
import { ASSET_ORDER, ASSETS, fmtPrice, fmtTimeShort, fmtUsdCompact } from '../lib/format';
import { computeJournalStats, exportJournalCsv } from '../lib/tradeJournal';
import { exportBacktestCsv } from '../lib/backtestEngine';

interface Props {
  journal: LoggedTrade[];
  onCloseTrade: (tradeId: string, closePrice: number) => void;
  onDeleteTrade: (tradeId: string) => void;
  onClearJournal: () => void;
  onLogCurrentPrimary: (asset: AssetSymbol) => void;
  summaries: Partial<Record<AssetSymbol, GexAnalysis>>;
  backtests: Partial<Record<AssetSymbol, BacktestSummary>>;
  backtestLoading: boolean;
  onLoadBacktests: () => void;
  onOpenBacktestPage: (asset: AssetSymbol) => void;
  initialAsset?: 'ALL' | AssetSymbol;
  initialTab?: 'live' | 'historic';
}

export const PrimarySetupsPage: React.FC<Props> = ({
  journal,
  onCloseTrade,
  onDeleteTrade,
  onClearJournal,
  onLogCurrentPrimary,
  summaries,
  backtests,
  backtestLoading,
  onLoadBacktests,
  onOpenBacktestPage,
  initialAsset = 'ALL',
  initialTab = 'live',
}) => {
  const [tab, setTab] = useState<'live' | 'historic'>(initialTab);
  const [assetFilter, setAssetFilter] = useState<'ALL' | AssetSymbol>(initialAsset);
  const [dirFilter, setDirFilter] = useState<'ALL' | 'LONG' | 'SHORT'>('ALL');
  const [outcomeFilter, setOutcomeFilter] = useState<'ALL' | 'WIN' | 'LOSS' | 'OPEN'>('ALL');

  const filteredLive = useMemo(() => {
    return journal.filter((t) => {
      if (assetFilter !== 'ALL' && t.asset !== assetFilter) return false;
      if (dirFilter !== 'ALL' && t.direction !== dirFilter) return false;
      if (outcomeFilter === 'OPEN' && t.status !== 'OPEN') return false;
      if (outcomeFilter === 'WIN' && !(t.status !== 'OPEN' && t.pnlUsd > 0)) return false;
      if (outcomeFilter === 'LOSS' && !(t.status !== 'OPEN' && t.pnlUsd <= 0)) return false;
      return true;
    });
  }, [journal, assetFilter, dirFilter, outcomeFilter]);

  const liveStats = useMemo(() => computeJournalStats(filteredLive), [filteredLive]);

  // Combine 1-Year Historic Primary Setups from selected asset(s)
  const historicPrimaryTrades = useMemo(() => {
    const assetsToUse = assetFilter === 'ALL' ? ASSET_ORDER : [assetFilter];
    const all = assetsToUse.flatMap((sym) => backtests[sym]?.primaryTrades ?? []);
    return all
      .filter((t) => {
        if (dirFilter !== 'ALL' && t.direction !== dirFilter) return false;
        if (outcomeFilter === 'WIN' && t.netPnlUsd <= 0) return false;
        if (outcomeFilter === 'LOSS' && t.netPnlUsd > 0) return false;
        return true;
      })
      .sort((a, b) => b.entryTime - a.entryTime);
  }, [backtests, assetFilter, dirFilter, outcomeFilter]);

  const histStats = useMemo(() => {
    const total = historicPrimaryTrades.length;
    const wins = historicPrimaryTrades.filter((t) => t.netPnlUsd > 0);
    const losses = historicPrimaryTrades.filter((t) => t.netPnlUsd <= 0);
    const totalPnl = historicPrimaryTrades.reduce((s, t) => s + t.netPnlUsd, 0);
    const grossWin = wins.reduce((s, t) => s + t.netPnlUsd, 0);
    const grossLoss = Math.abs(losses.reduce((s, t) => s + t.netPnlUsd, 0));
    const avgR = total ? historicPrimaryTrades.reduce((s, t) => s + t.rMultiple, 0) / total : 0;
    return {
      total,
      wins: wins.length,
      losses: losses.length,
      winRate: total ? (wins.length / total) * 100 : 0,
      totalPnl,
      profitFactor: grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? 9.99 : 0,
      avgR,
    };
  }, [historicPrimaryTrades]);

  const hasBacktests = ASSET_ORDER.some((sym) => backtests[sym]);

  const handleSwitchTab = (next: 'live' | 'historic') => {
    setTab(next);
    if (next === 'historic' && !hasBacktests && !backtestLoading) {
      onLoadBacktests();
    }
  };

  return (
    <div className="min-h-[calc(100vh-61px)] bg-[#070A0F] terminal-grid">
      <div className="mx-auto max-w-[1600px] space-y-5 px-4 py-6 sm:px-6">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <div className="mb-1.5 inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-300">
              <History className="h-3 w-3" /> Primary Setups Vault
            </div>
            <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">
              Primary Setups Trade History & Total PnL
            </h1>
            <p className="mt-1 text-xs text-slate-400">
              Track live forward-tested primary setups (auto-evaluated vs live Delta Exchange 15m candles) or switch to 1-year historical primary setups from real market candles.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Separate Live vs Historic Toggle Buttons */}
            <div className="flex rounded-xl border border-white/10 bg-black/40 p-1">
              <button
                onClick={() => handleSwitchTab('live')}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                  tab === 'live' ? 'bg-amber-500 text-black shadow' : 'text-slate-300 hover:text-white'
                }`}
              >
                Live Journal ({journal.length})
              </button>
              <button
                onClick={() => handleSwitchTab('historic')}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                  tab === 'historic' ? 'bg-indigo-500 text-white shadow' : 'text-slate-300 hover:text-white'
                }`}
              >
                1Y Historic Primary Setups
              </button>
            </div>

            <button
              onClick={() => onOpenBacktestPage(assetFilter === 'ALL' ? 'BTC' : assetFilter)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-white transition hover:bg-white/10"
            >
              <LineChart className="h-3.5 w-3.5 text-cyan-300" />
              Full 1Y Backtest
            </button>
          </div>
        </div>

        {/* Filters Row + Quick Log Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#0D121A]/85 px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            {(['ALL', 'BTC', 'ETH', 'XAUT'] as const).map((sym) => (
              <button
                key={sym}
                onClick={() => setAssetFilter(sym)}
                className={`rounded-lg border px-2.5 py-1 font-mono-num text-[11px] font-bold transition ${
                  assetFilter === sym
                    ? 'border-white/30 bg-white/15 text-white'
                    : 'border-white/5 bg-black/30 text-slate-400 hover:text-slate-200'
                }`}
              >
                {sym}
              </button>
            ))}

            <div className="mx-1 h-4 w-px bg-white/10" />

            {(['ALL', 'LONG', 'SHORT'] as const).map((d) => (
              <button
                key={d}
                onClick={() => setDirFilter(d)}
                className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                  dirFilter === d
                    ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                    : 'border-white/5 bg-black/25 text-slate-400 hover:text-slate-200'
                }`}
              >
                {d}
              </button>
            ))}

            <select
              value={outcomeFilter}
              onChange={(e) => setOutcomeFilter(e.target.value as 'ALL' | 'WIN' | 'LOSS' | 'OPEN')}
              className="rounded-lg border border-white/10 bg-black/40 px-2.5 py-1 text-[11px] text-slate-200 outline-none"
            >
              <option value="ALL">All Outcomes</option>
              <option value="OPEN">Open Only</option>
              <option value="WIN">Winners</option>
              <option value="LOSS">Losers</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {tab === 'live' ? (
              <>
                {ASSET_ORDER.map((sym) => (
                  <button
                    key={sym}
                    onClick={() => onLogCurrentPrimary(sym)}
                    disabled={!summaries[sym]}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-black/30 px-2.5 py-1 text-[11px] font-semibold text-slate-200 transition hover:bg-white/10 disabled:opacity-40"
                    title={`Log current live ${sym} primary setup into history`}
                  >
                    <Plus className="h-3 w-3" style={{ color: ASSETS[sym].accentHex }} />
                    Log {sym}
                  </button>
                ))}
                <button
                  onClick={() => exportJournalCsv(filteredLive, assetFilter)}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-black/30 px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:bg-white/10"
                >
                  <Download className="h-3 w-3" /> CSV
                </button>
                {journal.length > 0 && (
                  <button
                    onClick={onClearJournal}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-[11px] font-medium text-rose-300 hover:bg-rose-500/20"
                  >
                    <Trash2 className="h-3 w-3" /> Clear
                  </button>
                )}
              </>
            ) : (
              <>
                <button
                  onClick={onLoadBacktests}
                  disabled={backtestLoading}
                  className="inline-flex items-center gap-1 rounded-lg border border-indigo-400/40 bg-indigo-500/15 px-3 py-1 text-[11px] font-semibold text-indigo-200 hover:bg-indigo-500/25"
                >
                  <RefreshCw className={`h-3 w-3 ${backtestLoading ? 'animate-spin' : ''}`} />
                  {backtestLoading ? 'Loading 1Y…' : 'Reload 1Y History'}
                </button>
                {historicPrimaryTrades.length > 0 && (
                  <button
                    onClick={() =>
                      exportBacktestCsv(
                        historicPrimaryTrades,
                        assetFilter === 'ALL' ? 'BTC' : assetFilter,
                        'primary_setups'
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-black/30 px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:bg-white/10"
                  >
                    <Download className="h-3 w-3" /> CSV
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {/* LIVE JOURNAL VIEW */}
        {tab === 'live' && (
          <>
            {/* Live PnL KPI Cards */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6 font-mono-num">
              <div className="desk-card rounded-2xl p-3.5">
                <div className="text-[10px] uppercase text-slate-400">Total Net PnL</div>
                <div
                  className={`mt-1 text-xl font-bold ${
                    liveStats.totalPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {liveStats.totalPnl >= 0 ? '+' : ''}${liveStats.totalPnl.toFixed(2)}
                </div>
                <div className="text-[10px] text-slate-500">$1,000 notional / trade</div>
              </div>
              <div className="desk-card rounded-2xl p-3.5">
                <div className="text-[10px] uppercase text-slate-400">Realized PnL</div>
                <div className={`mt-1 text-xl font-bold ${liveStats.realizedPnl >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                  {liveStats.realizedPnl >= 0 ? '+' : ''}${liveStats.realizedPnl.toFixed(2)}
                </div>
                <div className="text-[10px] text-slate-500">{liveStats.closedCount} closed</div>
              </div>
              <div className="desk-card rounded-2xl p-3.5">
                <div className="text-[10px] uppercase text-slate-400">Unrealized PnL</div>
                <div className={`mt-1 text-xl font-bold ${liveStats.unrealizedPnl >= 0 ? 'text-sky-300' : 'text-rose-300'}`}>
                  {liveStats.unrealizedPnl >= 0 ? '+' : ''}${liveStats.unrealizedPnl.toFixed(2)}
                </div>
                <div className="text-[10px] text-slate-500">{liveStats.openCount} open</div>
              </div>
              <div className="desk-card rounded-2xl p-3.5">
                <div className="text-[10px] uppercase text-slate-400">Win Rate</div>
                <div className="mt-1 text-xl font-bold text-white">
                  {liveStats.closedCount ? `${liveStats.winRate.toFixed(1)}%` : '—'}
                </div>
                <div className="text-[10px] text-slate-500">
                  {liveStats.wins}W / {liveStats.losses}L
                </div>
              </div>
              <div className="desk-card rounded-2xl p-3.5">
                <div className="text-[10px] uppercase text-slate-400">Profit Factor</div>
                <div className="mt-1 text-xl font-bold text-amber-300">
                  {liveStats.closedCount ? liveStats.profitFactor.toFixed(2) : '—'}
                </div>
                <div className="text-[10px] text-slate-500">Avg R: {liveStats.avgR.toFixed(2)}R</div>
              </div>
              <div className="desk-card rounded-2xl p-3.5">
                <div className="text-[10px] uppercase text-slate-400">Best / Worst</div>
                <div className="mt-1 text-xs font-bold text-emerald-400">
                  +${liveStats.bestTrade.toFixed(2)}
                </div>
                <div className="text-xs font-bold text-rose-400">
                  ${liveStats.worstTrade.toFixed(2)}
                </div>
              </div>
            </div>

            {/* Live Trades Table */}
            <div className="desk-card overflow-hidden rounded-2xl">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[980px] text-left font-mono-num text-[11px]">
                  <thead className="border-b border-white/10 bg-black/40 text-[10px] uppercase text-slate-400">
                    <tr>
                      <th className="px-3 py-2.5">Captured</th>
                      <th className="px-3 py-2.5">Pair</th>
                      <th className="px-3 py-2.5">Dir / Tag</th>
                      <th className="px-3 py-2.5">Setup</th>
                      <th className="px-3 py-2.5 text-right">Entry</th>
                      <th className="px-3 py-2.5 text-right">SL</th>
                      <th className="px-3 py-2.5 text-right">T1 / T2</th>
                      <th className="px-3 py-2.5 text-center">Status</th>
                      <th className="px-3 py-2.5 text-right">PnL ($)</th>
                      <th className="px-3 py-2.5 text-right">R</th>
                      <th className="px-3 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {!filteredLive.length ? (
                      <tr>
                        <td colSpan={11} className="px-4 py-10 text-center text-xs text-slate-400">
                          No live primary setup trades match your filter yet. Click <b>Log BTC / ETH / XAUT</b> above or refresh on any desk to start recording live setups.
                        </td>
                      </tr>
                    ) : (
                      filteredLive.map((t) => {
                        const liveSpot = summaries[t.asset]?.spot ?? t.entryPrice;
                        const statusStyle =
                          t.status === 'HIT_T2'
                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                            : t.status === 'HIT_T1'
                            ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                            : t.status === 'STOPPED'
                            ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                            : t.status === 'CLOSED'
                            ? 'bg-slate-500/20 text-slate-300 border-slate-500/40'
                            : 'bg-amber-500/20 text-amber-300 border-amber-500/40';
                        return (
                          <tr key={t.id} className="hover:bg-white/[0.03]">
                            <td className="px-3 py-2.5 whitespace-nowrap text-slate-300">
                              <div>{t.createdAt.slice(0, 10)}</div>
                              <div className="text-[10px] text-slate-500">
                                {fmtTimeShort(t.createdAt)} · {t.source}
                              </div>
                            </td>
                            <td className="px-3 py-2.5 font-bold" style={{ color: ASSETS[t.asset].accentHex }}>
                              {t.asset}
                            </td>
                            <td className="px-3 py-2.5">
                              <span
                                className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                  t.direction === 'LONG'
                                    ? 'bg-emerald-500/20 text-emerald-300'
                                    : t.direction === 'SHORT'
                                    ? 'bg-rose-500/20 text-rose-300'
                                    : 'bg-amber-500/20 text-amber-300'
                                }`}
                              >
                                {t.direction === 'LONG' ? (
                                  <ArrowUpRight className="h-3 w-3" />
                                ) : (
                                  <ArrowDownRight className="h-3 w-3" />
                                )}
                                {t.direction}
                              </span>
                              <div className="mt-0.5 text-[10px] text-slate-500">{t.tag}</div>
                            </td>
                            <td className="max-w-[210px] px-3 py-2.5 font-sans text-xs text-slate-200 truncate" title={t.title}>
                              {t.title}
                            </td>
                            <td className="px-3 py-2.5 text-right text-white">{fmtPrice(t.entryPrice, t.asset)}</td>
                            <td className="px-3 py-2.5 text-right text-rose-300">{fmtPrice(t.stopLoss, t.asset)}</td>
                            <td className="px-3 py-2.5 text-right text-emerald-300">
                              {fmtPrice(t.target1, t.asset)} / {fmtPrice(t.target2, t.asset)}
                            </td>
                            <td className="px-3 py-2.5 text-center">
                              <span className={`inline-flex rounded border px-1.5 py-0.5 text-[10px] font-bold ${statusStyle}`}>
                                {t.status}
                              </span>
                            </td>
                            <td
                              className={`px-3 py-2.5 text-right font-bold ${
                                t.pnlUsd >= 0 ? 'text-emerald-400' : 'text-rose-400'
                              }`}
                            >
                              {t.pnlUsd >= 0 ? '+' : ''}${t.pnlUsd.toFixed(2)}
                              <div className="text-[10px] font-normal text-slate-500">
                                {t.pnlPct >= 0 ? '+' : ''}
                                {t.pnlPct.toFixed(2)}%
                              </div>
                            </td>
                            <td
                              className={`px-3 py-2.5 text-right font-semibold ${
                                t.rMultiple >= 0 ? 'text-emerald-300' : 'text-rose-300'
                              }`}
                            >
                              {t.rMultiple >= 0 ? '+' : ''}
                              {t.rMultiple.toFixed(2)}R
                            </td>
                            <td className="px-3 py-2.5 text-right whitespace-nowrap">
                              {t.status === 'OPEN' && (
                                <button
                                  onClick={() => onCloseTrade(t.id, liveSpot)}
                                  className="mr-1 rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] text-emerald-300 hover:bg-emerald-500/20"
                                  title={`Close at current live spot ${fmtPrice(liveSpot, t.asset)}`}
                                >
                                  Close
                                </button>
                              )}
                              <button
                                onClick={() => onDeleteTrade(t.id)}
                                className="rounded border border-white/10 p-1 text-slate-400 hover:bg-rose-500/20 hover:text-rose-300"
                                title="Delete trade record"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}

        {/* 1-YEAR HISTORIC PRIMARY SETUPS VIEW */}
        {tab === 'historic' && (
          <>
            <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-4 py-2.5 text-xs text-indigo-100">
              <b>Historical Candle Proxy Notice:</b> Delta Exchange does not archive past options-chain OI/gamma snapshots for 365 days. These historic primary setups are generated sequentially over real Delta Exchange 4h candles (<b>365d BTC/ETH · 256d XAUT</b>) using rolling volatility-regime Flip + round-strike liquidity Wall proxies, with 0.05%/side fees and conservative stop-first execution.
            </div>

            {backtestLoading && !historicPrimaryTrades.length ? (
              <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-white/10 bg-black/30 py-16 text-sm text-slate-300">
                <RefreshCw className="h-6 w-6 animate-spin text-indigo-400" />
                Fetching 1 year of real Delta Exchange 4h candles for BTC, ETH & XAUT…
              </div>
            ) : (
              <>
                {/* Historic KPI strip */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 font-mono-num">
                  <div className="desk-card rounded-2xl p-3.5">
                    <div className="text-[10px] uppercase text-slate-400">Historic Primary PnL</div>
                    <div className={`mt-1 text-xl font-bold ${histStats.totalPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {fmtUsdCompact(histStats.totalPnl, true)}
                    </div>
                    <div className="text-[10px] text-slate-500">After 0.05%/side fees</div>
                  </div>
                  <div className="desk-card rounded-2xl p-3.5">
                    <div className="text-[10px] uppercase text-slate-400">Primary Trades</div>
                    <div className="mt-1 text-xl font-bold text-white">{histStats.total}</div>
                    <div className="text-[10px] text-slate-500">
                      {histStats.wins}W / {histStats.losses}L
                    </div>
                  </div>
                  <div className="desk-card rounded-2xl p-3.5">
                    <div className="text-[10px] uppercase text-slate-400">Win Rate</div>
                    <div className="mt-1 text-xl font-bold text-white">{histStats.winRate.toFixed(1)}%</div>
                    <div className="text-[10px] text-slate-500">All selected pairs</div>
                  </div>
                  <div className="desk-card rounded-2xl p-3.5">
                    <div className="text-[10px] uppercase text-slate-400">Profit Factor</div>
                    <div className="mt-1 text-xl font-bold text-amber-300">{histStats.profitFactor.toFixed(2)}</div>
                    <div className="text-[10px] text-slate-500">Gross win / gross loss</div>
                  </div>
                  <div className="desk-card rounded-2xl p-3.5">
                    <div className="text-[10px] uppercase text-slate-400">Avg R-Multiple</div>
                    <div className={`mt-1 text-xl font-bold ${histStats.avgR >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                      {histStats.avgR >= 0 ? '+' : ''}
                      {histStats.avgR.toFixed(2)}R
                    </div>
                    <div className="text-[10px] text-slate-500">Per primary setup</div>
                  </div>
                </div>

                {/* Historic Primary Setups Table */}
                <div className="desk-card overflow-hidden rounded-2xl">
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[980px] text-left font-mono-num text-[11px]">
                      <thead className="border-b border-white/10 bg-black/40 text-[10px] uppercase text-slate-400">
                        <tr>
                          <th className="px-3 py-2.5">Entry Date (UTC)</th>
                          <th className="px-3 py-2.5">Pair</th>
                          <th className="px-3 py-2.5">Dir / Tag</th>
                          <th className="px-3 py-2.5">Regime</th>
                          <th className="px-3 py-2.5 text-right">Entry</th>
                          <th className="px-3 py-2.5 text-right">Exit</th>
                          <th className="px-3 py-2.5 text-center">Outcome</th>
                          <th className="px-3 py-2.5 text-right">Fees</th>
                          <th className="px-3 py-2.5 text-right">Net PnL</th>
                          <th className="px-3 py-2.5 text-right">R</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.05]">
                        {historicPrimaryTrades.slice(0, 120).map((t) => (
                          <tr key={`${t.asset}-${t.id}`} className="hover:bg-white/[0.03]">
                            <td className="px-3 py-2 whitespace-nowrap text-slate-300">
                              <div>{t.entryDate}</div>
                              <div className="text-[10px] text-slate-500">{t.barsHeld * 4}h held</div>
                            </td>
                            <td className="px-3 py-2 font-bold" style={{ color: ASSETS[t.asset].accentHex }}>
                              {t.asset}
                            </td>
                            <td className="px-3 py-2">
                              <span
                                className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                  t.direction === 'LONG'
                                    ? 'bg-emerald-500/20 text-emerald-300'
                                    : 'bg-rose-500/20 text-rose-300'
                                }`}
                              >
                                {t.direction}
                              </span>
                              <span className="ml-1.5 text-[10px] text-slate-400">{t.tag}</span>
                            </td>
                            <td className="px-3 py-2 text-[10px] text-slate-400">
                              {t.regime.replace('_', ' ')}
                            </td>
                            <td className="px-3 py-2 text-right text-white">{fmtPrice(t.entryPrice, t.asset)}</td>
                            <td className="px-3 py-2 text-right text-slate-200">{fmtPrice(t.exitPrice, t.asset)}</td>
                            <td className="px-3 py-2 text-center">
                              {t.netPnlUsd > 0 ? (
                                <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                                  <CheckCircle2 className="h-3 w-3" /> {t.outcome}
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-bold text-rose-300">
                                  <XCircle className="h-3 w-3" /> {t.outcome}
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-2 text-right text-slate-500">-${t.feesUsd.toFixed(2)}</td>
                            <td className={`px-3 py-2 text-right font-bold ${t.netPnlUsd >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                              {t.netPnlUsd >= 0 ? '+' : ''}${t.netPnlUsd.toFixed(2)}
                            </td>
                            <td className={`px-3 py-2 text-right font-semibold ${t.rMultiple >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                              {t.rMultiple >= 0 ? '+' : ''}
                              {t.rMultiple.toFixed(2)}R
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {historicPrimaryTrades.length > 120 && (
                    <div className="border-t border-white/10 px-4 py-2 text-center text-[11px] text-slate-400">
                      Showing latest 120 of {historicPrimaryTrades.length} historic primary trades — export CSV for the full record.
                    </div>
                  )}
                </div>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
};
