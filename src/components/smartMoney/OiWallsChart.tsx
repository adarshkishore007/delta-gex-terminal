import React, { useMemo, useState } from 'react';
import { BarChart2 } from 'lucide-react';
import type { SmartMoneySummary, StrikeOiLevel } from '../../lib/smartMoneyEngine';

interface OiWallsChartProps {
  levels: StrikeOiLevel[];
  summary: SmartMoneySummary;
  asset: string;
}

const fmtCompact = (v: number) => {
  const abs = Math.abs(v);
  if (abs >= 1e9) return `${v < 0 ? '-' : ''}$${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${v < 0 ? '-' : ''}$${(abs / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${v < 0 ? '-' : ''}$${(abs / 1e3).toFixed(0)}K`;
  return `${v < 0 ? '-' : ''}$${abs.toFixed(0)}`;
};

export const OiWallsChart: React.FC<OiWallsChartProps> = ({ levels, summary, asset }) => {
  const [mode, setMode] = useState<'oi_split' | 'net_gex'>('oi_split');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const windowed = useMemo(() => {
    if (levels.length === 0) return [];
    // Show up to 24 strikes closest to spot so bars stay crisp and readable
    const sorted = [...levels].sort((a, b) => a.strike - b.strike);
    const active = sorted.filter((l) => l.callOiUsd + l.putOiUsd > 0);
    const pool = active.length > 0 ? active : sorted;
    if (pool.length <= 24) return pool;
    let closestIdx = 0;
    let bestDist = Infinity;
    pool.forEach((l, idx) => {
      const d = Math.abs(l.strike - summary.spot);
      if (d < bestDist) {
        bestDist = d;
        closestIdx = idx;
      }
    });
    const half = 12;
    const start = Math.max(0, Math.min(pool.length - 24, closestIdx - half));
    return pool.slice(start, start + 24);
  }, [levels, summary.spot]);

  const maxOi = useMemo(
    () => Math.max(1, ...windowed.map((l) => Math.max(l.callOiUsd, l.putOiUsd))),
    [windowed]
  );
  const maxGex = useMemo(
    () => Math.max(1, ...windowed.map((l) => Math.abs(l.netGexUsd))),
    [windowed]
  );

  const vbW = 920;
  const vbH = 290;
  const padL = 56;
  const padR = 20;
  const padT = 30;
  const padB = 46;
  const plotW = vbW - padL - padR;
  const plotH = vbH - padT - padB;
  const zeroY = padT + plotH / 2;

  const xForIdx = (i: number) => padL + ((i + 0.5) / Math.max(1, windowed.length)) * plotW;
  const barW = Math.max(6, Math.min(24, (plotW / Math.max(1, windowed.length)) * 0.68));

  const keyMarkers = useMemo(() => {
    if (windowed.length === 0) return [];
    const findX = (price: number) => {
      let best = 0;
      let dist = Infinity;
      windowed.forEach((l, idx) => {
        const d = Math.abs(l.strike - price);
        if (d < dist) {
          dist = d;
          best = idx;
        }
      });
      return xForIdx(best);
    };
    return [
      { label: 'PUT WALL', price: summary.putWall, color: '#fb7185', yOff: 0 },
      { label: 'SPOT', price: summary.spot, color: '#f59e0b', yOff: 12 },
      { label: 'MAX PAIN', price: summary.maxPain, color: '#a78bfa', yOff: 0 },
      { label: 'G-FLIP', price: summary.gammaFlip, color: '#22d3ee', yOff: 12 },
      { label: 'CALL WALL', price: summary.callWall, color: '#34d399', yOff: 0 },
    ]
      .filter((m) => m.price > 0)
      .map((m) => ({ ...m, x: findX(m.price) }));
  }, [windowed, summary]);

  const hovered = hoverIdx !== null ? windowed[hoverIdx] : null;

  return (
    <div className="desk-card rounded-2xl p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <BarChart2 className="h-4 w-4 text-cyan-400" />
            {asset} Big Money OI &amp; Call/Put Walls
          </div>
          {hovered ? (
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono-num text-[11px]">
              <span className="font-semibold text-white">K = ${hovered.strike.toLocaleString()}</span>
              <span className="text-emerald-300">Call {fmtCompact(hovered.callOiUsd)}</span>
              <span className="text-emerald-500/80">(Buy {fmtCompact(hovered.callBuyUsd)} / Sell {fmtCompact(hovered.callSellUsd)})</span>
              <span className="text-rose-300">Put {fmtCompact(hovered.putOiUsd)}</span>
              <span className="text-rose-500/80">(Buy {fmtCompact(hovered.putBuyUsd)} / Sell {fmtCompact(hovered.putSellUsd)})</span>
              <span className={hovered.netGexUsd >= 0 ? 'text-cyan-300' : 'text-amber-300'}>
                Net GEX {fmtCompact(hovered.netGexUsd)}
              </span>
            </div>
          ) : (
            <div className="mt-0.5 text-[11px] text-slate-400">
              Calls plotted above zero · Puts below zero · Darker shade = inferred Buy lean, lighter = inferred Sell lean
            </div>
          )}
        </div>

        <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-[#090d14] p-1">
          <button
            onClick={() => setMode('oi_split')}
            className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
              mode === 'oi_split' ? 'bg-cyan-500/20 text-cyan-200' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Call / Put OI Split
          </button>
          <button
            onClick={() => setMode('net_gex')}
            className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
              mode === 'net_gex' ? 'bg-cyan-500/20 text-cyan-200' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Net GEX by Strike
          </button>
        </div>
      </div>

      {windowed.length === 0 ? (
        <div className="flex h-48 items-center justify-center text-xs text-slate-500">
          No open interest strikes available.
        </div>
      ) : (
        <svg viewBox={`0 0 ${vbW} ${vbH}`} className="h-auto w-full select-none">
          {/* Horizontal grid & zero axis */}
          <line x1={padL} y1={padT} x2={vbW - padR} y2={padT} stroke="rgba(148,163,184,0.08)" />
          <line x1={padL} y1={zeroY} x2={vbW - padR} y2={zeroY} stroke="rgba(148,163,184,0.35)" strokeWidth="1.2" />
          <line x1={padL} y1={padT + plotH} x2={vbW - padR} y2={padT + plotH} stroke="rgba(148,163,184,0.08)" />

          <text x={padL - 8} y={padT + 4} textAnchor="end" fill="#64748b" fontSize="9" fontFamily="monospace">
            {fmtCompact(mode === 'oi_split' ? maxOi : maxGex)}
          </text>
          <text x={padL - 8} y={zeroY + 3} textAnchor="end" fill="#94a3b8" fontSize="9" fontFamily="monospace">
            $0
          </text>
          <text x={padL - 8} y={padT + plotH} textAnchor="end" fill="#64748b" fontSize="9" fontFamily="monospace">
            {mode === 'oi_split' ? fmtCompact(-maxOi) : fmtCompact(-maxGex)}
          </text>

          {/* Bars */}
          {windowed.map((l, i) => {
            const cx = xForIdx(i);
            const x = cx - barW / 2;
            const halfH = plotH / 2 - 4;
            const isHover = hoverIdx === i;

            if (mode === 'oi_split') {
              const cTotalH = (l.callOiUsd / maxOi) * halfH;
              const cBuyH = l.callOiUsd > 0 ? (l.callBuyUsd / l.callOiUsd) * cTotalH : 0;
              const cSellH = Math.max(0, cTotalH - cBuyH);

              const pTotalH = (l.putOiUsd / maxOi) * halfH;
              const pBuyH = l.putOiUsd > 0 ? (l.putBuyUsd / l.putOiUsd) * pTotalH : 0;
              const pSellH = Math.max(0, pTotalH - pBuyH);

              return (
                <g
                  key={l.strike}
                  onMouseEnter={() => setHoverIdx(i)}
                  onMouseLeave={() => setHoverIdx(null)}
                  className="cursor-pointer"
                >
                  <rect
                    x={cx - plotW / windowed.length / 2}
                    y={padT}
                    width={plotW / windowed.length}
                    height={plotH}
                    fill={isHover ? 'rgba(255,255,255,0.05)' : 'transparent'}
                  />
                  {/* Call Buy (near zero) + Call Sell (stacked above) */}
                  {cBuyH > 0.5 && (
                    <rect x={x} y={zeroY - cBuyH} width={barW} height={cBuyH} fill="#10b981" rx="1" />
                  )}
                  {cSellH > 0.5 && (
                    <rect x={x} y={zeroY - cBuyH - cSellH} width={barW} height={cSellH} fill="#6ee7b7" fillOpacity="0.6" rx="1" />
                  )}
                  {/* Put Buy (near zero) + Put Sell (stacked below) */}
                  {pBuyH > 0.5 && (
                    <rect x={x} y={zeroY} width={barW} height={pBuyH} fill="#e11d48" rx="1" />
                  )}
                  {pSellH > 0.5 && (
                    <rect x={x} y={zeroY + pBuyH} width={barW} height={pSellH} fill="#fda4af" fillOpacity="0.6" rx="1" />
                  )}

                  {i % 2 === 0 && (
                    <text
                      x={cx}
                      y={vbH - 12}
                      textAnchor="middle"
                      fill={isHover ? '#fff' : '#64748b'}
                      fontSize="8.5"
                      fontFamily="monospace"
                    >
                      {l.strike >= 10000 ? `${(l.strike / 1000).toFixed(0)}k` : l.strike.toFixed(0)}
                    </text>
                  )}
                </g>
              );
            }

            const gH = (Math.abs(l.netGexUsd) / maxGex) * halfH;
            const pos = l.netGexUsd >= 0;
            return (
              <g
                key={l.strike}
                onMouseEnter={() => setHoverIdx(i)}
                onMouseLeave={() => setHoverIdx(null)}
                className="cursor-pointer"
              >
                <rect
                  x={cx - plotW / windowed.length / 2}
                  y={padT}
                  width={plotW / windowed.length}
                  height={plotH}
                  fill={isHover ? 'rgba(255,255,255,0.05)' : 'transparent'}
                />
                <rect
                  x={x}
                  y={pos ? zeroY - gH : zeroY}
                  width={barW}
                  height={Math.max(1, gH)}
                  fill={pos ? '#22d3ee' : '#f59e0b'}
                  fillOpacity={isHover ? 0.95 : 0.78}
                  rx="1.5"
                />
                {i % 2 === 0 && (
                  <text
                    x={cx}
                    y={vbH - 12}
                    textAnchor="middle"
                    fill={isHover ? '#fff' : '#64748b'}
                    fontSize="8.5"
                    fontFamily="monospace"
                  >
                    {l.strike >= 10000 ? `${(l.strike / 1000).toFixed(0)}k` : l.strike.toFixed(0)}
                  </text>
                )}
              </g>
            );
          })}

          {/* Key vertical reference lines */}
          {keyMarkers.map((m) => (
            <g key={m.label} className="pointer-events-none">
              <line
                x1={m.x}
                y1={padT - 4}
                x2={m.x}
                y2={padT + plotH}
                stroke={m.color}
                strokeWidth={m.label === 'SPOT' ? 1.8 : 1.1}
                strokeDasharray={m.label === 'SPOT' ? 'none' : '3 3'}
                strokeOpacity="0.8"
              />
              <text
                x={m.x}
                y={12 + m.yOff}
                textAnchor="middle"
                fill={m.color}
                fontSize="8"
                fontWeight="600"
                fontFamily="monospace"
              >
                {m.label}
              </text>
            </g>
          ))}
        </svg>
      )}
    </div>
  );
};
