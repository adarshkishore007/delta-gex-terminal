import React from 'react';
import { Award, TrendingUp } from 'lucide-react';
import type { FuturesStrategyBacktest } from '../../lib/smartMoneyEngine';

interface FuturesBacktestTableProps {
  backtests: FuturesStrategyBacktest[];
  asset: string;
}

const Sparkline: React.FC<{ data: Array<{ equity: number }>; positive: boolean }> = ({
  data,
  positive,
}) => {
  if (data.length < 2) return <span className="text-slate-600">—</span>;
  const step = Math.max(1, Math.floor(data.length / 40));
  const pts = data.filter((_, i) => i % step === 0 || i === data.length - 1);
  const vals = pts.map((d) => d.equity);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const rng = Math.max(1e-6, max - min);
  const w = 110;
  const h = 28;
  const d = pts
    .map((p, i) => {
      const x = (i / Math.max(1, pts.length - 1)) * w;
      const y = h - 3 - ((p.equity - min) / rng) * (h - 6);
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  return (
    <svg width={w} height={h} className="overflow-visible">
      <path d={d} fill="none" stroke={positive ? '#34d399' : '#fb7185'} strokeWidth="1.6" />
    </svg>
  );
};

export const FuturesBacktestTable: React.FC<FuturesBacktestTableProps> = ({
  backtests,
  asset,
}) => {
  return (
    <div className="desk-card overflow-hidden rounded-2xl">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <TrendingUp className="h-4 w-4 text-emerald-400" />
          {asset} Perpetual Futures Strategy Backtests (~1Y Live Delta India Candles)
        </div>
        <span className="text-[11px] text-slate-400">
          Net of exact Delta India taker fees ({asset === 'XAUT' ? '0.01%' : '0.05%'}) + 18% GST + funding drag + slippage
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[920px] border-collapse text-left text-xs">
          <thead className="bg-[#090d14]/90 text-[10px] uppercase tracking-wider text-slate-400">
            <tr>
              <th className="px-3 py-2.5">Strategy</th>
              <th className="px-3 py-2.5">Equity Curve</th>
              <th className="px-3 py-2.5 text-right">Net Ret %</th>
              <th className="px-3 py-2.5 text-right">Ann %</th>
              <th className="px-3 py-2.5 text-right">Max DD %</th>
              <th className="px-3 py-2.5 text-right">Sharpe</th>
              <th className="px-3 py-2.5 text-right">PF</th>
              <th className="px-3 py-2.5 text-right">Win %</th>
              <th className="px-3 py-2.5 text-right">Trades</th>
              <th className="px-3 py-2.5 text-right">Fees %</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5 font-mono-num">
            {backtests.map((b) => (
              <tr
                key={b.id}
                className={
                  b.isRecommended ? 'bg-amber-500/[0.06] hover:bg-amber-500/10' : 'hover:bg-white/[0.03]'
                }
              >
                <td className="px-3 py-2.5 font-sans">
                  <div className="flex items-center gap-1.5 font-semibold text-slate-100">
                    {b.name}
                    {b.isRecommended && (
                      <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                        <Award className="h-3 w-3" /> Top
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-400">{b.subtitle}</div>
                </td>
                <td className="px-3 py-2.5">
                  <Sparkline data={b.equityCurve} positive={b.netReturnPct >= 0} />
                </td>
                <td
                  className={`px-3 py-2.5 text-right font-semibold ${
                    b.netReturnPct >= 0 ? 'text-emerald-300' : 'text-rose-300'
                  }`}
                >
                  {b.netReturnPct >= 0 ? '+' : ''}
                  {b.netReturnPct.toFixed(2)}%
                </td>
                <td className="px-3 py-2.5 text-right text-slate-300">
                  {b.annualizedReturnPct >= 0 ? '+' : ''}
                  {b.annualizedReturnPct.toFixed(1)}%
                </td>
                <td className="px-3 py-2.5 text-right text-rose-300">
                  {b.maxDrawdownPct.toFixed(2)}%
                </td>
                <td
                  className={`px-3 py-2.5 text-right font-semibold ${
                    b.sharpe >= 1 ? 'text-cyan-300' : b.sharpe >= 0 ? 'text-slate-200' : 'text-rose-400'
                  }`}
                >
                  {b.sharpe.toFixed(2)}
                </td>
                <td className="px-3 py-2.5 text-right text-slate-300">
                  {b.profitFactor >= 99 ? '∞' : b.profitFactor.toFixed(2)}
                </td>
                <td className="px-3 py-2.5 text-right text-slate-300">
                  {b.winRatePct.toFixed(1)}%
                </td>
                <td className="px-3 py-2.5 text-right text-slate-400">{b.totalTrades}</td>
                <td className="px-3 py-2.5 text-right text-amber-300">
                  {b.totalFeesPct.toFixed(2)}%
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="border-t border-white/10 bg-[#090d14]/60 px-4 py-2 text-[11px] text-slate-500">
        Disclaimer: Historical backtests use daily Delta Exchange India candles and simulated
        signals; past performance does not guarantee future results. Always verify liquidity,
        funding, and stop-loss sizing before placing live futures orders.
      </div>
    </div>
  );
};
