import React, { useMemo, useState } from 'react';
import { Activity, Info, Layers, Shield, Waves } from 'lucide-react';
import type {
  BigPlayerAlignment,
  BigPlayersReport,
  BigPlayerStance,
} from '../../lib/bigPlayersEngine';
import type { SideBias } from '../../lib/smartMoneyEngine';

interface BigPlayersPanelProps {
  report: BigPlayersReport | null;
  loading: boolean;
  asset: string;
}

const fmtCompact = (v: number, sign = false) => {
  const abs = Math.abs(v);
  const pfx = v < 0 ? '-' : sign && v > 0 ? '+' : '';
  if (abs >= 1e9) return `${pfx}$${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${pfx}$${(abs / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${pfx}$${(abs / 1e3).toFixed(1)}K`;
  return `${pfx}$${abs.toFixed(0)}`;
};

const STANCE_BADGE: Record<BigPlayerStance, string> = {
  BULLISH: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
  BEARISH: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
  NEUTRAL_PIN: 'border-cyan-500/40 bg-cyan-500/15 text-cyan-300',
  DIVERGENT: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  VOLATILITY_BUILD: 'border-violet-500/40 bg-violet-500/15 text-violet-300',
};

const ALIGN_BADGE: Record<BigPlayerAlignment, { label: string; cls: string }> = {
  ALIGNED_BULL: { label: 'Aligned Bullish', cls: 'text-emerald-300 bg-emerald-500/10 border-emerald-500/25' },
  ALIGNED_BEAR: { label: 'Aligned Bearish', cls: 'text-rose-300 bg-rose-500/10 border-rose-500/25' },
  DIVERGENT: { label: 'Divergent Flow', cls: 'text-amber-300 bg-amber-500/10 border-amber-500/25' },
  PINNING: { label: 'Range / Pinning', cls: 'text-cyan-300 bg-cyan-500/10 border-cyan-500/25' },
};

