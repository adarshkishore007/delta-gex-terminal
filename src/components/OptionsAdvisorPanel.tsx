import React from 'react';
import { Clock, Layers, Sparkles, ShieldAlert, TrendingUp } from 'lucide-react';
import { AssetSymbol, GexAnalysis, MarketBundle, SessionWindowStat } from '../types';
import { ASSETS, fmtPrice } from '../lib/format';
import { buildBestTimeAdvisory, buildOptionRecommendations } from '../lib/optionsAdvisor';
import type { BuilderLeg } from '../lib/confluenceEngine';

function buildLegsFromRec(
  rec: ReturnType<typeof buildOptionRecommendations>[number],
  bundle: MarketBundle
): BuilderLeg[] {
  const side: 'BUY' | 'SELL' = rec.action.startsWith('SELL') ? 'SELL' : 'BUY';
  const symbols = [rec.symbol, ...(rec.secondarySymbol ? [rec.secondarySymbol] : [])];
  return symbols.map((sym, idx) => {
    const raw = bundle.options.find((o) => o.symbol === sym);
    const parts = sym.split('-');
    const isCall = parts[0] === 'C' || (raw?.contract_type || '').toLowerCase().includes('call');
    const strike = Number(raw?.strike_price ?? parts[2] ?? 0);
    const mark = Number(raw?.mark_price ?? rec.markPrice ?? 0);
    const bid = Number(raw?.quotes?.best_bid ?? mark * 0.99);
    const ask = Number(raw?.quotes?.best_ask ?? mark * 1.01);
    const rawIv = Number(raw?.quotes?.mark_iv ?? rec.ivPct / 100);
    const iv = rawIv > 3 ? rawIv / 100 : rawIv;
    const rawExpiry = parts[3] || '';
    const expiry =
      rawExpiry.length === 6
        ? `20${rawExpiry.slice(4, 6)}-${rawExpiry.slice(2, 4)}-${rawExpiry.slice(0, 2)}`
        : '';
    return {
      id: `${sym}-${idx}`,
      side,
      type: isCall ? 'call' : 'put',
      symbol: sym,
      strike,
      expiry,
      dte: rec.dteDays,
      qty: 100,
      mark,
      bid,
      ask,
      iv,
      delta: Number(raw?.greeks?.delta ?? rec.delta ?? 0),
      gamma: Number(raw?.greeks?.gamma ?? 0),
      theta: Number(raw?.greeks?.theta ?? 0),
      vega: Number(raw?.greeks?.vega ?? 0),
    };
  });
}

interface Props {
  asset: AssetSymbol;
  bundle: MarketBundle;
  analysis: GexAnalysis;
  sessionStats?: SessionWindowStat[];
}

