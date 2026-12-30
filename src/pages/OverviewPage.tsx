import React from 'react';
import { ArrowRight, ArrowUpRight, ArrowDownRight, Shield, Zap, Activity } from 'lucide-react';
import { AssetSymbol, GexAnalysis, RoutePage } from '../types';
import { ASSET_ORDER, ASSETS, fmtPct, fmtPrice, fmtUsdCompact } from '../lib/format';

interface Props {
  summaries: Partial<Record<AssetSymbol, GexAnalysis>>;
  onNavigate: (r: RoutePage) => void;
  loading: boolean;
}

export const OverviewPage: React.FC<Props> = ({ summaries, onNavigate, loading }) => {
  return (
    <div className="min-h-[calc(100vh-61px)] bg-[#070A0F] terminal-grid">
      <div className="mx-auto max-w-[1600px] space-y-6 px-4 py-6 sm:px-6">
        {/* Hero */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-5">
          <div>
            <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[11px] font-medium text-slate-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse-soft" />
              Delta Exchange Live Options & 15m Perpetual Feed
            </div>
            <h1 className="font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
              Multi-Asset GEX Command Deck
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-slate-400">
              Real-time dealer Gamma Exposure, Call/Put Walls, Black-Scholes Zero Gamma Flip levels, 15-minute candlesticks, and rule-based trade setups across dedicated BTC, ETH, and XAUT trading desks.
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-400">
            <div className="rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-right">
              <div className="text-[10px] uppercase tracking-wider text-slate-500">Settlements</div>
              <div className="font-mono-num text-xs text-slate-200">BTC/ETH 12:00Z · XAUT 16:00Z</div>
            </div>
          </div>
        </div>

        {/* 3 Pair Cards */}
        <div className="grid gap-5 lg:grid-cols-3">
          {ASSET_ORDER.map((sym) => {
            const cfg = ASSETS[sym];
            const data = summaries[sym];
            const primary = data?.tradeSetups.find((s) => s.isPrimary) ?? data?.tradeSetups[0];

            const rangeMin = data ? Math.min(data.putWall?.strike ?? data.spot * 0.96, data.spot) : 0;
            const rangeMax = data ? Math.max(data.callWall?.strike ?? data.spot * 1.04, data.spot) : 1;
            const spotPos =
              data && rangeMax > rangeMin
                ? Math.min(96, Math.max(4, ((data.spot - rangeMin) / (rangeMax - rangeMin)) * 100))
                : 50;

            return (
              <div
                key={sym}
                className="group relative flex flex-col overflow-hidden rounded-3xl border border-white/10 bg-[#0D121A]/90 p-5 shadow-2xl transition duration-200 hover:-translate-y-0.5 hover:border-white/25"
                style={{
                  boxShadow: `0 20px 60px -30px ${cfg.accentHex}55`,
                }}
              >
                {/* Top accent bar */}
                <div
                  className="absolute inset-x-0 top-0 h-1"
                  style={{ background: `linear-gradient(90deg, ${cfg.accentHex}, transparent)` }}
                />

                {/* Card Header */}
                <div className="mb-4 flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className="inline-flex h-8 w-8 items-center justify-center rounded-xl border font-display text-xs font-black"
                        style={{
                          backgroundColor: cfg.accentSoft,
                          borderColor: `${cfg.accentHex}55`,
                          color: cfg.accentHex,
                        }}
                      >
                        {sym === 'XAUT' ? 'Au' : sym.slice(0, 1)}
                      </span>
                      <div>
                        <h2 className="font-display text-lg font-bold text-white leading-tight">
                          {cfg.deskTitle}
                        </h2>
                        <p className="font-mono-num text-[11px] text-slate-400">
                          {cfg.perpSymbol} · {data?.contractCount ?? '—'} live options
                        </p>
                      </div>
                    </div>
                  </div>

                  {data && (
                    <div className="text-right font-mono-num">
                      <div className="text-lg font-bold text-white">{fmtPrice(data.spot, sym)}</div>
                      <div
                        className={`text-[11px] font-semibold ${
                          data.change24hPct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {fmtPct(data.change24hPct, 2)} (24h)
                      </div>
                    </div>
                  )}
                </div>

                {!data ? (
                  <div className="flex flex-1 flex-col items-center justify-center py-12 text-xs text-slate-400">
                    <Activity className="mb-2 h-5 w-5 animate-pulse-soft" style={{ color: cfg.accentHex }} />
                    {loading ? `Loading live ${sym} options chain…` : `Waiting for ${sym} feed`}
                  </div>
                ) : (
                  <>
                    {/* Regime Badge */}
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                          data.regime === 'POSITIVE_GAMMA'
                            ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                            : data.regime === 'NEGATIVE_GAMMA'
                            ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                            : 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                        }`}
                      >
                        {data.regime === 'POSITIVE_GAMMA' ? (
                          <Shield className="h-3 w-3" />
                        ) : (
                          <Zap className="h-3 w-3" />
                        )}
                        {data.regimeLabel}
                      </span>
                      <span className="font-mono-num text-[11px] font-bold text-slate-200">
                        Net:{' '}
                        <span className={data.totalNetGex >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                          {fmtUsdCompact(data.totalNetGex, true)}
                        </span>
                      </span>
                    </div>

                    {/* Key Metrics Grid */}
                    <div className="mb-4 grid grid-cols-2 gap-2.5 font-mono-num text-xs">
                      <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/[0.06] p-2.5">
                        <div className="text-[10px] text-emerald-300/80">Call Wall</div>
                        <div className="mt-0.5 text-sm font-bold text-emerald-300">
                          {fmtPrice(data.callWall?.strike, sym)}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {fmtUsdCompact(data.callWall?.callGex, true)}
                        </div>
                      </div>
                      <div className="rounded-xl border border-rose-500/20 bg-rose-500/[0.06] p-2.5">
                        <div className="text-[10px] text-rose-300/80">Put Wall</div>
                        <div className="mt-0.5 text-sm font-bold text-rose-300">
                          {fmtPrice(data.putWall?.strike, sym)}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {fmtUsdCompact(data.putWall?.putGex, true)}
                        </div>
                      </div>
                      <div className="rounded-xl border border-white/10 bg-black/30 p-2.5">
                        <div className="text-[10px] text-amber-300/80">Gamma Flip</div>
                        <div className="mt-0.5 text-sm font-bold text-amber-300">
                          {fmtPrice(data.gammaFlip, sym)}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {data.distToFlipPct != null ? `${fmtPct(data.distToFlipPct, 2)} away` : 'No flip in ±10%'}
                        </div>
                      </div>
                      <div className="rounded-xl border border-white/10 bg-black/30 p-2.5">
                        <div className="text-[10px] text-sky-300/80">1D Expected Move</div>
                        <div className="mt-0.5 text-sm font-bold text-sky-300">
                          ±{data.expectedMovePct?.toFixed(2) ?? '—'}%
                        </div>
                        <div className="text-[10px] text-slate-400">
                          ATM IV: {data.atmIvPct?.toFixed(1) ?? '—'}%
                        </div>
                      </div>
                    </div>

                    {/* Visual Spot in Put↔Call Wall Range */}
                    <div className="mb-4 rounded-xl border border-white/[0.07] bg-black/25 px-3 py-2.5">
                      <div className="mb-1.5 flex justify-between font-mono-num text-[10px] text-slate-400">
                        <span className="text-rose-300">PW {fmtPrice(data.putWall?.strike, sym)}</span>
                        <span>Spot Position in Wall Range</span>
                        <span className="text-emerald-300">CW {fmtPrice(data.callWall?.strike, sym)}</span>
                      </div>
                      <div className="relative h-2 w-full rounded-full bg-gradient-to-r from-rose-500/40 via-amber-400/30 to-emerald-500/40">
                        <div
                          className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-lg"
                          style={{ left: `${spotPos}%`, backgroundColor: cfg.accentHex }}
                        />
                      </div>
                    </div>

                    {/* Primary Setup Preview */}
                    {primary && (
                      <div className="mb-4 flex-1 rounded-xl border border-white/10 bg-white/[0.03] p-3">
                        <div className="mb-1 flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Top GEX Setup
                          </span>
                          <span
                            className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 font-mono-num text-[10px] font-bold ${
                              primary.direction === 'LONG'
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : primary.direction === 'SHORT'
                                ? 'bg-rose-500/20 text-rose-300'
                                : 'bg-amber-500/20 text-amber-300'
                            }`}
                          >
                            {primary.direction === 'LONG' ? (
                              <ArrowUpRight className="h-3 w-3" />
                            ) : (
                              <ArrowDownRight className="h-3 w-3" />
                            )}
                            {primary.direction} · {primary.confidence}%
                          </span>
                        </div>
                        <div className="text-xs font-semibold text-white">{primary.title}</div>
                        <div className="mt-1 font-mono-num text-[11px] text-slate-400">
                          Entry {fmtPrice(primary.entryLow, sym)}–{fmtPrice(primary.entryHigh, sym)} → T1{' '}
                          <span className="text-emerald-300">{fmtPrice(primary.target1, sym)}</span>
                        </div>
                      </div>
                    )}

                    {/* CTA */}
                    <button
                      onClick={() => onNavigate(sym.toLowerCase() as RoutePage)}
                      className="mt-auto inline-flex w-full items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-bold transition hover:brightness-110"
                      style={{
                        backgroundColor: cfg.accentSoft,
                        borderColor: `${cfg.accentHex}66`,
                        color: cfg.accentHex,
                      }}
                    >
                      Open {sym} Trading Desk
                      <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
                    </button>
                  </>
                )}
              </div>
            );
          })}
        </div>

        {/* Comparison Summary Strip */}
        <div className="grid gap-4 md:grid-cols-3">
          <div className="rounded-2xl border border-white/10 bg-[#0D121A]/80 p-4">
            <h3 className="font-display text-sm font-semibold text-amber-300">BTC · Institutional Wall Desk</h3>
            <p className="mt-1 text-xs text-slate-400">
              Macro layout highlighting 0DTE/1DTE pin dominance, wide 15m TradingView chart, strike-by-strike gamma matrix & wall-fade playbooks.
            </p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-[#0D121A]/80 p-4">
            <h3 className="font-display text-sm font-semibold text-indigo-300">ETH · Volatility & Skew Lab</h3>
            <p className="mt-1 text-xs text-slate-400">
              Dual analytical split with dedicated IV Smile / 25Δ Risk Reversal Skew curve, hedging flow simulator & dynamic breakout setups.
            </p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-[#0D121A]/80 p-4">
            <h3 className="font-display text-sm font-semibold text-yellow-200">XAUT · Gold Gamma Vault</h3>
            <p className="mt-1 text-xs text-slate-400">
              Bullion-themed range channel dashboard tailored to tighter $10 gold strikes, 16:00Z settlements & mean-reversion setups.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
