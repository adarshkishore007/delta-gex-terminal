import React, { useMemo, useState } from 'react';
import { Download, Search } from 'lucide-react';
import type { TradeRecord } from '../../lib/optionsLabEngine';

interface TradeLogTableProps {
  trades: TradeRecord[];
  filenamePrefix: string;
}

const fmtUsd = (v: number, sign = false) =>
  `${v < 0 ? '-' : sign && v > 0 ? '+' : ''}$${Math.abs(v).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export const TradeLogTable: React.FC<TradeLogTableProps> = ({ trades, filenamePrefix }) => {
  const [search, setSearch] = useState('');
  const [filterReason, setFilterReason] = useState<'all' | 'wins' | 'losses' | 'stop_loss'>('all');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return trades.filter((t) => {
      if (filterReason === 'wins' && t.netPnl <= 0) return false;
      if (filterReason === 'losses' && t.netPnl >= 0) return false;
      if (filterReason === 'stop_loss' && t.exitReason !== 'stop_loss') return false;
      if (!q) return true;
      return (
        t.entryDate.toLowerCase().includes(q) ||
        t.exitDate.toLowerCase().includes(q) ||
        t.strikesSummary.toLowerCase().includes(q) ||
        t.exitReason.toLowerCase().includes(q)
      );
    });
  }, [trades, search, filterReason]);

  const exportCsv = () => {
    const headers = [
      'id',
      'entryDate',
      'exitDate',
      'entrySpot',
      'exitSpot',
      'strikesSummary',
      'qtyContracts',
      'grossPnl',
      'fees',
      'feeCapSavings',
      'slippage',
      'netPnl',
      'returnOnCapitalPct',
      'exitReason',
    ];
    const lines = [
      headers.join(','),
      ...filtered.map((t) =>
        [
          t.id,
          `"${t.entryDate}"`,
          `"${t.exitDate}"`,
          t.entrySpot.toFixed(2),
          t.exitSpot.toFixed(2),
          `"${t.strikesSummary.replace(/"/g, '""')}"`,
          t.qtyContracts,
          t.grossPnl.toFixed(4),
          t.fees.toFixed(4),
          t.feeCapSavings.toFixed(4),
          t.slippage.toFixed(4),
          t.netPnl.toFixed(4),
          t.returnOnCapitalPct.toFixed(4),
          t.exitReason,
        ].join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${filenamePrefix}_trades.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const displayRows = filtered.slice(0, 250);

  return (
    <div className="desk-card overflow-hidden rounded-2xl">
      <div className="flex flex-col gap-2 border-b border-white/10 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter date, strike, reason..."
              className="rounded-lg border border-white/10 bg-[#090d14] py-1.5 pl-8 pr-3 text-xs text-slate-200 placeholder:text-slate-500 focus:border-cyan-500/50 focus:outline-none"
            />
          </div>

          {(['all', 'wins', 'losses', 'stop_loss'] as const).map((r) => (
            <button
              key={r}
              onClick={() => setFilterReason(r)}
              className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                filterReason === r
                  ? 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200'
                  : 'border-white/10 bg-transparent text-slate-400 hover:bg-white/5'
              }`}
            >
              {r === 'all' ? 'All' : r === 'wins' ? 'Wins' : r === 'losses' ? 'Losses' : 'Stop-Loss'}
            </button>
          ))}
        </div>

        <button
          onClick={exportCsv}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-white/10"
        >
          <Download className="h-3.5 w-3.5" />
          Export CSV ({filtered.length})
        </button>
      </div>

      <div className="max-h-[460px] overflow-auto">
        <table className="w-full min-w-[960px] border-collapse text-left text-xs">
          <thead className="sticky top-0 bg-[#090d14] text-[11px] uppercase tracking-wider text-slate-400">
            <tr>
              <th className="px-3 py-2">#</th>
              <th className="px-3 py-2">Entry → Exit</th>
              <th className="px-3 py-2">Spot</th>
              <th className="px-3 py-2">Strikes / Legs</th>
              <th className="px-3 py-2 text-right">Qty</th>
              <th className="px-3 py-2 text-right">Gross</th>
              <th className="px-3 py-2 text-right">Fees</th>
              <th className="px-3 py-2 text-right">Slippage</th>
              <th className="px-3 py-2 text-right">Net PnL</th>
              <th className="px-3 py-2">Reason</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5 font-mono-num">
            {displayRows.map((t) => (
              <tr key={t.id} className="hover:bg-white/[0.03]">
                <td className="px-3 py-1.5 text-slate-500">{t.id}</td>
                <td className="px-3 py-1.5 text-[11px] text-slate-300">
                  {t.entryDate} <span className="text-slate-600">→</span> {t.exitDate}
                </td>
                <td className="px-3 py-1.5 text-[11px] text-slate-400">
                  {t.entrySpot.toFixed(0)} → {t.exitSpot.toFixed(0)}
                </td>
                <td className="px-3 py-1.5 font-sans text-[11px] text-slate-300">
                  {t.strikesSummary}
                </td>
                <td className="px-3 py-1.5 text-right text-slate-300">{t.qtyContracts}</td>
                <td
                  className={`px-3 py-1.5 text-right ${
                    t.grossPnl >= 0 ? 'text-cyan-300' : 'text-rose-300'
                  }`}
                >
                  {fmtUsd(t.grossPnl, true)}
                </td>
                <td className="px-3 py-1.5 text-right text-amber-300">-{fmtUsd(t.fees)}</td>
                <td className="px-3 py-1.5 text-right text-orange-300">-{fmtUsd(t.slippage)}</td>
                <td
                  className={`px-3 py-1.5 text-right font-semibold ${
                    t.netPnl >= 0 ? 'text-emerald-300' : 'text-rose-300'
                  }`}
                >
                  {fmtUsd(t.netPnl, true)}
                </td>
                <td className="px-3 py-1.5 font-sans">
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                      t.exitReason === 'stop_loss'
                        ? 'bg-rose-500/15 text-rose-300'
                        : t.exitReason === 'take_profit'
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : t.exitReason === 'delta_hedge_expiry'
                        ? 'bg-cyan-500/15 text-cyan-300'
                        : 'bg-white/5 text-slate-400'
                    }`}
                  >
                    {t.exitReason}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {filtered.length > 250 && (
        <div className="border-t border-white/10 px-4 py-2 text-center text-[11px] text-slate-500">
          Showing first 250 of {filtered.length} trades. Use Export CSV for full history.
        </div>
      )}
    </div>
  );
};
