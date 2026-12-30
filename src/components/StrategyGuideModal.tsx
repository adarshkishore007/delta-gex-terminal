import React from 'react';
import { BookOpen, X } from 'lucide-react';

interface Props {
  open: boolean;
  onClose: () => void;
}

export const StrategyGuideModal: React.FC<Props> = ({ open, onClose }) => {
  if (!open) return null;

  const sections = [
    {
      title: 'What is GEX (Gamma Exposure)?',
      body: 'GEX measures the estimated USD value of underlying BTC, ETH, or XAUT that options dealers/market makers must buy or sell to stay delta-neutral for every 1% spot move. Computed directly from Delta Exchange live Open Interest and option Gamma: GEX = Sign × OI_coins × Gamma × Spot² × 0.01.',
    },
    {
      title: 'Positive vs Negative Gamma Regimes',
      body: 'Under the standard dealer assumption (dealers long calls, short puts): Positive Net GEX means dealers buy dips and sell rallies — suppressing volatility and favoring mean-reversion/range plays. Negative Net GEX flips the dynamic: dealers sell into drops and buy into rallies, amplifying breakouts and liquidation moves.',
    },
    {
      title: 'Call Wall & Put Wall',
      body: 'The Call Wall is the strike with the largest positive Call GEX — acting as a magnet and heavy overhead resistance. The Put Wall carries the largest negative Put GEX — acting as major support (or a trapdoor accelerator if breached in negative gamma).',
    },
    {
      title: 'Gamma Flip (Zero Gamma)',
      body: 'Recomputed via Black-Scholes across ±10% spot shocks using live mark IVs and exact settlement timestamps (12:00Z for BTC/ETH, 16:00Z for XAUT). Above the flip = stabilizing regime; below the flip = volatile expansion regime.',
    },
    {
      title: 'Max Pain & 1D Expected Move',
      body: 'Max Pain is the settlement strike minimizing total intrinsic payout across live Call and Put OI. Expected Move (EM±) uses the front-expiry ATM straddle mark price to draw the market-implied ±1σ trading range directly onto the 15-minute candlestick chart.',
    },
    {
      title: 'Limitations & Risk Note',
      body: 'Exchange open interest does not reveal true dealer vs retail side. Delta Exchange represents a subset of global options liquidity, so combine these analytical GEX levels with 15m price structure, volume, and strict risk management. Not financial advice.',
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-white/15 bg-[#0E131B] p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2.5">
            <BookOpen className="h-5 w-5 text-amber-400" />
            <h2 className="font-display text-lg font-bold text-white">
              GEX Terminal Strategy Guide
            </h2>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg border border-white/10 p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4">
          {sections.map((s) => (
            <div key={s.title} className="rounded-xl border border-white/[0.07] bg-black/25 p-3.5">
              <h3 className="font-display text-sm font-semibold text-white">{s.title}</h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-300">{s.body}</p>
            </div>
          ))}
        </div>

        <div className="mt-5 flex justify-end">
          <button
            onClick={onClose}
            className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-black transition hover:bg-amber-400"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
};
