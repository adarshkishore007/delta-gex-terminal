import React, { useMemo, useState } from 'react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3 } from 'lucide-react';
import { AssetSymbol, GexAnalysis, StrikeGexRow } from '../types';
import { ASSETS, fmtStrike, fmtUsdCompact } from '../lib/format';

interface Props {
  asset: AssetSymbol;
  analysis: GexAnalysis;
  height?: number;
  title?: string;
}

type HistogramTab = 'net' | 'split' | 'cum';
type ZoomRange = 4 | 8 | 15 | 100;

export const GexHistogramChart: React.FC<Props> = ({
  asset,
  analysis,
  height = 360,
  title = 'GEX Histogram by Strike',
}) => {
  const cfg = ASSETS[asset];
  const [tab, setTab] = useState<HistogramTab>('net');
  const [zoom, setZoom] = useState<ZoomRange>(8);

  const chartData = useMemo(() => {
    const spot = analysis.spot || 1;
    const filtered =
      zoom === 100
        ? analysis.byStrike.filter((r) => r.absGex > 0)
        : analysis.byStrike.filter((r) => {
            const distPct = Math.abs((r.strike - spot) / spot) * 100;
            return distPct <= zoom && (r.absGex > 0 || r.totalOi > 0);
          });

    // If too sparse, expand automatically
    const src = filtered.length >= 6 ? filtered : analysis.byStrike.filter((r) => r.absGex > 0);
    return src.map((r) => ({
      ...r,
      strikeLabel: fmtStrike(r.strike, asset),
    }));
  }, [analysis.byStrike, analysis.spot, asset, zoom]);

  // Closest strike label for spot/flip reference lines
  const nearestStrikeLabel = (price: number | null | undefined) => {
    if (price == null || !chartData.length) return undefined;
    let best = chartData[0];
    let bestDist = Infinity;
    for (const row of chartData) {
      const d = Math.abs(row.strike - price);
      if (d < bestDist) {
        bestDist = d;
        best = row;
      }
    }
    return best.strikeLabel;
  };

  const spotRef = nearestStrikeLabel(analysis.spot);
  const flipRef = nearestStrikeLabel(analysis.gammaFlip);

  const renderTooltip = ({ active, payload }: { active?: boolean; payload?: Array<{ payload: StrikeGexRow & { strikeLabel: string } }> }) => {
    if (!active || !payload || !payload.length) return null;
    const d = payload[0].payload;
    return (
      <div className="rounded-xl border border-white/15 bg-[#0D1118]/95 p-3 shadow-2xl backdrop-blur-md">
        <div className="mb-1.5 flex items-center justify-between gap-4 border-b border-white/10 pb-1">
          <span className="font-mono-num text-xs font-bold text-white">Strike {d.strikeLabel}</span>
          <span
            className={`rounded px-1.5 py-0.5 font-mono-num text-[10px] font-semibold ${
              d.netGex >= 0 ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'
            }`}
          >
            {fmtUsdCompact(d.netGex, true)}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-1 font-mono-num text-[11px]">
          <span className="text-slate-400">Call GEX</span>
          <span className="text-right text-emerald-400">{fmtUsdCompact(d.callGex, true)}</span>
          <span className="text-slate-400">Put GEX</span>
          <span className="text-right text-rose-400">{fmtUsdCompact(d.putGex, true)}</span>
          <span className="text-slate-400">Cum Net</span>
          <span className="text-right text-sky-300">{fmtUsdCompact(d.cumNetGex, true)}</span>
          <span className="text-slate-400">Call OI</span>
          <span className="text-right text-slate-200">{d.callOi.toFixed(2)} {asset}</span>
          <span className="text-slate-400">Put OI</span>
          <span className="text-right text-slate-200">{d.putOi.toFixed(2)} {asset}</span>
          {(d.callIv != null || d.putIv != null) && (
            <>
              <span className="text-slate-400">C / P IV</span>
              <span className="text-right text-amber-200">
                {d.callIv?.toFixed(1) ?? '—'}% / {d.putIv?.toFixed(1) ?? '—'}%
              </span>
            </>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className={`${cfg.cardClass} rounded-2xl p-4`}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div
            className="flex h-7 w-7 items-center justify-center rounded-lg border"
            style={{ backgroundColor: cfg.accentSoft, borderColor: `${cfg.accentHex}44` }}
          >
            <BarChart3 className="h-3.5 w-3.5" style={{ color: cfg.accentHex }} />
          </div>
          <div>
            <h3 className="font-display text-sm font-semibold text-white">{title}</h3>
            <p className="text-[11px] text-slate-400">
              USD dealer hedge per 1% spot move · {analysis.weightMode.toUpperCase()} weighted ·{' '}
              {analysis.selectedExpiry === 'ALL' ? 'All Expiries' : analysis.selectedExpiry}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Histogram mode tabs */}
          <div className="flex rounded-lg border border-white/10 bg-black/30 p-0.5">
            {(
              [
                ['net', 'Net GEX'],
                ['split', 'Call vs Put'],
                ['cum', 'Cumulative'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                onClick={() => setTab(id)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
                  tab === id ? 'bg-white/15 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Zoom range */}
          <div className="flex rounded-lg border border-white/10 bg-black/30 p-0.5">
            {([4, 8, 15, 100] as ZoomRange[]).map((z) => (
              <button
                key={z}
                onClick={() => setZoom(z)}
                className={`rounded-md px-2 py-1 font-mono-num text-[10px] font-medium transition ${
                  zoom === z ? 'bg-white/15 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {z === 100 ? 'ALL' : `±${z}%`}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div style={{ height }} className="w-full">
        <ResponsiveContainer width="100%" height="100%">
          {tab === 'net' ? (
            <BarChart data={chartData} margin={{ top: 14, right: 12, left: 0, bottom: 18 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.08)" vertical={false} />
              <XAxis
                dataKey="strikeLabel"
                tick={{ fill: '#94A3B8', fontSize: 10, fontFamily: 'JetBrains Mono' }}
                angle={-35}
                textAnchor="end"
                height={48}
                interval="preserveStartEnd"
              />
              <YAxis
                tickFormatter={(v) => fmtUsdCompact(v)}
                tick={{ fill: '#94A3B8', fontSize: 10, fontFamily: 'JetBrains Mono' }}
                width={62}
              />
              <Tooltip content={renderTooltip as never} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
              <ReferenceLine y={0} stroke="rgba(148,163,184,0.3)" />
              {spotRef && (
                <ReferenceLine
                  x={spotRef}
                  stroke={cfg.accentHex}
                  strokeDasharray="4 3"
                  strokeWidth={2}
                  label={{ value: 'SPOT', position: 'top', fill: cfg.accentHex, fontSize: 10, fontWeight: 700 }}
                />
              )}
              {flipRef && flipRef !== spotRef && (
                <ReferenceLine
                  x={flipRef}
                  stroke="#FBBF24"
                  strokeDasharray="2 3"
                  label={{ value: 'γ FLIP', position: 'top', fill: '#FBBF24', fontSize: 9 }}
                />
              )}
              <Bar dataKey="netGex" radius={[3, 3, 0, 0]} maxBarSize={28}>
                {chartData.map((entry) => (
                  <Cell
                    key={entry.strike}
                    fill={entry.netGex >= 0 ? '#10B981' : '#F43F5E'}
                    fillOpacity={
                      entry.strike === analysis.callWall?.strike || entry.strike === analysis.putWall?.strike
                        ? 1
                        : 0.78
                    }
                    stroke={
                      entry.strike === analysis.callWall?.strike
                        ? '#6EE7B7'
                        : entry.strike === analysis.putWall?.strike
                        ? '#FDA4AF'
                        : 'none'
                    }
                    strokeWidth={1.5}
                  />
                ))}
              </Bar>
            </BarChart>
          ) : tab === 'split' ? (
            <BarChart data={chartData} margin={{ top: 14, right: 12, left: 0, bottom: 18 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.08)" vertical={false} />
              <XAxis
                dataKey="strikeLabel"
                tick={{ fill: '#94A3B8', fontSize: 10, fontFamily: 'JetBrains Mono' }}
                angle={-35}
                textAnchor="end"
                height={48}
                interval="preserveStartEnd"
              />
              <YAxis
                tickFormatter={(v) => fmtUsdCompact(v)}
                tick={{ fill: '#94A3B8', fontSize: 10, fontFamily: 'JetBrains Mono' }}
                width={62}
              />
              <Tooltip content={renderTooltip as never} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
              <ReferenceLine y={0} stroke="rgba(148,163,184,0.3)" />
              {spotRef && (
                <ReferenceLine
                  x={spotRef}
                  stroke={cfg.accentHex}
                  strokeDasharray="4 3"
                  strokeWidth={2}
                  label={{ value: 'SPOT', position: 'top', fill: cfg.accentHex, fontSize: 10, fontWeight: 700 }}
                />
              )}
              <Bar dataKey="callGex" name="Call GEX" fill="#10B981" fillOpacity={0.85} radius={[3, 3, 0, 0]} maxBarSize={22} />
              <Bar dataKey="putGex" name="Put GEX" fill="#F43F5E" fillOpacity={0.85} radius={[0, 0, 3, 3]} maxBarSize={22} />
            </BarChart>
          ) : (
            <ComposedChart data={chartData} margin={{ top: 14, right: 12, left: 0, bottom: 18 }}>
              <defs>
                <linearGradient id={`cumGrad-${asset}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={cfg.accentHex} stopOpacity={0.38} />
                  <stop offset="95%" stopColor={cfg.accentHex} stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.08)" vertical={false} />
              <XAxis
                dataKey="strikeLabel"
                tick={{ fill: '#94A3B8', fontSize: 10, fontFamily: 'JetBrains Mono' }}
                angle={-35}
                textAnchor="end"
                height={48}
                interval="preserveStartEnd"
              />
              <YAxis
                tickFormatter={(v) => fmtUsdCompact(v)}
                tick={{ fill: '#94A3B8', fontSize: 10, fontFamily: 'JetBrains Mono' }}
                width={62}
              />
              <Tooltip content={renderTooltip as never} />
              <ReferenceLine y={0} stroke="rgba(148,163,184,0.35)" />
              {spotRef && (
                <ReferenceLine
                  x={spotRef}
                  stroke={cfg.accentHex}
                  strokeDasharray="4 3"
                  label={{ value: 'SPOT', position: 'top', fill: cfg.accentHex, fontSize: 10, fontWeight: 700 }}
                />
              )}
              <Bar dataKey="netGex" maxBarSize={14} fillOpacity={0.35}>
                {chartData.map((entry) => (
                  <Cell key={entry.strike} fill={entry.netGex >= 0 ? '#10B981' : '#F43F5E'} />
                ))}
              </Bar>
              <Area
                type="monotone"
                dataKey="cumNetGex"
                stroke={cfg.accentHex}
                strokeWidth={2.2}
                fill={`url(#cumGrad-${asset})`}
              />
            </ComposedChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  );
};
