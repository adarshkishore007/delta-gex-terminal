import React from 'react';
import {
  Activity,
  DollarSign,
  Percent,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type { BacktestResult } from '../../lib/optionsLabEngine';

interface PnlBreakdownCardsProps {
  result: BacktestResult;
}

const fmtUsd = (v: number, sign = false) => {
  const abs = Math.abs(v);
  const str = abs >= 1000
    ? abs.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : abs.toFixed(2);
  if (v < 0) return `-$${str}`;
  if (sign && v > 0) return `+$${str}`;
  return `$${str}`;
};

const fmtPct = (v: number, sign = true) => `${sign && v > 0 ? '+' : ''}${v.toFixed(2)}%`;

export const PnlBreakdownCards: React.FC<PnlBreakdownCardsProps> = ({ result }) => {
  const isNetPos = result.netPnl >= 0;
  const isGrossPos = result.grossPnl >= 0;

  // Waterfall bar scaling
  const maxAbs = Math.max(
    1,
    Math.abs(result.grossPnl),
    Math.abs(result.netPnl),
    result.totalFees + result.totalSlippage
  );
  const barW = (val: number) => `${Math.max(2, Math.min(100, (Math.abs(val) / maxAbs) * 100)).toFixed(1)}%`;

  return (
    <div className="space-y-3">
      {/* KPI Grid */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        {/* Net PnL */}
        <div
          className={`desk-card rounded-2xl p-3.5 ${
            isNetPos ? 'border-emerald-500/25 bg-emerald-500/[0.04]' : 'border-rose-500/25 bg-rose-500/[0.04]'
          }`}
        >
          <div className="flex items-center justify-between text-[11px] font-medium text-slate-400">
            <span>Net Total PnL</span>
            {isNetPos ? (
              <TrendingUp className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <TrendingDown className="h-3.5 w-3.5 text-rose-400" />
            )}
          </div>
          <div
            className={`mt-1 font-mono-num text-xl font-bold tracking-tight ${
              isNetPos ? 'text-emerald-300' : 'text-rose-300'
            }`}
          >
            {fmtUsd(result.netPnl, true)}
          </div>
          <div className="mt-0.5 flex items-center justify-between font-mono-num text-[11px]">
            <span className={isNetPos ? 'text-emerald-400/90' : 'text-rose-400/90'}>
              {fmtPct(result.netReturnPct)}
            </span>
            <span className="text-slate-500">Ann {fmtPct(result.annualizedReturnPct)}</span>
          </div>
        </div>

        {/* Gross PnL */}
        <div className="desk-card rounded-2xl p-3.5">
          <div className="flex items-center justify-between text-[11px] font-medium text-slate-400">
            <span>Gross PnL</span>
            <DollarSign className="h-3.5 w-3.5 text-cyan-400" />
          </div>
          <div
            className={`mt-1 font-mono-num text-xl font-bold ${
              isGrossPos ? 'text-slate-100' : 'text-rose-300'
            }`}
          >
            {fmtUsd(result.grossPnl, true)}
          </div>
          <div className="mt-0.5 font-mono-num text-[11px] text-slate-500">
            {result.totalTrades} trades · Avg {fmtUsd(result.avgTradePnl, true)}
          </div>
        </div>

        {/* Fees & Cap Savings */}
        <div className="desk-card rounded-2xl p-3.5">
          <div className="flex items-center justify-between text-[11px] font-medium text-slate-400">
            <span>Total Fees (GST)</span>
            <Percent className="h-3.5 w-3.5 text-amber-400" />
          </div>
          <div className="mt-1 font-mono-num text-xl font-bold text-amber-300">
            -{fmtUsd(result.totalFees)}
          </div>
          <div className="mt-0.5 font-mono-num text-[11px] text-emerald-400/80">
            3.5% cap saved {fmtUsd(result.feeCapSavings)}
          </div>
        </div>

        {/* Slippage */}
        <div className="desk-card rounded-2xl p-3.5">
          <div className="flex items-center justify-between text-[11px] font-medium text-slate-400">
            <span>Total Slippage</span>
            <Activity className="h-3.5 w-3.5 text-orange-400" />
          </div>
          <div className="mt-1 font-mono-num text-xl font-bold text-orange-300">
            -{fmtUsd(result.totalSlippage)}
          </div>
          <div className="mt-0.5 font-mono-num text-[11px] text-slate-500">
            Drag: {fmtUsd(result.totalFees + result.totalSlippage)} total
          </div>
        </div>

        {/* Drawdown */}
        <div className="desk-card rounded-2xl p-3.5">
          <div className="flex items-center justify-between text-[11px] font-medium text-slate-400">
            <span>Max Drawdown</span>
            <ShieldAlert className="h-3.5 w-3.5 text-rose-400" />
          </div>
          <div className="mt-1 font-mono-num text-xl font-bold text-rose-300">
            {fmtPct(result.maxDrawdownPct, false)}
          </div>
          <div className="mt-0.5 font-mono-num text-[11px] text-slate-500">
            Intracycle {fmtPct(result.intracycleMaxDrawdownPct, false)}
          </div>
        </div>

        {/* Ratios / Exposure */}
        <div className="desk-card rounded-2xl p-3.5">
          <div className="flex items-center justify-between text-[11px] font-medium text-slate-400">
            <span>Sharpe · Win · Qty</span>
            <span className="font-mono-num text-[10px] text-cyan-300">
              PF {result.profitFactor >= 99 ? '∞' : result.profitFactor.toFixed(2)}
            </span>
          </div>
          <div className="mt-1 flex items-baseline gap-2 font-mono-num">
            <span className="text-xl font-bold text-cyan-300">{result.sharpe.toFixed(2)}</span>
            <span className="text-xs text-slate-400">WR {result.winRatePct.toFixed(1)}%</span>
          </div>
          <div className="mt-0.5 font-mono-num text-[11px] text-slate-500">
            Margin ~{fmtUsd(result.estimatedMarginUsd)} · {result.qtyContracts} lots
          </div>
        </div>
      </div>

      {/* Gross -> Fees -> Slippage -> Net Waterfall Bar */}
      <div className="desk-card rounded-2xl px-4 py-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-medium text-slate-300">Cost Drag Waterfall (Gross → Net)</span>
          <span className="font-mono-num text-[11px] text-slate-400">
            Notional / lot: <span className="text-slate-200">{result.contractValue} {result.asset}</span>{' '}
            ({fmtUsd(result.notionalPerUnitUsd)}) · Worst trade:{' '}
            <span className="text-rose-300">{fmtUsd(result.worstTradePnl, true)}</span> · Best:{' '}
            <span className="text-emerald-300">{fmtUsd(result.bestTradePnl, true)}</span>
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
          {[
            {
              label: '1. Gross PnL',
              val: fmtUsd(result.grossPnl, true),
              w: barW(result.grossPnl),
              color: isGrossPos ? 'bg-cyan-400' : 'bg-rose-400',
              text: isGrossPos ? 'text-cyan-300' : 'text-rose-300',
            },
            {
              label: '2. Exchange Fees',
              val: `-${fmtUsd(result.totalFees)}`,
              w: barW(result.totalFees),
              color: 'bg-amber-400',
              text: 'text-amber-300',
            },
            {
              label: '3. Bid-Ask Slippage',
              val: `-${fmtUsd(result.totalSlippage)}`,
              w: barW(result.totalSlippage),
              color: 'bg-orange-400',
              text: 'text-orange-300',
            },
            {
              label: '4. Net Realized PnL',
              val: fmtUsd(result.netPnl, true),
              w: barW(result.netPnl),
              color: isNetPos ? 'bg-emerald-400' : 'bg-rose-500',
              text: isNetPos ? 'text-emerald-300' : 'text-rose-300',
            },
          ].map((item) => (
            <div key={item.label} className="rounded-xl border border-white/5 bg-[#090d14]/80 px-3 py-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-400">{item.label}</span>
                <span className={`font-mono-num font-semibold ${item.text}`}>{item.val}</span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/5">
                <div className={`h-full rounded-full ${item.color}`} style={{ width: item.w }} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
