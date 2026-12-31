import React, { useMemo, useState } from 'react';
import {
  BookmarkPlus,
  Download,
  RefreshCw,
  Trash2,
  Trophy,
} from 'lucide-react';
import {
  computePredictionStats,
  exportPredictionsCsv,
  type PredictionRecord,
  type PredictionStatus,
} from '../../lib/optionsPredictions';
import type { SmartMoneyAsset } from '../../lib/smartMoneyEngine';

interface PredictionResultsPanelProps {
  records: PredictionRecord[];
  activeAsset: SmartMoneyAsset;
  onLogAllCurrent: () => void;
  onEvaluateLive: () => void;
  onDelete: (id: string) => void;
  onClear: () => void;
}

const fmtUsd = (v: number, sign = false) =>
  `${v < 0 ? '-' : sign && v > 0 ? '+' : ''}$${Math.abs(v).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const STATUS_STYLE: Record<PredictionStatus, string> = {
  OPEN: 'border-cyan-500/35 bg-cyan-500/15 text-cyan-300',
  HIT_TP: 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300',
  HIT_SL: 'border-rose-500/35 bg-rose-500/15 text-rose-300',
  EXPIRED: 'border-amber-500/35 bg-amber-500/15 text-amber-300',
};

export const PredictionResultsPanel: React.FC<PredictionResultsPanelProps> = ({
  records,
  activeAsset,
  onLogAllCurrent,
  onEvaluateLive,
  onDelete,
  onClear,
}) => {
  const [assetFilter, setAssetFilter] = useState<'ALL' | SmartMoneyAsset>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | PredictionStatus>('ALL');

  const filtered = useMemo(() => {
    return records.filter((r) => {
      if (assetFilter !== 'ALL' && r.asset !== assetFilter) return false;
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      return true;
    });
  }, [records, assetFilter, statusFilter]);

  const stats = useMemo(
    () => computePredictionStats(records, assetFilter === 'ALL' ? undefined : assetFilter),
    [records, assetFilter]
  );

  const handleExport = () => {
    const csv = exportPredictionsCsv(filtered);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `delta_prediction_ledger_${assetFilter.toLowerCase()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        <div className="desk-card rounded-2xl p-3">
          <div className="text-[10px] uppercase text-slate-400">Total Logged</div>
          <div className="mt-1 font-mono-num text-xl font-bold text-white">{stats.total}</div>
        </div>
        <div className="desk-card rounded-2xl p-3">
          <div className="text-[10px] uppercase text-slate-400">Open</div>
          <div className="mt-1 font-mono-num text-xl font-bold text-cyan-300">{stats.open}</div>
        </div>
        <div className="desk-card rounded-2xl p-3">
          <div className="text-[10px] uppercase text-slate-400">Wins / Losses</div>
          <div className="mt-1 font-mono-num text-xl font-bold text-slate-100">
            <span className="text-emerald-300">{stats.wins}</span>
            <span className="mx-1 text-slate-600">/</span>
            <span className="text-rose-300">{stats.losses}</span>
          </div>
        </div>
        <div className="desk-card rounded-2xl p-3">
          <div className="text-[10px] uppercase text-slate-400">Win Rate</div>
          <div className="mt-1 font-mono-num text-xl font-bold text-amber-300">
            {stats.winRatePct.toFixed(1)}%
          </div>
        </div>
        <div className="desk-card rounded-2xl p-3">
          <div className="text-[10px] uppercase text-slate-400">Total PnL $</div>
          <div
            className={`mt-1 font-mono-num text-xl font-bold ${
              stats.totalPnlUsd >= 0 ? 'text-emerald-300' : 'text-rose-300'
            }`}
          >
            {fmtUsd(stats.totalPnlUsd, true)}
          </div>
          <div className="font-mono-num text-[10px] text-slate-500">
            R {fmtUsd(stats.realizedPnlUsd, true)} · U {fmtUsd(stats.unrealizedPnlUsd, true)}
          </div>
        </div>
        <div className="desk-card rounded-2xl p-3">
          <div className="text-[10px] uppercase text-slate-400">Best / Worst</div>
          <div className="mt-1 font-mono-num text-xs font-semibold">
            <div className="text-emerald-300">{fmtUsd(stats.bestPnlUsd, true)}</div>
            <div className="text-rose-300">{fmtUsd(stats.worstPnlUsd, true)}</div>
          </div>
        </div>
      </div>

      {/* Action & Filter Bar */}
      <div className="desk-card overflow-hidden rounded-2xl">
        <div className="flex flex-col gap-3 border-b border-white/10 px-4 py-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Trophy className="h-4 w-4 text-amber-400" />
            Live Forward Prediction Ledger &amp; Results
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={onLogAllCurrent}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/25"
            >
              <BookmarkPlus className="h-3.5 w-3.5" />
              Log Top {activeAsset} Predictions Now
            </button>
            <button
              onClick={onEvaluateLive}
              className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/25"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Re-Evaluate Live
            </button>
            <button
              onClick={handleExport}
              disabled={filtered.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/10 disabled:opacity-40"
            >
              <Download className="h-3.5 w-3.5" />
              CSV
            </button>
            <button
              onClick={onClear}
              disabled={records.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/25 bg-rose-500/10 px-2.5 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20 disabled:opacity-40"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/5 bg-[#090d14]/60 px-4 py-2">
          <div className="flex flex-wrap gap-1">
            {(['ALL', 'BTC', 'XAUT', 'ETH'] as const).map((a) => (
              <button
                key={a}
                onClick={() => setAssetFilter(a)}
                className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition ${
                  assetFilter === a
                    ? 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                    : 'border-white/10 text-slate-400 hover:text-slate-200'
                }`}
              >
                {a}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-1">
            {(['ALL', 'OPEN', 'HIT_TP', 'HIT_SL', 'EXPIRED'] as const).map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition ${
                  statusFilter === st
                    ? 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200'
                    : 'border-white/10 text-slate-400 hover:text-slate-200'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <div className="text-sm font-medium text-slate-200">
              No live predictions logged yet.
            </div>
            <p className="mx-auto mt-1 max-w-lg text-xs text-slate-500">
              This ledger uses zero fabricated historical records. Click{' '}
              <span className="text-amber-300">Log Top {activeAsset} Predictions Now</span> above
              (or <span className="text-amber-300">Log Prediction</span> on any options card) to
              start forward-tracking live Delta Exchange India PnL, TP/SL hits &amp; win rate.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] border-collapse text-left text-xs">
              <thead className="bg-[#090d14]/90 text-[10px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-3 py-2">Logged</th>
                  <th className="px-3 py-2">Asset / Kind</th>
                  <th className="px-3 py-2">Prediction</th>
                  <th className="px-3 py-2">Spot Entry → Live</th>
                  <th className="px-3 py-2 text-right">TP / SL $</th>
                  <th className="px-3 py-2 text-right">Live PnL</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Outcome Note</th>
                  <th className="px-3 py-2 text-right">Del</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 font-mono-num">
                {filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-white/[0.03]">
                    <td className="px-3 py-2 text-[10px] text-slate-400">
                      {r.loggedAt.slice(0, 16).replace('T', ' ')}
                    </td>
                    <td className="px-3 py-2">
                      <span className="font-semibold text-white">{r.asset}</span>{' '}
                      <span className="rounded bg-white/5 px-1 py-0.5 text-[9px] text-slate-400">
                        {r.kind}
                      </span>
                    </td>
                    <td className="px-3 py-2 font-sans">
                      <div className="font-medium text-slate-100">{r.title}</div>
                      <div className="text-[10px] text-slate-500">
                        {r.direction} · {r.entrySummary}
                      </div>
                    </td>
                    <td className="px-3 py-2 text-[11px] text-slate-300">
                      ${r.spotAtEntry.toLocaleString('en-US', { maximumFractionDigits: 1 })} → $
                      {r.currentSpot.toLocaleString('en-US', { maximumFractionDigits: 1 })}
                    </td>
                    <td className="px-3 py-2 text-right text-[11px]">
                      <span className="text-emerald-300">{fmtUsd(r.tpUsd, true)}</span>
                      <span className="mx-1 text-slate-600">/</span>
                      <span className="text-rose-300">{fmtUsd(r.slUsd, true)}</span>
                    </td>
                    <td className="px-3 py-2 text-right">
                      <div
                        className={`font-semibold ${
                          r.currentPnlUsd >= 0 ? 'text-emerald-300' : 'text-rose-300'
                        }`}
                      >
                        {fmtUsd(r.currentPnlUsd, true)}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {r.currentPnlPct >= 0 ? '+' : ''}
                        {r.currentPnlPct.toFixed(1)}%
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      <span className={`rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${STATUS_STYLE[r.status]}`}>
                        {r.status}
                      </span>
                    </td>
                    <td className="max-w-[220px] px-3 py-2 font-sans text-[11px] text-slate-400">
                      {r.outcomeNote}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <button
                        onClick={() => onDelete(r.id)}
                        className="rounded p-1 text-slate-500 hover:bg-rose-500/15 hover:text-rose-300"
                        title="Delete prediction"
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
    </div>
  );
};