const BIAS_META: Record<SideBias, { label: string; cls: string }> = {
  call_buy: { label: 'Call Buy*', cls: 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300' },
  call_sell: { label: 'Call Sell*', cls: 'border-amber-500/30 bg-amber-500/15 text-amber-300' },
  put_buy: { label: 'Put Buy*', cls: 'border-rose-500/30 bg-rose-500/15 text-rose-300' },
  put_sell: { label: 'Put Sell*', cls: 'border-cyan-500/30 bg-cyan-500/15 text-cyan-300' },
};

export const BigPlayersPanel: React.FC<BigPlayersPanelProps> = ({
  report,
  loading,
  asset,
}) => {
  const [optFilter, setOptFilter] = useState<'ALL' | 'call' | 'put'>('ALL');
  const [tapeFilter, setTapeFilter] = useState<'ALL' | 'WHALE' | 'BUY' | 'SELL'>('ALL');

  const filteredOpts = useMemo(() => {
    if (!report) return [];
    return report.topOptionsPositions.filter((p) =>
      optFilter === 'ALL' ? true : p.type === optFilter
    );
  }, [report, optFilter]);

  const filteredTape = useMemo(() => {
    if (!report) return [];
    return report.futures.whalePrints.filter((p) => {
      if (tapeFilter === 'WHALE') return p.isWhale;
      if (tapeFilter === 'BUY') return p.side === 'BUY';
      if (tapeFilter === 'SELL') return p.side === 'SELL';
      return true;
    });
  }, [report, tapeFilter]);

  if (!report && loading) {
    return (
      <div className="desk-card flex h-56 items-center justify-center rounded-2xl text-sm text-slate-400">
        Loading live {asset} Big Player Options + Futures positioning...
      </div>
    );
  }
  if (!report) {
    return (
      <div className="desk-card flex h-44 items-center justify-center rounded-2xl text-sm text-slate-400">
        Click <span className="mx-1 text-emerald-300">Scan Live Now</span> to load Big Players data.
      </div>
    );
  }

  const { optionsSummary: os, futures: fut, verdict } = report;
  const optTotal = Math.max(1, os.callBuyUsd + os.callSellUsd + os.putBuyUsd + os.putSellUsd);
  const seg = (val: number) => `${Math.max(0, (val / optTotal) * 100).toFixed(1)}%`;
  const alignMeta = ALIGN_BADGE[verdict.alignment];

  return (
    <div className="space-y-4">
      {/* Combined Verdict Banner */}
      <div className="desk-card rounded-2xl border border-white/15 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded-lg border px-2.5 py-1 text-xs font-bold ${STANCE_BADGE[verdict.stance]}`}>
              {verdict.stance.replace('_', ' ')}
            </span>
            <span className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${alignMeta.cls}`}>
              {alignMeta.label}
            </span>
            <span className="text-[11px] text-slate-500">
              {report.dataSource.toUpperCase()} live feed · {asset} Options + Perp
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5 font-mono-num text-[10px]">
            {verdict.watchLevels.map((lvl, i) => (
              <span
                key={i}
                className="rounded-md border border-white/10 bg-[#090d14] px-2 py-0.5 text-slate-200"
              >
                {lvl}
              </span>
            ))}
          </div>
        </div>

        <h2 className="mt-2.5 font-display text-lg font-semibold text-white">
          {verdict.headline}
        </h2>
        <p className="mt-1 text-sm leading-relaxed text-slate-300">{verdict.summary}</p>

        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/[0.04] px-3 py-2 text-xs text-slate-200">
            <span className="font-semibold text-cyan-300">Options Signal: </span>
            {verdict.optionsSignal}
          </div>
          <div className="rounded-xl border border-amber-500/20 bg-amber-500/[0.04] px-3 py-2 text-xs text-slate-200">
            <span className="font-semibold text-amber-300">Futures Signal: </span>
            {verdict.futuresSignal}
          </div>
        </div>
      </div>

      {/* Side-by-Side Summary Cards */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Options Big Players Summary */}
        <div className="desk-card rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Layers className="h-4 w-4 text-cyan-400" />
              Big Player Options Positioning
            </div>
            <span className="font-mono-num text-xs text-slate-400">
              Total OI <span className="font-semibold text-white">{fmtCompact(os.totalOiUsd)}</span>
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 font-mono-num text-xs">
            <div className="rounded-xl border border-emerald-500/15 bg-emerald-500/[0.05] px-3 py-2">
              <div className="text-[10px] text-emerald-400">Call OI</div>
              <div className="text-sm font-bold text-emerald-200">{fmtCompact(os.callOiUsd)}</div>
              <div className="text-[10px] text-slate-400">
                Buy {fmtCompact(os.callBuyUsd)} · Sell {fmtCompact(os.callSellUsd)}
              </div>
            </div>
            <div className="rounded-xl border border-rose-500/15 bg-rose-500/[0.05] px-3 py-2">
              <div className="text-[10px] text-rose-400">Put OI</div>
              <div className="text-sm font-bold text-rose-200">{fmtCompact(os.putOiUsd)}</div>
              <div className="text-[10px] text-slate-400">
                Buy {fmtCompact(os.putBuyUsd)} · Sell {fmtCompact(os.putSellUsd)}
              </div>
            </div>
          </div>

          {/* 4-segment bar */}
          <div>
            <div className="flex h-3 w-full overflow-hidden rounded-full bg-white/5">
              <div style={{ width: seg(os.callBuyUsd) }} className="bg-emerald-500" title={`Call Buy: ${fmtCompact(os.callBuyUsd)}`} />
              <div style={{ width: seg(os.callSellUsd) }} className="bg-amber-400" title={`Call Sell: ${fmtCompact(os.callSellUsd)}`} />
              <div style={{ width: seg(os.putBuyUsd) }} className="bg-rose-500" title={`Put Buy: ${fmtCompact(os.putBuyUsd)}`} />
              <div style={{ width: seg(os.putSellUsd) }} className="bg-cyan-400" title={`Put Sell: ${fmtCompact(os.putSellUsd)}`} />
            </div>
            <div className="mt-1.5 flex flex-wrap justify-between gap-2 font-mono-num text-[10px] text-slate-400">
              <span className="text-emerald-300">■ Call Buy {seg(os.callBuyUsd)}</span>
              <span className="text-amber-300">■ Call Sell {seg(os.callSellUsd)}</span>
              <span className="text-rose-300">■ Put Buy {seg(os.putBuyUsd)}</span>
              <span className="text-cyan-300">■ Put Sell {seg(os.putSellUsd)}</span>
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#090d14]/75 px-3 py-2 text-xs text-slate-300">
            <span className="font-semibold text-white">Dominant Lean ({os.dominantPct.toFixed(0)}%): </span>
            {os.dominantNote}
          </div>
        </div>

        {/* Futures / Perp Big Players Summary */}
        <div className="desk-card rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Activity className="h-4 w-4 text-amber-400" />
              Big Player Futures ({fut.symbol})
            </div>
            <span
              className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${
                fut.fundingCrowding === 'longs_crowded'
                  ? 'border-amber-500/35 bg-amber-500/15 text-amber-300'
                  : fut.fundingCrowding === 'shorts_crowded'
                  ? 'border-cyan-500/35 bg-cyan-500/15 text-cyan-300'
                  : 'border-white/10 bg-white/5 text-slate-300'
              }`}
            >
              {fut.fundingCrowding.replace('_', ' ')}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 font-mono-num text-xs sm:grid-cols-4">
            <div className="rounded-xl border border-white/5 bg-[#090d14]/80 px-2.5 py-2">
              <div className="text-[10px] text-slate-500">Perp OI</div>
              <div className="font-bold text-white">{fmtCompact(fut.oiUsd)}</div>
            </div>
            <div className="rounded-xl border border-white/5 bg-[#090d14]/80 px-2.5 py-2">
              <div className="text-[10px] text-slate-500">24h Vol</div>
              <div className="font-bold text-slate-200">{fmtCompact(fut.volume24hUsd)}</div>
            </div>
            <div className="rounded-xl border border-white/5 bg-[#090d14]/80 px-2.5 py-2">
              <div className="text-[10px] text-slate-500">Funding ({fut.fundingPeriodHrs}h)</div>
              <div className={`font-bold ${fut.fundingRatePct >= 0 ? 'text-amber-300' : 'text-cyan-300'}`}>
                {fut.fundingRatePct >= 0 ? '+' : ''}
                {fut.fundingRatePct.toFixed(4)}%
              </div>
            </div>
            <div className="rounded-xl border border-white/5 bg-[#090d14]/80 px-2.5 py-2">
              <div className="text-[10px] text-slate-500">Basis</div>
              <div className="font-bold text-slate-200">
                {fut.basisPct >= 0 ? '+' : ''}
                {fut.basisPct.toFixed(3)}%
              </div>
            </div>
          </div>

          {/* Whale Buy vs Sell Bar */}
          <div>
            <div className="mb-1 flex items-center justify-between font-mono-num text-[11px]">
              <span className="text-emerald-300">
                Whale Buy {fmtCompact(fut.whaleBuyUsd)} ({fut.whaleBuyPct.toFixed(0)}%)
              </span>
              <span className="text-slate-500">
                Net {fmtCompact(fut.whaleNetUsd, true)}
              </span>
              <span className="text-rose-300">
                Whale Sell {fmtCompact(fut.whaleSellUsd)} ({(100 - fut.whaleBuyPct).toFixed(0)}%)
              </span>
            </div>
            <div className="flex h-3 w-full overflow-hidden rounded-full bg-white/5">
              <div style={{ width: `${Math.max(0, Math.min(100, fut.whaleBuyPct)).toFixed(1)}%` }} className="bg-emerald-500" />
              <div style={{ width: `${Math.max(0, Math.min(100, 100 - fut.whaleBuyPct)).toFixed(1)}%` }} className="bg-rose-500" />
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#090d14]/75 px-3 py-2 text-xs text-slate-300">
            {fut.crowdingNote}{' '}
            <span className="text-slate-500">
              (Whale threshold ≥ {fmtCompact(fut.whaleThresholdUsd)} · {fut.totalTradesSampled} recent prints)
            </span>
          </div>
        </div>
      </div>

      {/* Top 12 Big Player Options Positions Table */}
      <div className="desk-card overflow-hidden rounded-2xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Shield className="h-4 w-4 text-cyan-400" />
            Top 12 Institutional-Size {asset} Options Positions
          </div>
          <div className="flex gap-1">
            {(['ALL', 'call', 'put'] as const).map((f) => (
              <button
                key={f}
                onClick={() => setOptFilter(f)}
                className={`rounded-md border px-2 py-0.5 text-[11px] font-medium uppercase transition ${
                  optFilter === f
                    ? 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200'
                    : 'border-white/10 text-slate-400 hover:text-slate-200'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] border-collapse text-left text-xs">
            <thead className="bg-[#090d14]/90 text-[10px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-3 py-2">Symbol</th>
                <th className="px-3 py-2">Expiry</th>
                <th className="px-3 py-2 text-right">Strike</th>
                <th className="px-3 py-2 text-right">OI $</th>
                <th className="px-3 py-2 text-right">24h Turnover</th>
                <th className="px-3 py-2 text-right">Vol/OI</th>
                <th className="px-3 py-2 text-right">IV</th>
                <th className="px-3 py-2">Inferred Side*</th>
                <th className="px-3 py-2">What They Are Betting On</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 font-mono-num">
              {filteredOpts.map((p) => {
                const bias = BIAS_META[p.sideBias];
                return (
                  <tr key={p.symbol} className="hover:bg-white/[0.03]">
                    <td className="px-3 py-2 font-semibold text-slate-100">{p.symbol}</td>
                    <td className="px-3 py-2 text-[11px] text-slate-400">
                      {p.expiry} ({p.dte}d)
                    </td>
                    <td className="px-3 py-2 text-right text-slate-200">
                      ${p.strike.toLocaleString()}
                    </td>
                    <td className="px-3 py-2 text-right font-semibold text-white">
                      {fmtCompact(p.oiUsd)}
                    </td>
                    <td className="px-3 py-2 text-right text-slate-300">
                      {fmtCompact(p.turnoverUsd)}
                    </td>
                    <td className="px-3 py-2 text-right text-amber-300">{p.volToOi.toFixed(2)}x</td>
                    <td className="px-3 py-2 text-right text-cyan-300">{(p.iv * 100).toFixed(1)}%</td>
                    <td className="px-3 py-2">
                      <span className={`inline-flex rounded border px-1.5 py-0.5 text-[10px] font-semibold ${bias.cls}`}>
                        {bias.label}
                      </span>{' '}
                      <span className="text-[10px] text-slate-500">{p.sideConfidence.toFixed(0)}%</span>
                    </td>
                    <td className="max-w-xs px-3 py-2 font-sans text-[11px] text-slate-300">
                      {p.betInterpretation}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Live Futures Whale Prints Tape */}
      <div className="desk-card overflow-hidden rounded-2xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Waves className="h-4 w-4 text-emerald-400" />
            Live {fut.symbol} Futures Whale Prints Tape (Real Taker Aggressor)
          </div>
          <div className="flex gap-1">
            {(['ALL', 'WHALE', 'BUY', 'SELL'] as const).map((f) => (
              <button
                key={f}
                onClick={() => setTapeFilter(f)}
                className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition ${
                  tapeFilter === f
                    ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                    : 'border-white/10 text-slate-400 hover:text-slate-200'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        <div className="max-h-72 overflow-auto">
          <table className="w-full min-w-[640px] border-collapse text-left font-mono-num text-xs">
            <thead className="sticky top-0 bg-[#090d14] text-[10px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-3 py-2">Time (UTC)</th>
                <th className="px-3 py-2">Side</th>
                <th className="px-3 py-2 text-right">Price</th>
                <th className="px-3 py-2 text-right">Size ({asset})</th>
                <th className="px-3 py-2 text-right">Notional $</th>
                <th className="px-3 py-2">Tag</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {filteredTape.map((w) => (
                <tr key={w.id} className={w.isWhale ? 'bg-amber-500/[0.04]' : 'hover:bg-white/[0.02]'}>
                  <td className="px-3 py-1.5 text-[11px] text-slate-400">
                    {new Date(w.timeMs).toISOString().slice(11, 19)}
                  </td>
                  <td className="px-3 py-1.5">
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                        w.side === 'BUY'
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-rose-500/15 text-rose-300'
                      }`}
                    >
                      {w.side}
                    </span>
                  </td>
                  <td className="px-3 py-1.5 text-right text-slate-200">
                    ${w.price.toLocaleString('en-US', { minimumFractionDigits: w.price >= 1000 ? 1 : 2, maximumFractionDigits: w.price >= 1000 ? 1 : 2 })}
                  </td>
                  <td className="px-3 py-1.5 text-right text-slate-300">{w.sizeCoins.toFixed(3)}</td>
                  <td className="px-3 py-1.5 text-right font-semibold text-white">
                    {fmtCompact(w.notionalUsd)}
                  </td>
                  <td className="px-3 py-1.5 font-sans">
                    {w.isWhale ? (
                      <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                        WHALE
                      </span>
                    ) : (
                      <span className="text-[10px] text-slate-600">print</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Transparency Footnote */}
      <div className="flex items-start gap-2 rounded-xl border border-white/10 bg-[#090d14]/70 px-3.5 py-2.5 text-[11px] text-slate-400">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
        <span>{verdict.transparencyNote}</span>
      </div>
    </div>
  );
};
