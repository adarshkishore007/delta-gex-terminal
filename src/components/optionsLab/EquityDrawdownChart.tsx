import React, { useMemo, useState } from 'react';
import type { EquityPoint } from '../../lib/optionsLabEngine';

interface EquityDrawdownChartProps {
  points: EquityPoint[];
  initialCapital: number;
  title?: string;
}

const fmtUsd = (v: number) =>
  (v < 0 ? '-' : '') +
  '$' +
  Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 });

export const EquityDrawdownChart: React.FC<EquityDrawdownChartProps> = ({
  points,
  initialCapital,
  title = 'Equity Curve & Drawdown',
}) => {
  const [showGross, setShowGross] = useState(true);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const sampled = useMemo(() => {
    if (points.length <= 320) return points;
    const step = Math.ceil(points.length / 320);
    const out: EquityPoint[] = [];
    for (let i = 0; i < points.length; i += step) out.push(points[i]);
    if (out[out.length - 1] !== points[points.length - 1]) {
      out.push(points[points.length - 1]);
    }
    return out;
  }, [points]);

  const dims = { w: 960, hEq: 255, hDd: 95, padL: 64, padR: 20, padT: 18, padB: 16 };
  const plotW = dims.w - dims.padL - dims.padR;

  const {
    netPath,
    grossPath,
    areaPath,
    ddPath,
    minEq,
    maxEq,
    minDd,
    baseY,
    sx,
    syEq,
    syDd,
  } = useMemo(() => {
    if (sampled.length === 0) {
      return {
        netPath: '',
        grossPath: '',
        areaPath: '',
        ddPath: '',
        minEq: initialCapital * 0.9,
        maxEq: initialCapital * 1.1,
        minDd: -10,
        baseY: 120,
        sx: () => dims.padL,
        syEq: () => 120,
        syDd: () => 20,
      };
    }
    const vals = sampled.flatMap((p) =>
      showGross ? [p.netEquity, p.grossEquity] : [p.netEquity]
    );
    let minEq = Math.min(...vals, initialCapital);
    let maxEq = Math.max(...vals, initialCapital);
    const pad = Math.max(50, (maxEq - minEq) * 0.12);
    minEq -= pad;
    maxEq += pad;

    const minDd = Math.min(-1, ...sampled.map((p) => p.drawdownPct)) * 1.15;

    const sx = (i: number) =>
      dims.padL + (i / Math.max(1, sampled.length - 1)) * plotW;
    const syEq = (v: number) =>
      dims.padT + ((maxEq - v) / Math.max(1e-6, maxEq - minEq)) * (dims.hEq - dims.padT - dims.padB);
    const syDd = (v: number) =>
      10 + ((0 - v) / Math.max(1e-6, 0 - minDd)) * (dims.hDd - 26);

    const netPath = sampled
      .map((p, i) => `${i === 0 ? 'M' : 'L'}${sx(i).toFixed(1)},${syEq(p.netEquity).toFixed(1)}`)
      .join(' ');
    const grossPath = sampled
      .map((p, i) => `${i === 0 ? 'M' : 'L'}${sx(i).toFixed(1)},${syEq(p.grossEquity).toFixed(1)}`)
      .join(' ');

    const bottomEq = syEq(minEq);
    const areaPath = `${netPath} L${sx(sampled.length - 1).toFixed(1)},${bottomEq.toFixed(1)} L${sx(0).toFixed(1)},${bottomEq.toFixed(1)} Z`;

    const ddLine = sampled
      .map((p, i) => `${i === 0 ? 'M' : 'L'}${sx(i).toFixed(1)},${syDd(p.drawdownPct).toFixed(1)}`)
      .join(' ');
    const ddPath = `M${sx(0).toFixed(1)},${syDd(0).toFixed(1)} ${ddLine.replace(/^M/, 'L')} L${sx(sampled.length - 1).toFixed(1)},${syDd(0).toFixed(1)} Z`;

    return {
      netPath,
      grossPath,
      areaPath,
      ddPath,
      minEq,
      maxEq,
      minDd,
      baseY: syEq(initialCapital),
      sx,
      syEq,
      syDd,
    };
  }, [sampled, showGross, initialCapital, plotW]);

  const activePt = hoverIdx !== null && sampled[hoverIdx] ? sampled[hoverIdx] : sampled[sampled.length - 1];
  const activeX = hoverIdx !== null ? sx(hoverIdx) : null;

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (sampled.length < 2) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * dims.w;
    const ratio = Math.max(0, Math.min(1, (relX - dims.padL) / plotW));
    setHoverIdx(Math.round(ratio * (sampled.length - 1)));
  };

  if (sampled.length === 0) {
    return (
      <div className="desk-card flex h-64 items-center justify-center rounded-2xl text-sm text-slate-400">
        No equity points to display for the selected filters.
      </div>
    );
  }

  return (
    <div className="desk-card rounded-2xl p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-3">
          <h3 className="font-display text-sm font-semibold text-white">{title}</h3>
          {activePt && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono-num text-[11px]">
              <span className="text-slate-400">{activePt.date}</span>
              <span className="text-emerald-300">
                Net {fmtUsd(activePt.netEquity)}
              </span>
              {showGross && (
                <span className="text-cyan-300">
                  Gross {fmtUsd(activePt.grossEquity)}
                </span>
              )}
              <span className="text-rose-300">
                DD {activePt.drawdownPct.toFixed(2)}%
              </span>
              <span className="text-amber-300">
                Spot {fmtUsd(activePt.spot)}
              </span>
            </div>
          )}
        </div>

        <button
          onClick={() => setShowGross((v) => !v)}
          className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
            showGross
              ? 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200'
              : 'border-white/10 bg-white/5 text-slate-400 hover:text-slate-200'
          }`}
        >
          {showGross ? 'Gross Overlay: ON' : 'Gross Overlay: OFF'}
        </button>
      </div>

      <div className="relative">
        <svg
          viewBox={`0 0 ${dims.w} ${dims.hEq + dims.hDd}`}
          className="h-auto w-full select-none"
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHoverIdx(null)}
        >
          <defs>
            <linearGradient id="ol-net-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#34d399" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#34d399" stopOpacity="0.01" />
            </linearGradient>
            <linearGradient id="ol-dd-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fb7185" stopOpacity="0.06" />
              <stop offset="100%" stopColor="#fb7185" stopOpacity="0.38" />
            </linearGradient>
          </defs>

          {/* Equity Grid */}
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const val = minEq + (maxEq - minEq) * t;
            const y = syEq(val);
            return (
              <g key={t}>
                <line
                  x1={dims.padL}
                  y1={y}
                  x2={dims.w - dims.padR}
                  y2={y}
                  stroke="rgba(148,163,184,0.09)"
                  strokeWidth="1"
                />
                <text
                  x={dims.padL - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  fill="#94a3b8"
                  fontSize="10"
                  fontFamily="monospace"
                >
                  {fmtUsd(val)}
                </text>
              </g>
            );
          })}

          {/* Initial Capital baseline */}
          <line
            x1={dims.padL}
            y1={baseY}
            x2={dims.w - dims.padR}
            y2={baseY}
            stroke="rgba(148,163,184,0.35)"
            strokeDasharray="4 4"
            strokeWidth="1"
          />

          {/* Net Area & Lines */}
          <path d={areaPath} fill="url(#ol-net-fill)" />
          {showGross && (
            <path
              d={grossPath}
              fill="none"
              stroke="#22d3ee"
              strokeOpacity="0.7"
              strokeDasharray="4 3"
              strokeWidth="1.5"
            />
          )}
          <path d={netPath} fill="none" stroke="#34d399" strokeWidth="2.1" />

          {/* Drawdown Sub-panel */}
          <g transform={`translate(0, ${dims.hEq})`}>
            <line
              x1={dims.padL}
              y1={syDd(0)}
              x2={dims.w - dims.padR}
              y2={syDd(0)}
              stroke="rgba(148,163,184,0.22)"
              strokeWidth="1"
            />
            <text
              x={dims.padL - 8}
              y={syDd(0) + 3}
              textAnchor="end"
              fill="#64748b"
              fontSize="9"
              fontFamily="monospace"
            >
              0%
            </text>
            <text
              x={dims.padL - 8}
              y={syDd(minDd) + 3}
              textAnchor="end"
              fill="#fb7185"
              fontSize="9"
              fontFamily="monospace"
            >
              {minDd.toFixed(1)}%
            </text>
            <path d={ddPath} fill="url(#ol-dd-fill)" stroke="#fb7185" strokeWidth="1.1" />

            {/* Start / End date ticks */}
            <text
              x={dims.padL}
              y={dims.hDd - 2}
              fill="#64748b"
              fontSize="9"
              fontFamily="monospace"
            >
              {sampled[0]?.date.slice(0, 10)}
            </text>
            <text
              x={dims.w - dims.padR}
              y={dims.hDd - 2}
              textAnchor="end"
              fill="#64748b"
              fontSize="9"
              fontFamily="monospace"
            >
              {sampled[sampled.length - 1]?.date.slice(0, 10)}
            </text>
          </g>

          {/* Hover Crosshair */}
          {activeX !== null && activePt && (
            <g>
              <line
                x1={activeX}
                y1={dims.padT}
                x2={activeX}
                y2={dims.hEq + dims.hDd - 14}
                stroke="rgba(226,232,240,0.35)"
                strokeDasharray="3 3"
                strokeWidth="1"
              />
              <circle
                cx={activeX}
                cy={syEq(activePt.netEquity)}
                r="4"
                fill="#34d399"
                stroke="#070A0F"
                strokeWidth="1.5"
              />
              {showGross && (
                <circle
                  cx={activeX}
                  cy={syEq(activePt.grossEquity)}
                  r="3.2"
                  fill="#22d3ee"
                  stroke="#070A0F"
                  strokeWidth="1.2"
                />
              )}
            </g>
          )}
        </svg>
      </div>
    </div>
  );
};
