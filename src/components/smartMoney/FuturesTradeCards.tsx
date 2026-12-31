import React from 'react';
import { ArrowDownRight, ArrowRightLeft, ArrowUpRight, ShieldAlert, Target } from 'lucide-react';
import type { FuturesStrategyBacktest, FuturesTradeIdea } from '../../lib/smartMoneyEngine';

interface FuturesTradeCardsProps {
  ideas: FuturesTradeIdea[];
  backtests: FuturesStrategyBacktest[];
  compact?: boolean;
}

const fmtPx = (v: number) =>
  '$' + v.toLocaleString('en-US', { minimumFractionDigits: v >= 1000 ? 0 : 2, maximumFractionDigits: v >= 1000 ? 1 : 2 });

export const FuturesTradeCards: React.FC<FuturesTradeCardsProps> = ({
  ideas,
  backtests,
  compact = false,
}) => {
  const btMap = new Map(backtests.map((b) => [b.id, b]));
  const list = compact ? ideas.slice(0, 3) : ideas;

  return (
    <div className={`grid grid-cols-1 gap-4 ${compact ? 'lg:grid-cols-3' : 'lg:grid-cols-2'}`}>
      {list.map((idea) => {
        const bt = btMap.get(idea.linkedBacktestId);
        const dirStyle =
          idea.direction === 'LONG'
            ? {
                badge: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
                Icon: ArrowUpRight,
                border: 'border-emerald-500/20',
              }
            : idea.direction === 'SHORT'
            ? {
                badge: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
                Icon: ArrowDownRight,
                border: 'border-rose-500/20',
              }
            : {
                badge: 'border-cyan-500/40 bg-cyan-500/15 text-cyan-300',
                Icon: ArrowRightLeft,
                border: 'border-cyan-500/20',
              };
        const { Icon } = dirStyle;

        return (
          <div key={idea.id} className={`desk-card flex flex-col rounded-2xl border p-4 ${dirStyle.border}`}>
            {/* Top row */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-bold ${dirStyle.badge}`}>
                <Icon className="h-3.5 w-3.5" />
                {idea.direction}
              </span>
              <div className="flex items-center gap-2 font-mono-num text-[11px]">
                <span className="rounded bg-white/5 px-1.5 py-0.5 text-slate-300">
                  {idea.timeframe}
                </span>
                <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-semibold text-amber-300">
                  R:R {idea.riskReward}
                </span>
                <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 font-semibold text-cyan-300">
                  {idea.confidencePct}% conf
                </span>
              </div>
            </div>

            <h3 className="mt-2 font-display text-base font-semibold text-white">{idea.title}</h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-300">{idea.whyGoodTrade}</p>

            {/* Execution Levels */}
            <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl border border-white/10 bg-[#090d14]/85 p-2.5 font-mono-num text-[11px] sm:grid-cols-4">
              <div>
                <div className="text-[10px] text-slate-500">Entry Zone</div>
                <div className="font-semibold text-slate-100">{idea.entryZone}</div>
              </div>
              <div>
                <div className="text-[10px] text-rose-400">Stop Loss</div>
                <div className="font-semibold text-rose-300">{fmtPx(idea.stopLoss)}</div>
              </div>
              <div>
                <div className="text-[10px] text-emerald-400">TP1</div>
                <div className="font-semibold text-emerald-300">{fmtPx(idea.tp1)}</div>
              </div>
              <div>
                <div className="text-[10px] text-emerald-300">TP2</div>
                <div className="font-semibold text-emerald-200">{fmtPx(idea.tp2)}</div>
              </div>
            </div>

            {/* Greek Rationale */}
            {!compact && (
              <div className="mt-3 grid grid-cols-1 gap-1.5 text-[11px] sm:grid-cols-2">
                {(
                  [
                    ['Δ Delta', idea.greekRationale.delta],
                    ['Γ Gamma', idea.greekRationale.gamma],
                    ['Θ Theta', idea.greekRationale.theta],
                    ['ν Vega', idea.greekRationale.vega],
                  ] as const
                ).map(([label, text]) => (
                  <div key={label} className="rounded-lg border border-white/5 bg-white/[0.02] px-2.5 py-1.5">
                    <span className="font-mono-num font-semibold text-cyan-300">{label}: </span>
                    <span className="text-slate-400">{text}</span>
                  </div>
                ))}
              </div>
            )}

            {/* Invalidation & linked backtest */}
            <div className="mt-auto space-y-2 pt-3">
              <div className="flex items-start gap-1.5 text-[11px] text-rose-300/90">
                <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{idea.invalidation}</span>
              </div>

              {bt && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 font-mono-num text-[11px]">
                  <span className="inline-flex items-center gap-1 font-sans text-slate-400">
                    <Target className="h-3 w-3 text-amber-400" />
                    Backtest ({bt.name}):
                  </span>
                  <span>
                    <span className={bt.netReturnPct >= 0 ? 'text-emerald-400 font-semibold' : 'text-rose-400 font-semibold'}>
                      {bt.netReturnPct >= 0 ? '+' : ''}
                      {bt.netReturnPct.toFixed(1)}%
                    </span>
                    <span className="mx-1.5 text-slate-600">|</span>
                    <span className="text-slate-300">WR {bt.winRatePct.toFixed(0)}%</span>
                    <span className="mx-1.5 text-slate-600">|</span>
                    <span className="text-rose-300">DD {bt.maxDrawdownPct.toFixed(1)}%</span>
                    <span className="mx-1.5 text-slate-600">|</span>
                    <span className="text-cyan-300">Sh {bt.sharpe.toFixed(2)}</span>
                  </span>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};