export const OptionsAdvisorPanel: React.FC<Props> = ({
  asset,
  bundle,
  analysis,
  sessionStats = [],
}) => {
  const cfg = ASSETS[asset];
  const recs = buildOptionRecommendations(bundle, analysis);
  const timing = buildBestTimeAdvisory(asset, sessionStats);

  return (
    <div className={`${cfg.cardClass} rounded-2xl p-4 space-y-4`}>
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div
            className="flex h-8 w-8 items-center justify-center rounded-xl border"
            style={{ backgroundColor: cfg.accentSoft, borderColor: `${cfg.accentHex}44` }}
          >
            <Sparkles className="h-4 w-4" style={{ color: cfg.accentHex }} />
          </div>
          <div>
            <h3 className="font-display text-base font-semibold text-white">
              Best Options Trades & Optimal Timing Advisor
            </h3>
            <p className="text-xs text-slate-400">
              Live tradable Delta Exchange {asset} contracts paired with settlement & volatility windows (IST & UTC)
            </p>
          </div>
        </div>
        <span className="rounded-lg border border-white/10 bg-black/30 px-2.5 py-1 font-mono-num text-[11px] text-amber-200">
          Settlement: {timing.settlementUtc} ({timing.settlementIst})
        </span>
      </div>

      {/* 3 Live Option Contract Recommendations */}
      <div className="grid gap-3 lg:grid-cols-3">
        {recs.map((rec) => {
          const isBuy = rec.action.startsWith('BUY');
          const isStraddle = rec.action === 'STRADDLE';
          const badgeClass = isStraddle
            ? 'border-sky-500/40 bg-sky-500/15 text-sky-300'
            : isBuy
            ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
            : 'border-amber-500/40 bg-amber-500/15 text-amber-200';

          return (
            <div
              key={rec.id}
              className="flex flex-col rounded-2xl border border-white/10 bg-black/30 p-3.5 transition hover:border-white/20"
            >
              <div className="mb-2 flex items-start justify-between gap-2">
                <div>
                  <span className={`inline-flex rounded border px-2 py-0.5 font-mono-num text-[10px] font-bold ${badgeClass}`}>
                    {rec.action}
                  </span>
                  <span className="ml-1.5 text-[10px] uppercase tracking-wider text-slate-400">
                    {rec.roleLabel}
                  </span>
                  <div className="mt-1 font-mono-num text-xs font-bold text-white">
                    {rec.symbol}
                    {rec.secondarySymbol && (
                      <div className="text-[11px] font-medium text-sky-300">+ {rec.secondarySymbol}</div>
                    )}
                  </div>
                </div>
                <div className="text-right font-mono-num">
                  <div className="text-sm font-bold text-white">{rec.score}%</div>
                  <div className="text-[9px] uppercase text-slate-500">Fit</div>
                </div>
              </div>

              <div className="mb-2.5 grid grid-cols-3 gap-1.5 rounded-xl bg-white/[0.03] p-2 font-mono-num text-[10px]">
                <div>
                  <div className="text-slate-500">Mark</div>
                  <div className="font-semibold text-white">{fmtPrice(rec.markPrice, asset)}</div>
                </div>
                <div>
                  <div className="text-slate-500">IV / DTE</div>
                  <div className="font-semibold text-cyan-300">
                    {rec.ivPct.toFixed(1)}% · {rec.dteDays.toFixed(1)}d
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Delta / OI</div>
                  <div className="font-semibold text-slate-200">
                    {rec.delta.toFixed(2)} / {rec.oiCoins.toFixed(1)}
                  </div>
                </div>
              </div>

              <div className="space-y-1 text-[11px] leading-relaxed">
                <p className="text-slate-200">
                  <TrendingUp className="mr-1 inline h-3 w-3 text-emerald-400" />
                  <b>Best for:</b> {rec.bestFor}
                </p>
                <p className="text-slate-400">{rec.rationale}</p>
                <p className="flex items-start gap-1 text-[10px] text-amber-200/80">
                  <ShieldAlert className="mt-0.5 h-3 w-3 shrink-0" />
                  <span>{rec.riskNote}</span>
                </p>
              </div>

              <div className="mt-auto flex items-center justify-end border-t border-white/10 pt-2.5 mt-3">
                <button
                  onClick={() => {
                    const legs = buildLegsFromRec(rec, bundle);
                    window.dispatchEvent(
                      new CustomEvent('delta:open-builder', { detail: { asset, legs } })
                    );
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/40 bg-sky-500/15 px-3 py-1.5 text-[11px] font-semibold text-sky-200 transition hover:bg-sky-500/25"
                >
                  <Layers className="h-3 w-3" />
                  Open in Builder
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Best Time to Trade Sessions Strip */}
      <div className="rounded-2xl border border-white/10 bg-black/25 p-3.5">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-white">
            <Clock className="h-4 w-4 text-amber-400" />
            Best Time Windows to Trade {asset} Options
            {sessionStats.length > 0 && (
              <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-bold uppercase text-emerald-300">
                Real Historical Range
              </span>
            )}
          </div>
          <span className="font-mono-num text-[10px] text-slate-400">
            Pre-expiry Pin Window: {timing.nextExpiryWindow}
          </span>
        </div>

        <p className="mb-3 text-[11px] text-slate-300">{timing.topAdvice}</p>

        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {timing.windows.map((w) => (
            <div
              key={w.id}
              className={`rounded-xl border p-2.5 transition ${
                w.isActiveNow
                  ? 'border-amber-400/60 bg-amber-500/10'
                  : 'border-white/[0.07] bg-white/[0.02]'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-semibold text-white truncate">{w.label}</span>
                {w.isActiveNow && (
                  <span className="shrink-0 rounded bg-amber-400 px-1 py-0.2 text-[8px] font-black text-black">
                    NOW
                  </span>
                )}
              </div>
              <div className="mt-0.5 font-mono-num text-[10px] text-slate-300">{w.istWindow}</div>
              <div className="font-mono-num text-[9px] text-slate-500">{w.utcWindow}</div>
              <div className="mt-1.5 flex items-center justify-between font-mono-num text-[10px]">
                <span
                  className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${
                    w.volatilityRank === 'HIGH'
                      ? 'bg-rose-500/20 text-rose-300'
                      : w.volatilityRank === 'MEDIUM'
                      ? 'bg-amber-500/20 text-amber-300'
                      : 'bg-emerald-500/20 text-emerald-300'
                  }`}
                >
                  {w.volatilityRank} VOL
                </span>
                <span className="text-white">~{w.avgRangePct.toFixed(2)}%</span>
              </div>
              <div className="mt-1 text-[9px] leading-snug text-slate-400">{w.recommendedStyle}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
