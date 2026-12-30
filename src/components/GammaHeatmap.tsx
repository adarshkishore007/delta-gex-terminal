import React from 'react';
import { Grid3X3 } from 'lucide-react';
import { AssetSymbol, GexAnalysis } from '../types';
import { ASSETS, fmtStrike, fmtUsdCompact } from '../lib/format';

interface Props {
  asset: AssetSymbol;
  analysis: GexAnalysis;
  onSelectExpiry?: (expiry: string) => void;
}

export const GammaHeatmap: React.FC<Props> = ({ asset, analysis, onSelectExpiry }) => {
  const cfg = ASSETS[asset];
  const rows = analysis.heatmapRows;
  const exps = analysis.heatmapExpiries;

  const maxAbs = Math.max(
    1,
    ...rows.flatMap((r) => exps.map((e) => Math.abs(r.cells[e] || 0)))
  );

  const cellStyle = (val: number) => {
    if (!val || Math.abs(val) < 1) {
      return { backgroundColor: 'rgba(255,255,255,0.02)', color: '#475569' };
    }
    const intensity = Math.min(1, Math.pow(Math.abs(val) / maxAbs, 0.55));
    const alpha = 0.1 + intensity * 0.62;
    if (val > 0) {
      return {
        backgroundColor: `rgba(16, 185, 129, ${alpha.toFixed(2)})`,
        color: intensity > 0.45 ? '#ECFDF5' : '#A7F3D0',
      };
    }
    return {
      backgroundColor: `rgba(244, 63, 94, ${alpha.toFixed(2)})`,
      color: intensity > 0.45 ? '#FFF1F2' : '#FECDD3',
    };
  };

  const labelMap = new Map(analysis.byExpiry.map((e) => [e.expiryDate, e.expiryLabel]));

  return (
    <div className={`${cfg.cardClass} rounded-2xl p-4`}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div
            className="flex h-7 w-7 items-center justify-center rounded-lg border"
            style={{ backgroundColor: cfg.accentSoft, borderColor: `${cfg.accentHex}44` }}
          >
            <Grid3X3 className="h-3.5 w-3.5" style={{ color: cfg.accentHex }} />
          </div>
          <div>
            <h3 className="font-display text-sm font-semibold text-white">
              Gamma Concentration Heatmap
            </h3>
            <p className="text-[11px] text-slate-400">
              Top active strikes × expiries · Green = +GEX (support/pin), Red = −GEX (accel/put)
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 text-[10px] font-mono-num text-slate-400">
          <span className="inline-block h-2.5 w-2.5 rounded-sm bg-rose-500/70" /> −GEX
          <span className="inline-block h-2.5 w-2.5 rounded-sm bg-emerald-500/70" /> +GEX
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[540px] border-separate border-spacing-1 text-[11px] font-mono-num">
          <thead>
            <tr>
              <th className="px-2 py-1.5 text-left text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Strike
              </th>
              {exps.map((e) => (
                <th key={e} className="px-1.5 py-1.5 text-center">
                  <button
                    onClick={() => onSelectExpiry?.(e)}
                    className={`rounded px-1.5 py-0.5 text-[10px] font-semibold transition hover:bg-white/10 ${
                      analysis.selectedExpiry === e ? 'bg-white/15 text-white' : 'text-slate-300'
                    }`}
                  >
                    {labelMap.get(e) || e.slice(5)}
                  </button>
                </th>
              ))}
              <th className="px-2 py-1.5 text-right text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Total Net
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const nearSpot = Math.abs(row.strike - analysis.spot) / analysis.spot < 0.008;
              return (
                <tr key={row.strike}>
                  <td
                    className={`rounded px-2 py-1.5 font-semibold whitespace-nowrap ${
                      nearSpot
                        ? 'bg-white/10 text-white ring-1 ring-inset'
                        : 'text-slate-200'
                    }`}
                    style={nearSpot ? { boxShadow: `inset 0 0 0 1px ${cfg.accentHex}88` } : undefined}
                  >
                    {fmtStrike(row.strike, asset)}
                    {nearSpot && (
                      <span
                        className="ml-1.5 rounded px-1 py-0.2 text-[9px] font-bold"
                        style={{ backgroundColor: cfg.accentSoft, color: cfg.accentHex }}
                      >
                        ATM
                      </span>
                    )}
                  </td>
                  {exps.map((e) => {
                    const val = row.cells[e] || 0;
                    const style = cellStyle(val);
                    return (
                      <td
                        key={e}
                        style={style}
                        className="rounded px-1.5 py-1.5 text-center font-medium transition hover:brightness-125"
                        title={`${fmtStrike(row.strike, asset)} · ${e}: ${fmtUsdCompact(val, true)}`}
                      >
                        {Math.abs(val) < 50 ? '·' : fmtUsdCompact(val, true)}
                      </td>
                    );
                  })}
                  <td
                    className={`rounded bg-white/[0.03] px-2 py-1.5 text-right font-semibold ${
                      row.totalNet >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {fmtUsdCompact(row.totalNet, true)}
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
