import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, Trophy } from 'lucide-react';
import type { LeaderboardRow } from '../../lib/optionsLabEngine';
import type { StrategyId } from '../../lib/optionsStrategyCatalog';

interface LeaderboardTableProps {
  rows: LeaderboardRow[];
  selectedStrategyId: StrategyId;
  onSelectRow: (strategyId: StrategyId) => void;
}

type SortKey =
  | 'netPnl'
  | 'netReturnPct'
  | 'sharpe'
  | 'calmar'
  | 'maxDrawdownPct'
  | 'profitFactor'
  | 'winRatePct'
  | 'totalFees';

const fmtUsd = (v: number, sign = false) =>
  `${v < 0 ? '-' : sign && v > 0 ? '+' : ''}$${Math.abs(v).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export const LeaderboardTable: React.FC<LeaderboardTableProps> = ({
  rows,
  selectedStrategyId,
  onSelectRow,
}) => {
  const [sortKey, setSortKey] = useState<SortKey>('sharpe');
  const [sortAsc, setSortAsc] = useState(false);

  const sorted = useMemo(() => {
    const copy = [...rows];
    copy.sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      return sortAsc ? av - bv : bv - av;
    });
    return copy;
  }, [rows, sortKey, sortAsc]);

  const toggleSort = (k: SortKey) => {
    if (sortKey === k) setSortAsc((v) => !v);
    else {
      setSortKey(k);
      setSortAsc(k === 'totalFees'); // default ascending for fees, descending for metrics
    }
  };

  const SortIcon = ({ k }: { k: SortKey }) => {
    if (sortKey !== k) return <ArrowUpDown className="h-3 w-3 opacity-35" />;
    return sortAsc ? (
      <ArrowUp className="h-3 w-3 text-cyan-300" />
    ) : (
      <ArrowDown className="h-3 w-3 text-cyan-300" />
    );
  };

  return (
    <div className="desk-card overflow-hidden rounded-2xl">
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <Trophy className="h-4 w-4 text-amber-400" />
          All-Strategy Leaderboard ({rows.length})
        </div>
        <span className="text-[11px] text-slate-400">
          Click any row to inspect full equity curve &amp; trade log
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[920px] border-collapse text-left text-xs">
          <thead className="bg-[#090d14]/90 text-[11px] uppercase tracking-wider text-slate-400">
            <tr>
              <th className="px-3 py-2.5">#</th>
              <th className="px-3 py-2.5">Strategy</th>
              <th className="px-3 py-2.5">Cat / Risk</th>
              <th className="cursor-pointer px-3 py-2.5 text-right" onClick={() => toggleSort('netPnl')}>
                <span className="inline-flex items-center gap-1">Net PnL <SortIcon k="netPnl" /></span>
              </th>
              <th className="cursor-pointer px-3 py-2.5 text-right" onClick={() => toggleSort('netReturnPct')}>
                <span className="inline-flex items-center gap-1">Ret % <SortIcon k="netReturnPct" /></span>
              </th>
              <th className="cursor-pointer px-3 py-2.5 text-right" onClick={() => toggleSort('maxDrawdownPct')}>
                <span className="inline-flex items-center gap-1">Max DD <SortIcon k="maxDrawdownPct" /></span>
              </th>
              <th className="cursor-pointer px-3 py-2.5 text-right" onClick={() => toggleSort('sharpe')}>
                <span className="inline-flex items-center gap-1">Sharpe <SortIcon k="sharpe" /></span>
              </th>
              <th className="cursor-pointer px-3 py-2.5 text-right" onClick={() => toggleSort('calmar')}>
                <span className="inline-flex items-center gap-1">Calmar <SortIcon k="calmar" /></span>
              </th>
              <th className="cursor-pointer px-3 py-2.5 text-right" onClick={() => toggleSort('profitFactor')}>
                <span className="inline-flex items-center gap-1">PF <SortIcon k="profitFactor" /></span>
              </th>
              <th className="cursor-pointer px-3 py-2.5 text-right" onClick={() => toggleSort('winRatePct')}>
                <span className="inline-flex items-center gap-1">WR % <SortIcon k="winRatePct" /></span>
              </th>
              <th className="cursor-pointer px-3 py-2.5 text-right" onClick={() => toggleSort('totalFees')}>
                <span className="inline-flex items-center gap-1">Fees <SortIcon k="totalFees" /></span>
              </th>
              <th className="px-3 py-2.5 text-right">Trades</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5 font-mono-num">
            {sorted.map((r, idx) => {
              const isSelected = r.strategyId === selectedStrategyId;
              return (
                <tr
                  key={r.strategyId}
                  onClick={() => onSelectRow(r.strategyId)}
                  className={`cursor-pointer transition ${
                    isSelected
                      ? 'bg-cyan-500/15 hover:bg-cyan-500/20'
                      : 'hover:bg-white/[0.04]'
                  }`}
                >
                  <td className="px-3 py-2 text-slate-500">{idx + 1}</td>
                  <td className="px-3 py-2 font-sans font-medium text-slate-100">
                    {r.strategyName}
                  </td>
                  <td className="px-3 py-2 font-sans text-[11px] text-slate-400">
                    {r.category} ·{' '}
                    <span
                      className={
                        r.riskProfile === 'defined'
                          ? 'text-emerald-400'
                          : r.riskProfile === 'undefined'
                          ? 'text-rose-400'
                          : 'text-amber-400'
                      }
                    >
                      {r.riskProfile}
                    </span>
                  </td>
                  <td
                    className={`px-3 py-2 text-right font-semibold ${
                      r.netPnl >= 0 ? 'text-emerald-300' : 'text-rose-300'
                    }`}
                  >
                    {fmtUsd(r.netPnl, true)}
                  </td>
                  <td
                    className={`px-3 py-2 text-right ${
                      r.netReturnPct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {r.netReturnPct >= 0 ? '+' : ''}
                    {r.netReturnPct.toFixed(2)}%
                  </td>
                  <td className="px-3 py-2 text-right text-rose-300">
                    {r.maxDrawdownPct.toFixed(2)}%
                  </td>
                  <td
                    className={`px-3 py-2 text-right font-semibold ${
                      r.sharpe >= 1 ? 'text-cyan-300' : r.sharpe >= 0 ? 'text-slate-200' : 'text-rose-400'
                    }`}
                  >
                    {r.sharpe.toFixed(2)}
                  </td>
                  <td className="px-3 py-2 text-right text-slate-300">{r.calmar.toFixed(2)}</td>
                  <td className="px-3 py-2 text-right text-slate-300">
                    {r.profitFactor >= 99 ? '∞' : r.profitFactor.toFixed(2)}
                  </td>
                  <td className="px-3 py-2 text-right text-slate-300">{r.winRatePct.toFixed(1)}%</td>
                  <td className="px-3 py-2 text-right text-amber-300">{fmtUsd(r.totalFees)}</td>
                  <td className="px-3 py-2 text-right text-slate-400">{r.totalTrades}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
