import React from 'react';
import { BookOpen, Briefcase, FlaskConical, GitMerge, History, Layers, LayoutGrid, LineChart, Radar, RefreshCw, Timer, Waves } from 'lucide-react';
import { AssetSymbol, GexAnalysis, RoutePage } from '../types';
import { ASSET_ORDER, ASSETS, fmtPrice, fmtTimeShort } from '../lib/format';

interface Props {
  route: RoutePage;
  onNavigate: (r: RoutePage) => void;
  summaries: Partial<Record<AssetSymbol, GexAnalysis>>;
  onRefresh: () => void;
  refreshing: boolean;
  autoRefreshSec: number;
  onAutoRefreshChange: (sec: number) => void;
  lastUpdated: string | null;
  latencyMs: number | null;
  onOpenGuide: () => void;
  journalCount: number;
}

export const TopNav: React.FC<Props> = ({
  route,
  onNavigate,
  summaries,
  onRefresh,
  refreshing,
  autoRefreshSec,
  onAutoRefreshChange,
  lastUpdated,
  latencyMs,
  onOpenGuide,
  journalCount,
}) => {
  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#070A0F]/90 backdrop-blur-xl">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        {/* Brand + Route Tabs */}
        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={() => onNavigate('overview')}
            className="flex items-center gap-2 text-left transition hover:opacity-90"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 via-indigo-500 to-cyan-400 font-display text-sm font-black text-black shadow-lg">
              γ
            </div>
            <div className="hidden sm:block">
              <div className="font-display text-sm font-bold leading-none text-white">
                Delta GEX Terminal
              </div>
              <div className="mt-0.5 text-[10px] font-medium text-slate-400">
                Live Delta Exchange India Feed
              </div>
            </div>
          </button>

          <nav className="flex items-center gap-1 rounded-xl border border-white/10 bg-black/40 p-1">
            <button
              onClick={() => onNavigate('overview')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                route === 'overview'
                  ? 'bg-white/15 text-white shadow'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Overview</span>
            </button>

            {ASSET_ORDER.map((sym) => {
              const cfg = ASSETS[sym];
              const s = summaries[sym];
              const active = route === sym.toLowerCase();
              const regimeDot =
                !s
                  ? 'bg-slate-600'
                  : s.regime === 'POSITIVE_GAMMA'
                  ? 'bg-emerald-400'
                  : s.regime === 'NEGATIVE_GAMMA'
                  ? 'bg-rose-400'
                  : 'bg-amber-400';

              return (
                <button
                  key={sym}
                  onClick={() => onNavigate(sym.toLowerCase() as RoutePage)}
                  className={`inline-flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                    active ? 'text-white shadow' : 'border-transparent text-slate-400 hover:bg-white/5 hover:text-slate-200'
                  }`}
                  style={
                    active
                      ? {
                          backgroundColor: cfg.accentSoft,
                          borderColor: `${cfg.accentHex}66`,
                        }
                      : undefined
                  }
                >
                  <span className={`h-2 w-2 rounded-full ${regimeDot}`} />
                  <span>{sym}</span>
                  {s && (
                    <span className="hidden font-mono-num text-[11px] font-medium text-slate-300 lg:inline">
                      {fmtPrice(s.spot, sym)}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Separate Primary Setups & 1Y Backtest Buttons */}
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => onNavigate('setups')}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition ${
                route === 'setups'
                  ? 'border-amber-400/60 bg-amber-500/20 text-amber-200 shadow'
                  : 'border-white/10 bg-black/35 text-slate-300 hover:border-amber-500/40 hover:text-amber-200'
              }`}
              title="Open Primary Setups Trade History, Total PnL & 1Y Historic Primary Setups"
            >
              <History className="h-3.5 w-3.5 text-amber-400" />
              <span className="hidden sm:inline">Primary Setups</span>
              {journalCount > 0 && (
                <span className="rounded-full bg-amber-500/25 px-1.5 py-0.2 font-mono-num text-[10px] text-amber-200">
                  {journalCount}
                </span>
              )}
            </button>

            <button
              onClick={() => onNavigate('backtest')}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition ${
                route === 'backtest'
                  ? 'border-cyan-400/60 bg-cyan-500/20 text-cyan-200 shadow'
                  : 'border-white/10 bg-black/35 text-slate-300 hover:border-cyan-500/40 hover:text-cyan-200'
              }`}
              title="Open 1-Year GEX Strategy Backtest"
            >
              <LineChart className="h-3.5 w-3.5 text-cyan-400" />
              <span className="hidden sm:inline">1Y Backtest</span>
            </button>

            <button
              onClick={() => onNavigate('orderflow')}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition ${
                route === 'orderflow'
                  ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200 shadow'
                  : 'border-white/10 bg-black/35 text-slate-300 hover:border-emerald-500/40 hover:text-emerald-200'
              }`}
              title="Open 1-Week Live Orderflow, Absorption Zones, Sudden OI & CVD Feed"
            >
              <Waves className="h-3.5 w-3.5 text-emerald-400" />
              <span className="hidden sm:inline">Orderflow</span>
            </button>

            <span className="mx-0.5 hidden h-5 w-px bg-white/10 sm:inline-block" aria-hidden="true" />

            <button
              onClick={() => onNavigate('options-lab')}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition ${
                route === 'options-lab'
                  ? 'border-violet-400/60 bg-violet-500/20 text-violet-200 shadow'
                  : 'border-white/10 bg-black/35 text-slate-300 hover:border-violet-500/40 hover:text-violet-200'
              }`}
              title="Open Live Options Backtest Workbench (BTC / XAUT / ETH)"
            >
              <FlaskConical className="h-3.5 w-3.5 text-violet-400" />
              <span className="hidden sm:inline">Options Lab</span>
            </button>

            <button
              onClick={() => onNavigate('strategy-library')}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition ${
                route === 'strategy-library'
                  ? 'border-fuchsia-400/60 bg-fuchsia-500/20 text-fuchsia-200 shadow'
                  : 'border-white/10 bg-black/35 text-slate-300 hover:border-fuchsia-500/40 hover:text-fuchsia-200'
              }`}
              title="Browse 35 Options Strategies & One-Click Send to Options Lab"
            >
              <Layers className="h-3.5 w-3.5 text-fuchsia-400" />
              <span className="hidden sm:inline">Strategy Library</span>
            </button>

            <button
              onClick={() => onNavigate('smart-money')}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition ${
                route === 'smart-money'
                  ? 'border-teal-400/60 bg-teal-500/20 text-teal-200 shadow'
                  : 'border-white/10 bg-black/35 text-slate-300 hover:border-teal-500/40 hover:text-teal-200'
              }`}
              title="Open Smart Money OI Tracker, Sudden Spikes, Futures Signals & Greeks Playbook"
            >
              <Radar className="h-3.5 w-3.5 text-teal-400" />
              <span className="hidden sm:inline">Smart Money</span>
            </button>

            <button
              onClick={() => onNavigate('confluence')}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition ${
                route === 'confluence'
                  ? 'border-sky-400/60 bg-sky-500/20 text-sky-200 shadow'
                  : 'border-white/10 bg-black/35 text-slate-300 hover:border-sky-500/40 hover:text-sky-200'
              }`}
              title="Open GEX + Big Players Confluence Score & Delta Strategy Builder"
            >
              <GitMerge className="h-3.5 w-3.5 text-sky-400" />
              <span className="hidden sm:inline">GEX + Builder</span>
            </button>

            <button
              onClick={() => onNavigate('trade-hub')}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition ${
                route === 'trade-hub'
                  ? 'border-lime-400/60 bg-lime-500/20 text-lime-200 shadow'
                  : 'border-white/10 bg-black/35 text-slate-300 hover:border-lime-500/40 hover:text-lime-200'
              }`}
              title="Open Paper Trade Hub — Place Recommended Options & Futures Trades, Live MTM PnL"
            >
              <Briefcase className="h-3.5 w-3.5 text-lime-400" />
              <span className="hidden sm:inline">Trade Hub</span>
            </button>
          </div>
        </div>

        {/* Right Controls: Timestamp + Auto-refresh + Refresh Button + Guide */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="hidden items-center gap-1.5 rounded-lg border border-white/10 bg-black/30 px-2.5 py-1.5 font-mono-num text-[11px] text-slate-400 xl:flex">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                refreshing ? 'bg-amber-400 animate-pulse-soft' : 'bg-emerald-400'
              }`}
            />
            <span>{lastUpdated ? fmtTimeShort(lastUpdated) : 'Connecting…'}</span>
            {latencyMs != null && <span className="text-slate-500">· {latencyMs}ms</span>}
          </div>

          <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-black/35 px-2 py-1 text-[11px] text-slate-300">
            <Timer className="h-3.5 w-3.5 text-slate-400" />
            <select
              value={autoRefreshSec}
              onChange={(e) => onAutoRefreshChange(Number(e.target.value))}
              className="bg-transparent font-mono-num text-[11px] font-medium text-white outline-none cursor-pointer"
              aria-label="Auto refresh interval"
            >
              <option value={0} className="bg-slate-900">Auto: Off</option>
              <option value={15} className="bg-slate-900">Auto: 15s</option>
              <option value={30} className="bg-slate-900">Auto: 30s</option>
              <option value={60} className="bg-slate-900">Auto: 60s</option>
            </select>
          </div>

          <button
            onClick={onRefresh}
            disabled={refreshing}
            title="Fetch latest live data from Delta Exchange (Shortcut: R)"
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-3.5 py-1.5 text-xs font-bold text-black shadow-lg shadow-amber-500/20 transition hover:brightness-110 active:scale-[0.98] disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            {refreshing ? 'Refreshing…' : 'Refresh'}
          </button>

          <button
            onClick={onOpenGuide}
            className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-black/35 px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-white/10 hover:text-white"
            title="GEX Strategy Guide"
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Guide</span>
          </button>
        </div>
      </div>
    </header>
  );
};
