import React from 'react';
import { Layers } from 'lucide-react';
import { AssetSymbol, GexAnalysis, KeyLevelItem } from '../types';
import { ASSETS, fmtPct, fmtPrice } from '../lib/format';

interface Props {
  asset: AssetSymbol;
  analysis: GexAnalysis;
}

const BADGE_MAP: Record<KeyLevelItem['kind'], string> = {
  call_wall: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  put_wall: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
  flip: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  support: 'bg-rose-400/15 text-rose-200 border-rose-400/30',
  resistance: 'bg-emerald-400/15 text-emerald-200 border-emerald-400/30',
  max_pain: 'bg-violet-500/20 text-violet-300 border-violet-500/40',
  em_high: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  em_low: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
};

export const KeyLevelsLadder: React.FC<Props> = ({ asset, analysis }) => {
  const cfg = ASSETS[asset];
  const above = analysis.keyLevels.filter((l) => l.price >= analysis.spot);
  const below = analysis.keyLevels.filter((l) => l.price < analysis.spot);

  const renderRow = (lvl: KeyLevelItem, idx: number) => (
    <div
      key={`${lvl.kind}-${lvl.price}-${idx}`}
      className="group flex items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-black/25 px-3 py-2 transition hover:border-white/15 hover:bg-white/[0.04]"
    >
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex shrink-0 rounded border px-1.5 py-0.5 font-mono-num text-[9px] font-bold tracking-wide ${BADGE_MAP[lvl.kind]}`}
          >
            {lvl.shortLabel}
          </span>
          <span className="truncate text-xs font-medium text-slate-200">{lvl.label}</span>
          {lvl.score != null && (
            <span className="rounded bg-white/5 px-1 font-mono-num text-[9px] text-slate-400">
              {lvl.score}/100
            </span>
          )}
        </div>
        <div className="mt-0.5 truncate text-[10px] text-slate-500">{lvl.note}</div>
      </div>
      <div className="shrink-0 text-right font-mono-num">
        <div className="text-xs font-bold text-white">{fmtPrice(lvl.price, asset)}</div>
        <div
          className={`text-[10px] ${
            lvl.distancePct >= 0 ? 'text-emerald-400' : 'text-rose-400'
          }`}
        >
          {fmtPct(lvl.distancePct, 2)}
        </div>
      </div>
    </div>
  );

  return (
    <div className={`${cfg.cardClass} flex h-full flex-col rounded-2xl p-4`}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div
            className="flex h-7 w-7 items-center justify-center rounded-lg border"
            style={{ backgroundColor: cfg.accentSoft, borderColor: `${cfg.accentHex}44` }}
          >
            <Layers className="h-3.5 w-3.5" style={{ color: cfg.accentHex }} />
          </div>
          <div>
            <h3 className="font-display text-sm font-semibold text-white">Key Gamma Levels</h3>
            <p className="text-[11px] text-slate-400">Walls, Flip, S/R & Expected Move</p>
          </div>
        </div>
      </div>

      <div className="flex-1 space-y-1.5 overflow-y-auto pr-0.5">
        {above.map(renderRow)}

        {/* Spot Divider */}
        <div
          className="my-2 flex items-center justify-between rounded-xl border px-3 py-2 font-mono-num"
          style={{
            backgroundColor: cfg.accentSoft,
            borderColor: `${cfg.accentHex}66`,
          }}
        >
          <span className="text-[11px] font-bold tracking-wider uppercase" style={{ color: cfg.accentHex }}>
            ● LIVE SPOT
          </span>
          <span className="text-sm font-bold text-white">{fmtPrice(analysis.spot, asset)}</span>
        </div>

        {below.map(renderRow)}
      </div>
    </div>
  );
};
