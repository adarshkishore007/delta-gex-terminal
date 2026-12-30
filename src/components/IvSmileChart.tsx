import React, { useMemo } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { TrendingUp } from 'lucide-react';
import { AssetSymbol, GexAnalysis } from '../types';
import { ASSETS, fmtPct, fmtStrike } from '../lib/format';

interface Props {
  asset: AssetSymbol;
  analysis: GexAnalysis;
  height?: number;
}

export const IvSmileChart: React.FC<Props> = ({ asset, analysis, height = 250 }) => {
  const cfg = ASSETS[asset];

  const data = useMemo(() => {
    const spot = analysis.spot || 1;
    return analysis.byStrike
      .filter((r) => {
        const dist = Math.abs((r.strike - spot) / spot) * 100;
        return dist <= 12 && (r.callIv != null || r.putIv != null);
      })
      .map((r) => ({
        strike: r.strike,
        strikeLabel: fmtStrike(r.strike, asset),
        callIv: r.callIv != null ? Number(r.callIv.toFixed(2)) : null,
        putIv: r.putIv != null ? Number(r.putIv.toFixed(2)) : null,
      }));
  }, [analysis.byStrike, analysis.spot, asset]);

  const spotLabel = useMemo(() => {
    if (!data.length) return undefined;
    return data.reduce((best, r) =>
      Math.abs(r.strike - analysis.spot) < Math.abs(best.strike - analysis.spot) ? r : best
    ).strikeLabel;
  }, [data, analysis.spot]);

  return (
    <div className={`${cfg.cardClass} rounded-2xl p-4`}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div
            className="flex h-7 w-7 items-center justify-center rounded-lg border"
            style={{ backgroundColor: cfg.accentSoft, borderColor: `${cfg.accentHex}44` }}
          >
            <TrendingUp className="h-3.5 w-3.5" style={{ color: cfg.accentHex }} />
          </div>
          <div>
            <h3 className="font-display text-sm font-semibold text-white">IV Smile & Put/Call Skew</h3>
            <p className="text-[11px] text-slate-400">
              ATM IV:{' '}
              <span className="font-mono-num text-white">
                {analysis.atmIvPct != null ? `${analysis.atmIvPct.toFixed(1)}%` : '—'}
              </span>{' '}
              · 25Δ Skew (P−C):{' '}
              <span
                className={`font-mono-num ${
                  (analysis.skew25dPct ?? 0) > 0 ? 'text-rose-300' : 'text-emerald-300'
                }`}
              >
                {analysis.skew25dPct != null ? fmtPct(analysis.skew25dPct, 2) : '—'}
              </span>
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3 text-[11px]">
          <span className="inline-flex items-center gap-1.5 text-cyan-300">
            <span className="h-2 w-2 rounded-full bg-cyan-400" /> Call IV
          </span>
          <span className="inline-flex items-center gap-1.5 text-rose-300">
            <span className="h-2 w-2 rounded-full bg-rose-400" /> Put IV
          </span>
        </div>
      </div>

      <div style={{ height }} className="w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 10, right: 12, left: 0, bottom: 16 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.08)" vertical={false} />
            <XAxis
              dataKey="strikeLabel"
              tick={{ fill: '#94A3B8', fontSize: 10, fontFamily: 'JetBrains Mono' }}
              angle={-30}
              textAnchor="end"
              height={42}
            />
            <YAxis
              tickFormatter={(v) => `${v}%`}
              tick={{ fill: '#94A3B8', fontSize: 10, fontFamily: 'JetBrains Mono' }}
              width={48}
              domain={['auto', 'auto']}
            />
            <Tooltip
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const d = payload[0].payload;
                return (
                  <div className="rounded-xl border border-white/15 bg-[#0D1118]/95 p-2.5 font-mono-num text-[11px] shadow-xl">
                    <div className="mb-1 font-bold text-white">Strike {d.strikeLabel}</div>
                    <div className="flex justify-between gap-4">
                      <span className="text-slate-400">Call IV</span>
                      <span className="text-cyan-300">{d.callIv != null ? `${d.callIv}%` : '—'}</span>
                    </div>
                    <div className="flex justify-between gap-4">
                      <span className="text-slate-400">Put IV</span>
                      <span className="text-rose-300">{d.putIv != null ? `${d.putIv}%` : '—'}</span>
                    </div>
                  </div>
                );
              }}
            />
            {spotLabel && (
              <ReferenceLine
                x={spotLabel}
                stroke={cfg.accentHex}
                strokeDasharray="4 3"
                label={{ value: 'ATM', position: 'top', fill: cfg.accentHex, fontSize: 9 }}
              />
            )}
            <Line
              type="monotone"
              dataKey="callIv"
              stroke="#22D3EE"
              strokeWidth={2}
              dot={{ r: 2.5 }}
              connectNulls
            />
            <Line
              type="monotone"
              dataKey="putIv"
              stroke="#FB7185"
              strokeWidth={2}
              dot={{ r: 2.5 }}
              connectNulls
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};
