import React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CalendarDays } from 'lucide-react';
import { AssetSymbol, GexAnalysis } from '../types';
import { ASSETS, fmtPrice, fmtUsdCompact } from '../lib/format';

interface Props {
  asset: AssetSymbol;
  analysis: GexAnalysis;
  onSelectExpiry: (expiry: string) => void;
  height?: number;
}

export const ExpiryBreakdownChart: React.FC<Props> = ({
  asset,
  analysis,
  onSelectExpiry,
  height = 240,
}) => {
  const cfg = ASSETS[asset];

  return (
    <div className={`${cfg.cardClass} rounded-2xl p-4`}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div
            className="flex h-7 w-7 items-center justify-center rounded-lg border"
            style={{ backgroundColor: cfg.accentSoft, borderColor: `${cfg.accentHex}44` }}
          >
            <CalendarDays className="h-3.5 w-3.5" style={{ color: cfg.accentHex }} />
          </div>
          <div>
            <h3 className="font-display text-sm font-semibold text-white">GEX by Expiry</h3>
            <p className="text-[11px] text-slate-400">
              Click any bar to isolate that expiry · Front expiry holds{' '}
              <span className="font-mono-num text-white">{analysis.frontDominancePct.toFixed(1)}%</span> of gross γ
            </p>
          </div>
        </div>
        {analysis.selectedExpiry !== 'ALL' && (
          <button
            onClick={() => onSelectExpiry('ALL')}
            className="rounded-md border border-white/10 bg-white/5 px-2 py-0.5 text-[11px] text-slate-300 hover:bg-white/10"
          >
            Reset to All
          </button>
        )}
      </div>

      <div style={{ height }} className="w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={analysis.byExpiry}
            margin={{ top: 10, right: 8, left: 0, bottom: 4 }}
            onClick={(state) => {
              const label = state?.activeLabel;
              const match = analysis.byExpiry.find((e) => e.expiryLabel === label);
              if (match) {
                onSelectExpiry(
                  analysis.selectedExpiry === match.expiryDate ? 'ALL' : match.expiryDate
                );
              }
            }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.08)" vertical={false} />
            <XAxis
              dataKey="expiryLabel"
              tick={{ fill: '#94A3B8', fontSize: 10, fontFamily: 'JetBrains Mono' }}
            />
            <YAxis
              tickFormatter={(v) => fmtUsdCompact(v)}
              tick={{ fill: '#94A3B8', fontSize: 10, fontFamily: 'JetBrains Mono' }}
              width={58}
            />
            <ReferenceLine y={0} stroke="rgba(148,163,184,0.28)" />
            <Tooltip
              cursor={{ fill: 'rgba(255,255,255,0.04)' }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const e = payload[0].payload;
                return (
                  <div className="rounded-xl border border-white/15 bg-[#0D1118]/95 p-2.5 font-mono-num text-[11px] shadow-xl">
                    <div className="mb-1 flex items-center justify-between gap-4 border-b border-white/10 pb-1">
                      <span className="font-bold text-white">{e.expiryDate}</span>
                      <span className="text-slate-400">{e.dteDays.toFixed(1)}d</span>
                    </div>
                    <div className="grid grid-cols-2 gap-x-4 gap-y-0.5">
                      <span className="text-slate-400">Net GEX</span>
                      <span className={`text-right ${e.netGex >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {fmtUsdCompact(e.netGex, true)}
                      </span>
                      <span className="text-slate-400">Call GEX</span>
                      <span className="text-right text-emerald-300">{fmtUsdCompact(e.callGex, true)}</span>
                      <span className="text-slate-400">Put GEX</span>
                      <span className="text-right text-rose-300">{fmtUsdCompact(e.putGex, true)}</span>
                      <span className="text-slate-400">Share of γ</span>
                      <span className="text-right text-amber-300">{e.shareOfAbsGex.toFixed(1)}%</span>
                      <span className="text-slate-400">Max Pain</span>
                      <span className="text-right text-violet-300">{fmtPrice(e.maxPain, asset)}</span>
                      <span className="text-slate-400">1D EM</span>
                      <span className="text-right text-sky-300">±{e.expectedMovePct?.toFixed(2) ?? '—'}%</span>
                    </div>
                  </div>
                );
              }}
            />
            <Bar dataKey="netGex" radius={[4, 4, 0, 0]} maxBarSize={42} className="cursor-pointer">
              {analysis.byExpiry.map((entry) => {
                const selected = analysis.selectedExpiry === entry.expiryDate;
                return (
                  <Cell
                    key={entry.expiryDate}
                    fill={entry.netGex >= 0 ? '#10B981' : '#F43F5E'}
                    fillOpacity={analysis.selectedExpiry === 'ALL' || selected ? 0.88 : 0.25}
                    stroke={selected ? '#FFFFFF' : 'none'}
                    strokeWidth={1.5}
                  />
                );
              })}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};
