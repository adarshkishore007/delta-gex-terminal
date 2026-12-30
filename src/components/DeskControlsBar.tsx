import React from 'react';
import { Download, Scale, SlidersHorizontal } from 'lucide-react';
import { AssetSymbol, DealerMode, GexAnalysis, GexWeightMode } from '../types';
import { ASSETS } from '../lib/format';
import { exportGexCsv } from '../lib/snapshots';

interface Props {
  asset: AssetSymbol;
  analysis: GexAnalysis;
  selectedExpiry: string;
  onExpiryChange: (exp: string) => void;
  weightMode: GexWeightMode;
  onWeightChange: (m: GexWeightMode) => void;
  dealerMode: DealerMode;
  onDealerChange: (m: DealerMode) => void;
}

export const DeskControlsBar: React.FC<Props> = ({
  asset,
  analysis,
  selectedExpiry,
  onExpiryChange,
  weightMode,
  onWeightChange,
  dealerMode,
  onDealerChange,
}) => {
  const cfg = ASSETS[asset];

  return (
    <div className={`${cfg.cardClass} flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-2.5`}>
      {/* Expiry pills */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
          <SlidersHorizontal className="h-3 w-3" /> Expiry
        </span>
        <button
          onClick={() => onExpiryChange('ALL')}
          className={`rounded-lg border px-2.5 py-1 font-mono-num text-[11px] font-semibold transition ${
            selectedExpiry === 'ALL'
              ? 'border-white/25 bg-white/15 text-white'
              : 'border-white/5 bg-black/25 text-slate-400 hover:text-slate-200'
          }`}
        >
          ALL ({analysis.availableExpiries.reduce((s, e) => s + e.contracts, 0)})
        </button>
        {analysis.availableExpiries.map((exp, idx) => (
          <button
            key={exp.expiryDate}
            onClick={() => onExpiryChange(exp.expiryDate)}
            className={`rounded-lg border px-2.5 py-1 font-mono-num text-[11px] font-medium transition ${
              selectedExpiry === exp.expiryDate
                ? 'text-white'
                : 'border-white/5 bg-black/25 text-slate-400 hover:text-slate-200'
            }`}
            style={
              selectedExpiry === exp.expiryDate
                ? {
                    backgroundColor: cfg.accentSoft,
                    borderColor: `${cfg.accentHex}77`,
                  }
                : undefined
            }
          >
            {exp.expiryLabel}
            {idx === 0 && (
              <span className="ml-1 rounded bg-white/10 px-1 text-[9px] text-amber-200">
                0/1D
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Mode toggles + CSV */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-lg border border-white/10 bg-black/35 p-0.5 text-[11px]">
          <button
            onClick={() => onWeightChange('oi')}
            className={`rounded-md px-2.5 py-1 font-medium transition ${
              weightMode === 'oi' ? 'bg-white/15 text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            OI GEX
          </button>
          <button
            onClick={() => onWeightChange('volume')}
            className={`rounded-md px-2.5 py-1 font-medium transition ${
              weightMode === 'volume' ? 'bg-white/15 text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Vol GEX
          </button>
        </div>

        <button
          onClick={() => onDealerChange(dealerMode === 'standard' ? 'inverted' : 'standard')}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
            dealerMode === 'standard'
              ? 'border-white/10 bg-black/30 text-slate-300 hover:text-white'
              : 'border-amber-500/40 bg-amber-500/15 text-amber-200'
          }`}
          title="Standard assumes dealers are long calls / short puts. Inverted flips the sign."
        >
          <Scale className="h-3 w-3" />
          {dealerMode === 'standard' ? 'Std Dealer (+C/−P)' : 'Inverted (−C/+P)'}
        </button>

        <button
          onClick={() => exportGexCsv(analysis)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-black/30 px-2.5 py-1 text-[11px] font-medium text-slate-300 transition hover:bg-white/10 hover:text-white"
        >
          <Download className="h-3 w-3" />
          CSV
        </button>
      </div>
    </div>
  );
};
