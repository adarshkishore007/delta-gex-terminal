import React from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Crosshair,
  History,
  LineChart,
  Minus,
  Plus,
  ShieldAlert,
  Sparkles,
  Target,
} from 'lucide-react';
import { AssetSymbol, GexAnalysis, TradeSetup } from '../types';
import { ASSETS, fmtPrice } from '../lib/format';

interface Props {
  asset: AssetSymbol;
  analysis: GexAnalysis;
  columns?: 3 | 1;
  onLogPrimary?: () => void;
  onOpenHistory?: () => void;
  onOpenBacktest?: () => void;
}

export const TradeSetupsPanel: React.FC<Props> = ({
  asset,
  analysis,
  columns = 3,
  onLogPrimary,
  onOpenHistory,
  onOpenBacktest,
}) => {
  const cfg = ASSETS[asset];

  const renderSetup = (setup: TradeSetup) => {
    const isLong = setup.direction === 'LONG';
    const isShort = setup.direction === 'SHORT';
    const dirClasses = isLong
      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
      : isShort
      ? 'bg-rose-500/15 text-rose-300 border-rose-500/40'
      : 'bg-amber-500/15 text-amber-300 border-amber-500/40';

    const ringColor = isLong ? '#10B981' : isShort ? '#F43F5E' : '#F59E0B';

    return (
      <div
        key={setup.id}
        className={`relative flex flex-col rounded-2xl border p-4 transition ${
          setup.isPrimary
            ? 'border-white/25 bg-white/[0.045] shadow-lg'
            : 'border-white/[0.08] bg-black/25 hover:border-white/15'
        }`}
      >
        {setup.isPrimary && (
          <span
            className="absolute -top-2.5 right-3 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider"
            style={{
              backgroundColor: '#0D1118',
              borderColor: `${cfg.accentHex}88`,
              color: cfg.accentHex,
            }}
          >
            <Sparkles className="h-2.5 w-2.5" /> Primary Setup
          </span>
        )}

        <div className="mb-2.5 flex items-start justify-between gap-2">
          <div>
            <div className="mb-1 flex flex-wrap items-center gap-1.5">
              <span
                className={`inline-flex items-center gap-0.5 rounded-md border px-2 py-0.5 font-mono-num text-[11px] font-bold ${dirClasses}`}
              >
                {isLong ? (
                  <ArrowUpRight className="h-3.5 w-3.5" />
                ) : isShort ? (
                  <ArrowDownRight className="h-3.5 w-3.5" />
                ) : (
                  <Minus className="h-3.5 w-3.5" />
                )}
                {setup.direction}
              </span>
              <span className="rounded-md bg-white/5 px-1.5 py-0.5 text-[10px] font-medium text-slate-300">
                {setup.tag}
              </span>
            </div>
            <h4 className="font-display text-sm font-semibold text-white leading-snug">
              {setup.title}
            </h4>
          </div>

          {/* Confidence meter */}
          <div className="shrink-0 text-right">
            <div className="font-mono-num text-sm font-bold text-white">{setup.confidence}%</div>
            <div className="text-[9px] uppercase tracking-wider text-slate-400">Score</div>
            <div className="mt-1 h-1 w-12 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full"
                style={{ width: `${setup.confidence}%`, backgroundColor: ringColor }}
              />
            </div>
          </div>
        </div>

        {/* Price plan grid */}
        <div className="mb-3 grid grid-cols-2 gap-2 rounded-xl border border-white/[0.06] bg-black/35 p-2.5 font-mono-num text-[11px]">
          <div>
            <div className="flex items-center gap-1 text-[9px] uppercase text-slate-400">
              <Crosshair className="h-2.5 w-2.5" /> Entry Zone
            </div>
            <div className="mt-0.5 font-semibold text-white">
              {fmtPrice(setup.entryLow, asset)} – {fmtPrice(setup.entryHigh, asset)}
            </div>
          </div>
          <div>
            <div className="flex items-center gap-1 text-[9px] uppercase text-rose-400">
              <ShieldAlert className="h-2.5 w-2.5" /> Stop Loss
            </div>
            <div className="mt-0.5 font-semibold text-rose-300">
              {fmtPrice(setup.stopLoss, asset)}
            </div>
          </div>
          <div>
            <div className="flex items-center gap-1 text-[9px] uppercase text-emerald-400">
              <Target className="h-2.5 w-2.5" /> Target 1 / 2
            </div>
            <div className="mt-0.5 font-semibold text-emerald-300">
              {fmtPrice(setup.target1, asset)} / {fmtPrice(setup.target2, asset)}
            </div>
          </div>
          <div>
            <div className="text-[9px] uppercase text-slate-400">Risk : Reward</div>
            <div className="mt-0.5 flex items-center gap-1.5">
              <span className="font-bold text-sky-300">1 : {setup.rr.toFixed(2)}</span>
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-rose-500/30">
                <div
                  className="h-full bg-emerald-400"
                  style={{ width: `${Math.min(100, (setup.rr / (setup.rr + 1)) * 100)}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Trigger & Rationale */}
        <div className="space-y-1.5 text-[11px] leading-relaxed">
          <p className="text-slate-200">
            <span className="font-semibold text-amber-300">Trigger:</span> {setup.trigger}
          </p>
          <p className="text-slate-400">{setup.rationale}</p>
        </div>
      </div>
    );
  };

  return (
    <div className={`${cfg.cardClass} rounded-2xl p-4`}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="font-display text-base font-semibold text-white">
              GEX Strategy Predictions & Trade Setups
            </h3>
            <span
              className={`rounded-full border px-2 py-0.5 font-mono-num text-[10px] font-bold uppercase ${
                analysis.bias === 'BULLISH'
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                  : analysis.bias === 'BEARISH'
                  ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                  : 'border-amber-500/40 bg-amber-500/15 text-amber-300'
              }`}
            >
              Bias: {analysis.bias}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-400">{analysis.regimeSummary}</p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {onLogPrimary && (
            <button
              onClick={onLogPrimary}
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-200 transition hover:bg-emerald-500/25"
              title="Log current primary setup into Trade History & PnL Journal"
            >
              <Plus className="h-3 w-3" /> Log Primary Setup
            </button>
          )}
          {onOpenHistory && (
            <button
              onClick={onOpenHistory}
              className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold text-amber-200 transition hover:bg-amber-500/25"
              title="View Live & 1Y Historic Primary Setups"
            >
              <History className="h-3 w-3" /> Historic Primary Setups
            </button>
          )}
          {onOpenBacktest && (
            <button
              onClick={onOpenBacktest}
              className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-2.5 py-1 text-[11px] font-bold text-cyan-200 transition hover:bg-cyan-500/25"
            >
              <LineChart className="h-3 w-3" /> 1Y Backtest
            </button>
          )}
        </div>
      </div>

      <div className={columns === 3 ? 'grid gap-3.5 lg:grid-cols-3' : 'grid gap-3.5 grid-cols-1'}>
        {analysis.tradeSetups.map(renderSetup)}
      </div>
    </div>
  );
};
