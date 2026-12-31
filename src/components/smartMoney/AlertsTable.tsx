import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Radar, Search } from 'lucide-react';
import type { OptionAlert, SideBias } from '../../lib/smartMoneyEngine';

interface AlertsTableProps {
  alerts: OptionAlert[];
  title?: string;
  compact?: boolean;
}

type SortField = 'anomalyScore' | 'markChangePct' | 'oiUsd' | 'volToOi' | 'turnoverUsd';

const fmtUsd = (v: number) => {
  const abs = Math.abs(v);
  if (abs >= 1e6) return `$${(abs / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `$${(abs / 1e3).toFixed(1)}K`;
  return `$${abs.toFixed(0)}`;
};

const BIAS_META: Record<SideBias, { label: string; cls: string }> = {
  call_buy: { label: 'Call Buy*', cls: 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300' },
  call_sell: { label: 'Call Sell*', cls: 'border-amber-500/35 bg-amber-500/15 text-amber-300' },
  put_buy: { label: 'Put Buy*', cls: 'border-rose-500/35 bg-rose-500/15 text-rose-300' },
  put_sell: { label: 'Put Sell*', cls: 'border-cyan-500/35 bg-cyan-500/15 text-cyan-300' },
};

export const AlertsTable: React.FC<AlertsTableProps> = ({
  alerts,
  title = 'Sudden Option Value, IV & OI Spike Alerts',
  compact = false,
}) => {
  const [typeFilter, setTypeFilter] = useState<'all' | 'call' | 'put'>('all');
  const [leanFilter, setLeanFilter] = useState<'all' | 'buy' | 'sell'>('all');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<SortField>('anomalyScore');
  const [sortAsc, setSortAsc] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = alerts.filter((a) => {
      if (typeFilter !== 'all' && a.type !== typeFilter) return false;
      if (leanFilter === 'buy' && !a.sideBias.endsWith('_buy')) return false;
      if (leanFilter === 'sell' && !a.sideBias.endsWith('_sell')) return false;
      if (
        q &&
        !a.symbol.toLowerCase().includes(q) &&
        !String(a.strike).includes(q) &&
        !a.whyValuable.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
    list.sort((a, b) => (sortAsc ? a[sortBy] - b[sortBy] : b[sortBy] - a[sortBy]));
    return compact ? list.slice(0, 6) : list.slice(0, 80);
  }, [alerts, typeFilter, leanFilter, search, sortBy, sortAsc, compact]);

  const toggleSort = (f: SortField) => {
    if (sortBy === f) setSortAsc((v) => !v);
    else {
      setSortBy(f);
      setSortAsc(false);
    }
  };

  const Arrow = ({ f }: { f: SortField }) =>
    sortBy === f ? (
      sortAsc ? (
        <ArrowUp className="h-3 w-3 text-cyan-300" />
      ) : (
        <ArrowDown className="h-3 w-3 text-cyan-300" />
      )
    ) : null;

  return (
    <div className="desk-card overflow-hidden rounded-2xl">
      <div className="flex flex-col gap-2 border-b border-white/10 px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-2">
          <Radar className="h-4 w-4 text-emerald-400" />
          <h3 className="font-display text-sm font-semibold text-white">{title}</h3>
          <span className="text-[10px] text-slate-500">(*inferred flow lean)</span>
        </div>

        {!compact && (
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Strike / symbol..."
                className="w-36 rounded-lg border border-white/10 bg-[#090d14] py-1 pl-7 pr-2 text-xs text-slate-200 placeholder:text-slate-500 focus:border-cyan-500/50 focus:outline-none"
              />
            </div>

            {(['all', 'call', 'put'] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTypeFilter(t)}
                className={`rounded-lg border px-2 py-1 text-[11px] font-medium capitalize transition ${
                  typeFilter === t
                    ? 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200'
                    : 'border-white/10 text-slate-400 hover:bg-white/5'
                }`}
              >
                {t}
              </button>
            ))}

            {(['all', 'buy', 'sell'] as const).map((l) => (
              <button
                key={l}
                onClick={() => setLeanFilter(l)}
                className={`rounded-lg border px-2 py-1 text-[11px] font-medium capitalize transition ${
                  leanFilter === l
                    ? 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                    : 'border-white/10 text-slate-400 hover:bg-white/5'
                }`}
              >
                {l === 'all' ? 'All Lean' : `${l} Lean`}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[980px] border-collapse text-left text-xs">
          <thead className="bg-[#090d14]/90 text-[10px] uppercase tracking-wider text-slate-400">
            <tr>
              <th className="cursor-pointer px-3 py-2" onClick={() => toggleSort('anomalyScore')}>
                <span className="inline-flex items-center gap-1">Score <Arrow f="anomalyScore" /></span>
              </th>
              <th className="px-3 py-2">Option</th>
              <th className="px-3 py-2">Flow Lean*</th>
              <th className="cursor-pointer px-3 py-2 text-right" onClick={() => toggleSort('markChangePct')}>
                <span className="inline-flex items-center gap-1">Mark / Chg <Arrow f="markChangePct" /></span>
              </th>
              <th className="px-3 py-2 text-right">IV / Δ</th>
              <th className="cursor-pointer px-3 py-2 text-right" onClick={() => toggleSort('oiUsd')}>
                <span className="inline-flex items-center gap-1">OI $ <Arrow f="oiUsd" /></span>
              </th>
              <th className="cursor-pointer px-3 py-2 text-right" onClick={() => toggleSort('volToOi')}>
                <span className="inline-flex items-center gap-1">Vol/OI <Arrow f="volToOi" /></span>
              </th>
              <th className="cursor-pointer px-3 py-2 text-right" onClick={() => toggleSort('turnoverUsd')}>
                <span className="inline-flex items-center gap-1">Turnover <Arrow f="turnoverUsd" /></span>
              </th>
              <th className="px-3 py-2">Why Valuable &amp; Futures Implication</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5 font-mono-num">
            {filtered.map((a) => {
              const bias = BIAS_META[a.sideBias];
              return (
                <tr key={a.symbol} className="align-top hover:bg-white/[0.03]">
                  <td className="px-3 py-2">
                    <span
                      className={`inline-flex rounded-md px-2 py-0.5 text-[11px] font-bold ${
                        a.anomalyScore >= 75
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : a.anomalyScore >= 55
                          ? 'bg-amber-500/20 text-amber-300'
                          : 'bg-white/10 text-slate-300'
                      }`}
                    >
                      {a.anomalyScore.toFixed(0)}
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    <div className="font-semibold text-slate-100">{a.symbol}</div>
                    <div className="text-[10px] text-slate-500">
                      {a.expiry} ({a.dte}d) · spr {a.spreadPct.toFixed(1)}%
                    </div>
                  </td>
                  <td className="px-3 py-2">
                    <span className={`inline-flex rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${bias.cls}`}>
                      {bias.label}
                    </span>
                    <div className="mt-0.5 text-[10px] text-slate-500">
                      conf {a.sideConfidence.toFixed(0)}%
                    </div>
                  </td>
                  <td className="px-3 py-2 text-right">
                    <div className="text-slate-100">${a.mark.toFixed(2)}</div>
                    <div
                      className={`text-[10px] ${
                        a.markChangePct > 0
                          ? 'text-emerald-400'
                          : a.markChangePct < 0
                          ? 'text-rose-400'
                          : 'text-slate-500'
                      }`}
                    >
                      {a.markChangePct >= 0 ? '+' : ''}
                      {a.markChangePct.toFixed(1)}%
                      {a.isLiveDelta ? ' (live)' : ''}
                    </div>
                  </td>
                  <td className="px-3 py-2 text-right">
                    <div className="text-cyan-300">{(a.iv * 100).toFixed(1)}%</div>
                    <div className="text-[10px] text-slate-400">Δ {a.delta.toFixed(2)}</div>
                  </td>
                  <td className="px-3 py-2 text-right text-slate-200">{fmtUsd(a.oiUsd)}</td>
                  <td className="px-3 py-2 text-right text-amber-300">{a.volToOi.toFixed(2)}x</td>
                  <td className="px-3 py-2 text-right text-slate-300">{fmtUsd(a.turnoverUsd)}</td>
                  <td className="max-w-sm px-3 py-2 font-sans text-[11px] leading-snug">
                    <div className="text-slate-200">{a.whyValuable}</div>
                    <div className="mt-0.5 text-cyan-300/90">{a.futuresImplication}</div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
