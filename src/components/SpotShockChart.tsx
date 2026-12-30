import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Sliders, Zap } from 'lucide-react';
import { AssetSymbol, GexAnalysis } from '../types';
import { ASSETS, fmtCoins, fmtPct, fmtPrice, fmtUsdCompact } from '../lib/format';

interface Props {
  asset: AssetSymbol;
  analysis: GexAnalysis;
  height?: number;
}

export const SpotShockChart: React.FC<Props> = ({ asset, analysis, height = 270 }) => {
  const cfg = ASSETS[asset];
  const [shockPct, setShockPct] = useState<number>(0);

  const curve = analysis.spotShockCurve;
  const simPoint = useMemo(() => {
    if (!curve.length) return null;
    return curve.reduce((best, p) =>
      Math.abs(p.pctMove - shockPct) < Math.abs(best.pctMove - shockPct) ? p : best
    );
  }, [curve, shockPct]);

  // Gradient offset so >0 is emerald and <0 is rose
  const gradientOffset = useMemo(() => {
    if (!curve.length) return 0.5;
    const dataMax = Math.max(...curve.map((i) => i.netGex));
    const dataMin = Math.min(...curve.map((i) => i.netGex));
    if (dataMax <= 0) return 0;
    if (dataMin >= 0) return 1;
    return dataMax / (dataMax - dataMin);
  }, [curve]);

  const shockDirection =
    simPoint && simPoint.hedgeFlowUsd > 0
      ? 'DEALERS BUY'
      : simPoint && simPoint.hedgeFlowUsd < 0
      ? 'DEALERS SELL'
      : 'NEUTRAL';

  return (
    <div className={`${cfg.cardClass} rounded-2xl p-4`}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div
            className="flex h-7 w-7 items-center justify-center rounded-lg border"
            style={{ backgroundColor: cfg.accentSoft, borderColor: `${cfg.accentHex}44` }}
          >
            <Zap className="h-3.5 w-3.5" style={{ color: cfg.accentHex }} />
          </div>
          <div>
            <h3 className="font-display text-sm font-semibold text-white">
              Gamma Profile & Hedge Flow Simulator
            </h3>
            <p className="text-[11px] text-slate-400">
              Black-Scholes Net GEX across hypothetical spot moves (±10%)
            </p>
          </div>
        </div>
        {analysis.gammaFlip != null && (
          <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 font-mono-num text-[11px] font-medium text-amber-300">
            Zero γ Flip: {fmtPrice(analysis.gammaFlip, asset)}
          </span>
        )}
      </div>

      <div style={{ height }} className="w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={curve} margin={{ top: 10, right: 12, left: 0, bottom: 10 }}>
            <defs>
              <linearGradient id={`splitGamma-${asset}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset={gradientOffset} stopColor="#10B981" stopOpacity={0.42} />
                <stop offset={gradientOffset} stopColor="#F43F5E" stopOpacity={0.42} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.08)" vertical={false} />
            <XAxis
              dataKey="spot"
              type="number"
              domain={['dataMin', 'dataMax']}
              tickFormatter={(v) => fmtPrice(v, asset)}
              tick={{ fill: '#94A3B8', fontSize: 10, fontFamily: 'JetBrains Mono' }}
              tickCount={6}
            />
            <YAxis
              tickFormatter={(v) => fmtUsdCompact(v)}
              tick={{ fill: '#94A3B8', fontSize: 10, fontFamily: 'JetBrains Mono' }}
              width={62}
            />
            <Tooltip
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const p = payload[0].payload;
                return (
                  <div className="rounded-xl border border-white/15 bg-[#0D1118]/95 p-2.5 font-mono-num text-[11px] shadow-xl">
                    <div className="mb-1 font-semibold text-white">
                      {fmtPrice(p.spot, asset)} ({fmtPct(p.pctMove, 2)})
                    </div>
                    <div className="flex justify-between gap-4">
                      <span className="text-slate-400">Net GEX:</span>
                      <span className={p.netGex >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                        {fmtUsdCompact(p.netGex, true)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-4">
                      <span className="text-slate-400">Est. Hedge:</span>
                      <span className="text-sky-300">{fmtUsdCompact(p.hedgeFlowUsd, true)}</span>
                    </div>
                  </div>
                );
              }}
            />
            <ReferenceLine y={0} stroke="rgba(251,191,36,0.6)" strokeDasharray="3 3" />
            <ReferenceLine
              x={analysis.spot}
              stroke={cfg.accentHex}
              strokeWidth={1.8}
              strokeDasharray="4 2"
              label={{ value: 'NOW', position: 'top', fill: cfg.accentHex, fontSize: 9 }}
            />
            {simPoint && shockPct !== 0 && (
              <ReferenceLine x={simPoint.spot} stroke="#38BDF8" strokeWidth={2} />
            )}
            <Area
              type="monotone"
              dataKey="netGex"
              stroke="#E2E8F0"
              strokeWidth={1.8}
              fill={`url(#splitGamma-${asset})`}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      {/* Interactive Simulator Bar */}
      <div className="mt-3 rounded-xl border border-white/10 bg-black/30 p-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
            <Sliders className="h-3.5 w-3.5 text-sky-400" />
            Simulate Spot Shock:
            <span className="font-mono-num font-semibold text-white">{fmtPct(shockPct, 1)}</span>
            {simPoint && (
              <span className="font-mono-num text-slate-400">({fmtPrice(simPoint.spot, asset)})</span>
            )}
          </div>
          {shockPct !== 0 && (
            <button
              onClick={() => setShockPct(0)}
              className="text-[11px] text-slate-400 hover:text-white underline"
            >
              Reset
            </button>
          )}
        </div>
        <input
          type="range"
          min={-8}
          max={8}
          step={0.5}
          value={shockPct}
          onChange={(e) => setShockPct(Number(e.target.value))}
          className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-slate-700 accent-sky-400"
        />
        {simPoint && (
          <div className="mt-2.5 grid grid-cols-3 gap-2 text-center font-mono-num">
            <div className="rounded-lg bg-white/5 px-2 py-1.5">
              <div className="text-[10px] text-slate-400">Projected Net GEX</div>
              <div className={`text-xs font-semibold ${simPoint.netGex >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                {fmtUsdCompact(simPoint.netGex, true)}
              </div>
            </div>
            <div className="rounded-lg bg-white/5 px-2 py-1.5">
              <div className="text-[10px] text-slate-400">Est. Dealer Flow</div>
              <div className="text-xs font-semibold text-sky-300">
                {fmtUsdCompact(simPoint.hedgeFlowUsd, true)}
              </div>
            </div>
            <div className="rounded-lg bg-white/5 px-2 py-1.5">
              <div className="text-[10px] text-slate-400">Flow Action</div>
              <div
                className={`text-[11px] font-bold ${
                  shockDirection === 'DEALERS BUY'
                    ? 'text-emerald-400'
                    : shockDirection === 'DEALERS SELL'
                    ? 'text-rose-400'
                    : 'text-slate-300'
                }`}
              >
                {shockDirection === 'NEUTRAL'
                  ? 'FLAT'
                  : `${shockDirection} ${fmtCoins(Math.abs(simPoint.hedgeFlowCoins), asset)}`}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
