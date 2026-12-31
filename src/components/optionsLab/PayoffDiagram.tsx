import React, { useMemo } from 'react';

export interface PayoffLegInput {
  kind: 'call' | 'put' | 'perp';
  side: 'long' | 'short';
  ratio?: number;
  /** Strike offset relative to spot=100, e.g. -5 means 95% strike, +5 means 105% strike */
  offsetPct: number;
  /** Optional synthetic premium as % of spot (auto-estimated if omitted) */
  premiumPct?: number;
}

interface PayoffDiagramProps {
  legs: PayoffLegInput[];
  height?: number;
  compact?: boolean;
  label?: string;
}

/**
 * Lightweight, zero-dependency SVG expiry payoff preview normalized to Spot = 100.
 * Shows profit region (emerald), loss region (rose), breakeven zero line, and spot marker.
 */
export const PayoffDiagram: React.FC<PayoffDiagramProps> = ({
  legs,
  height = 110,
  compact = false,
  label,
}) => {
  const { pathAbove, pathBelow, linePath, zeroY, spotX, minP, maxP, vbW, vbH } = useMemo(() => {
    const vbW = 280;
    const vbH = compact ? 92 : 120;
    const padX = 14;
    const padY = 14;
    const sMin = 84;
    const sMax = 116;
    const steps = 64;

    const pts: Array<{ s: number; p: number }> = [];
    for (let i = 0; i <= steps; i++) {
      const s = sMin + ((sMax - sMin) * i) / steps;
      let total = 0;
      for (const leg of legs) {
        const dir = leg.side === 'long' ? 1 : -1;
        const r = leg.ratio ?? 1;
        if (leg.kind === 'perp') {
          total += dir * r * (s - 100);
        } else {
          const strike = 100 + leg.offsetPct;
          const intrinsic =
            leg.kind === 'call' ? Math.max(0, s - strike) : Math.max(0, strike - s);
          const dist = Math.abs(leg.offsetPct);
          // Simple smooth synthetic premium for visual shape (ATM ~3.0%, OTM decaying)
          const estPrem =
            leg.premiumPct !== undefined ? leg.premiumPct : Math.max(0.25, 3.0 * Math.exp(-dist * 0.22));
          total += dir * r * (intrinsic - estPrem);
        }
      }
      pts.push({ s, p: total });
    }

    let minP = Math.min(...pts.map((d) => d.p), -1);
    let maxP = Math.max(...pts.map((d) => d.p), 1);
    const pad = Math.max(0.8, (maxP - minP) * 0.14);
    minP -= pad;
    maxP += pad;

    const sx = (s: number) => padX + ((s - sMin) / (sMax - sMin)) * (vbW - padX * 2);
    const sy = (p: number) => padY + ((maxP - p) / (maxP - minP)) * (vbH - padY * 2);

    const zeroY = sy(0);
    const spotX = sx(100);

    const linePath = pts
      .map((d, idx) => `${idx === 0 ? 'M' : 'L'}${sx(d.s).toFixed(1)},${sy(d.p).toFixed(1)}`)
      .join(' ');

    const abovePts = pts.map((d) => `${sx(d.s).toFixed(1)},${sy(Math.max(0, d.p)).toFixed(1)}`);
    const pathAbove = `M${sx(sMin).toFixed(1)},${zeroY.toFixed(1)} L${abovePts.join(' L')} L${sx(sMax).toFixed(1)},${zeroY.toFixed(1)} Z`;

    const belowPts = pts.map((d) => `${sx(d.s).toFixed(1)},${sy(Math.min(0, d.p)).toFixed(1)}`);
    const pathBelow = `M${sx(sMin).toFixed(1)},${zeroY.toFixed(1)} L${belowPts.join(' L')} L${sx(sMax).toFixed(1)},${zeroY.toFixed(1)} Z`;

    return { pathAbove, pathBelow, linePath, zeroY, spotX, minP, maxP, vbW, vbH };
  }, [legs, compact]);

  const gradId = useMemo(
    () => `pf-${Math.random().toString(36).slice(2, 8)}`,
    []
  );

  return (
    <div className="relative w-full overflow-hidden rounded-lg border border-white/5 bg-[#090d14]/80">
      <svg
        viewBox={`0 0 ${vbW} ${vbH}`}
        style={{ height }}
        className="w-full block"
        preserveAspectRatio="none"
        role="img"
        aria-label={label ? `Payoff diagram for ${label}` : 'Options payoff diagram'}
      >
        <defs>
          <linearGradient id={`${gradId}-up`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#34d399" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#34d399" stopOpacity="0.03" />
          </linearGradient>
          <linearGradient id={`${gradId}-dn`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fb7185" stopOpacity="0.04" />
            <stop offset="100%" stopColor="#fb7185" stopOpacity="0.32" />
          </linearGradient>
        </defs>

        {/* Zero line */}
        <line
          x1="10"
          y1={zeroY}
          x2={vbW - 10}
          y2={zeroY}
          stroke="rgba(148,163,184,0.35)"
          strokeDasharray="3 3"
          strokeWidth="1"
        />

        {/* Spot marker */}
        <line
          x1={spotX}
          y1="8"
          x2={spotX}
          y2={vbH - 8}
          stroke="rgba(245,158,11,0.32)"
          strokeDasharray="2 3"
          strokeWidth="1"
        />

        {/* Shaded profit / loss */}
        <path d={pathAbove} fill={`url(#${gradId}-up)`} />
        <path d={pathBelow} fill={`url(#${gradId}-dn)`} />

        {/* Payoff line */}
        <path
          d={linePath}
          fill="none"
          stroke="#e2e8f0"
          strokeWidth="1.9"
          strokeLinejoin="round"
        />

        {/* Spot label */}
        {!compact && (
          <>
            <text x={spotX + 4} y={14} fill="rgba(245,158,11,0.8)" fontSize="8" fontFamily="monospace">
              SPOT
            </text>
            <text x={14} y={vbH - 4} fill="rgba(148,163,184,0.55)" fontSize="8" fontFamily="monospace">
              -16%
            </text>
            <text x={vbW - 14} y={vbH - 4} fill="rgba(148,163,184,0.55)" fontSize="8" textAnchor="end" fontFamily="monospace">
              +16%
            </text>
          </>
        )}
      </svg>
      {compact && (
        <div className="pointer-events-none absolute bottom-1 right-2 flex items-center gap-2 font-mono-num text-[9px] text-slate-500">
          <span className="text-emerald-400/80">+{maxP.toFixed(0)}</span>
          <span className="text-rose-400/80">{minP.toFixed(0)}</span>
        </div>
      )}
    </div>
  );
};
