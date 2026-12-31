import React from 'react';
import {
  ArrowRight,
  BookmarkPlus,
  CheckCircle2,
  FlaskConical,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import type { LiveOptionsTrade } from '../../lib/optionsPredictions';

interface BestOptionsTradesPanelProps {
  trades: LiveOptionsTrade[];
  loading: boolean;
  qtyContracts: number;
  onQtyChange: (qty: number) => void;
  onLogTrade: (trade: LiveOptionsTrade) => void;
  onOpenInBuilder?: (trade: LiveOptionsTrade) => void;
  loggedIds: Set<string>;
  asset: string;
}

const QTY_PRESETS = [10, 50, 100, 250, 500];

const fmtUsd = (v: number, sign = false) =>
  `${v < 0 ? '-' : sign && v > 0 ? '+' : ''}$${Math.abs(v).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const DIR_STYLE: Record<LiveOptionsTrade['direction'], string> = {
  NEUTRAL: 'border-cyan-500/35 bg-cyan-500/15 text-cyan-300',
  BULLISH: 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300',
  BEARISH: 'border-rose-500/35 bg-rose-500/15 text-rose-300',
  VOLATILITY: 'border-violet-500/35 bg-violet-500/15 text-violet-300',
};

export const BestOptionsTradesPanel: React.FC<BestOptionsTradesPanelProps> = ({
  trades,
  loading,
  qtyContracts,
  onQtyChange,
  onLogTrade,
  onOpenInBuilder,
  loggedIds,
  asset,
}) => {
  return (
    <div className="space-y-4">
      {/* Header & Qty Controls */}
      <div className="desk-card flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Sparkles className="h-4 w-4 text-amber-400" />
            Best Live {asset} Options Trades (Real Delta Exchange India Contracts)
          </div>
          <p className="mt-0.5 text-xs text-slate-400">
            Matched to live strikes, bids/asks, IV &amp; Greeks based on current gamma regime,
            walls &amp; skew. Scaling Qty updates Credit, TP/SL, Greeks &amp; exact fees.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] text-slate-400">Qty (lots):</span>
          <input
            type="number"
            min={1}
            step={1}
            value={qtyContracts}
            onChange={(e) => onQtyChange(Math.max(1, parseInt(e.target.value || '1', 10)))}
            className="w-20 rounded-lg border border-white/10 bg-[#090d14] px-2 py-1 font-mono-num text-xs text-white focus:border-cyan-500/50 focus:outline-none"
          />
          <div className="flex flex-wrap gap-1">
            {QTY_PRESETS.map((q) => (
              <button
                key={q}
                onClick={() => onQtyChange(q)}
                className={`rounded-md border px-2 py-1 font-mono-num text-[10px] font-medium transition ${
                  qtyContracts === q
                    ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-200'
                    : 'border-white/10 bg-white/5 text-slate-400 hover:text-slate-200'
                }`}
              >
                {q}
              </button>
            ))}
          </div>
        </div>
      </div>

      {loading && trades.length === 0 ? (
        <div className="desk-card flex h-44 items-center justify-center rounded-2xl text-xs text-slate-400">
          Matching live Delta India option symbols &amp; strikes...
        </div>
      ) : trades.length === 0 ? (
        <div className="desk-card flex h-40 items-center justify-center rounded-2xl text-xs text-slate-400">
          No valid live options setups found for this snapshot. Try clicking Scan Live Now.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {trades.map((t) => {
            const isCredit = t.netCreditUsd >= 0;
            const isLogged = loggedIds.has(t.id);
            return (
              <div key={t.id} className="desk-card flex flex-col rounded-2xl p-4">
                {/* Card Header */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${DIR_STYLE[t.direction]}`}>
                      {t.direction}
                    </span>
                    <span className="rounded-md border border-white/10 bg-white/5 px-2 py-0.5 font-mono-num text-[10px] text-slate-300">
                      {t.expiry} ({t.dte}d)
                    </span>
                    <span className="rounded-md bg-cyan-500/15 px-1.5 py-0.5 font-mono-num text-[10px] font-semibold text-cyan-300">
                      POP {t.popPct.toFixed(0)}%
                    </span>
                    <span className="rounded-md bg-amber-500/15 px-1.5 py-0.5 font-mono-num text-[10px] font-semibold text-amber-300">
                      Conf {t.confidencePct.toFixed(0)}%
                    </span>
                  </div>
                  <span className="font-mono-num text-[11px] text-slate-400">
                    Fees ~<span className="text-amber-300">{fmtUsd(t.estimatedFeesUsd)}</span>
                  </span>
                </div>

                <h3 className="mt-2 font-display text-base font-semibold text-white">{t.name}</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">{t.whyRightNow}</p>

                {/* Real Delta India Legs Table */}
                <div className="mt-3 overflow-x-auto rounded-xl border border-white/10 bg-[#090d14]/85">
                  <table className="w-full min-w-[460px] border-collapse text-left font-mono-num text-[11px]">
                    <thead className="border-b border-white/5 text-[10px] uppercase text-slate-500">
                      <tr>
                        <th className="px-2.5 py-1.5">Side</th>
                        <th className="px-2.5 py-1.5">Live Symbol</th>
                        <th className="px-2.5 py-1.5 text-right">Strike</th>
                        <th className="px-2.5 py-1.5 text-right">Mark</th>
                        <th className="px-2.5 py-1.5 text-right">IV</th>
                        <th className="px-2.5 py-1.5 text-right">Δ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {t.legs.map((l, i) => (
                        <tr key={i}>
                          <td className="px-2.5 py-1.5">
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                l.side === 'SELL'
                                  ? 'bg-rose-500/15 text-rose-300'
                                  : 'bg-emerald-500/15 text-emerald-300'
                              }`}
                            >
                              {l.side}
                            </span>
                          </td>
                          <td className="px-2.5 py-1.5 text-slate-200">{l.symbol}</td>
                          <td className="px-2.5 py-1.5 text-right text-slate-300">
                            ${l.strike.toLocaleString()}
                          </td>
                          <td className="px-2.5 py-1.5 text-right text-slate-200">
                            ${l.mark.toFixed(2)}
                          </td>
                          <td className="px-2.5 py-1.5 text-right text-cyan-300">
                            {(l.iv * 100).toFixed(1)}%
                          </td>
                          <td className="px-2.5 py-1.5 text-right text-slate-400">
                            {l.delta.toFixed(2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Credit/Debit, Max Profit/Loss, TP & SL */}
                <div className="mt-3 grid grid-cols-2 gap-2 font-mono-num text-[11px] sm:grid-cols-4">
                  <div className="rounded-lg border border-white/10 bg-[#090d14]/70 p-2">
                    <div className="text-[10px] text-slate-500">
                      {isCredit ? 'Net Credit' : 'Net Debit'}
                    </div>
                    <div className={`font-bold ${isCredit ? 'text-emerald-300' : 'text-amber-300'}`}>
                      {fmtUsd(t.netCreditUsd, isCredit)}
                    </div>
                  </div>
                  <div className="rounded-lg border border-white/10 bg-[#090d14]/70 p-2">
                    <div className="text-[10px] text-slate-500">Max Profit / Loss</div>
                    <div className="text-slate-200">
                      <span className="text-emerald-300">{fmtUsd(t.maxProfitUsd)}</span>
                      <span className="mx-1 text-slate-600">/</span>
                      <span className="text-rose-300">{t.isDefinedRisk ? fmtUsd(t.maxLossUsd) : 'Unl.'}</span>
                    </div>
                  </div>
                  <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/[0.06] p-2">
                    <div className="flex items-center gap-1 text-[10px] text-emerald-400">
                      <CheckCircle2 className="h-3 w-3" /> TP Target
                    </div>
                    <div className="font-bold text-emerald-300">{fmtUsd(t.tpUsd, true)}</div>
                  </div>
                  <div className="rounded-lg border border-rose-500/25 bg-rose-500/[0.06] p-2">
                    <div className="flex items-center gap-1 text-[10px] text-rose-400">
                      <ShieldAlert className="h-3 w-3" /> SL Stop
                    </div>
                    <div className="font-bold text-rose-300">{fmtUsd(t.slUsd, true)}</div>
                  </div>
                </div>

                {/* Net Greeks & Breakevens */}
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/5 bg-white/[0.02] px-2.5 py-1.5 font-mono-num text-[10px] text-slate-400">
                  <span>
                    BE:{' '}
                    <span className="text-slate-200">
                      {t.breakevens.map((b) => `$${b.toLocaleString('en-US', { maximumFractionDigits: 0 })}`).join(' / ')}
                    </span>
                  </span>
                  <span className="flex items-center gap-2.5">
                    <span>Δ <span className="text-slate-200">{t.netDelta.toFixed(3)}</span></span>
                    <span>Θ/d <span className={t.netThetaPerDay >= 0 ? 'text-emerald-300' : 'text-rose-300'}>{fmtUsd(t.netThetaPerDay, true)}</span></span>
                    <span>Γ <span className="text-cyan-300">{t.netGamma.toFixed(4)}</span></span>
                    <span>ν <span className="text-violet-300">{fmtUsd(t.netVega, true)}</span></span>
                  </span>
                </div>

                {/* TP/SL Note & Risk Note */}
                <div className="mt-2.5 space-y-1 text-[11px] text-slate-400">
                  <div>
                    <span className="text-emerald-300/90 font-medium">TP:</span> {t.tpPriceNote}{' '}
                    <span className="mx-1 text-slate-600">·</span>
                    <span className="text-rose-300/90 font-medium">SL:</span> {t.slPriceNote}
                  </div>
                  <div className="text-slate-500">{t.riskNote}</div>
                </div>

                {/* Action Buttons */}
                <div className="mt-auto flex flex-wrap items-center justify-end gap-2 border-t border-white/10 pt-3 mt-3">
                  {onOpenInBuilder && (
                    <button
                      onClick={() => onOpenInBuilder(t)}
                      className="inline-flex items-center gap-1 rounded-xl border border-sky-400/40 bg-sky-500/15 px-3 py-1.5 text-[11px] font-semibold text-sky-200 transition hover:bg-sky-500/25"
                    >
                      Open in Builder
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  )}
                  <a
                    href="#/options-lab"
                    className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] font-medium text-slate-200 transition hover:bg-white/10"
                  >
                    <FlaskConical className="h-3 w-3 text-cyan-400" />
                    Backtest in Lab
                    <ArrowRight className="h-3 w-3" />
                  </a>
                  <button
                    onClick={() => onLogTrade(t)}
                    disabled={isLogged}
                    className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-[11px] font-semibold transition ${
                      isLogged
                        ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300 cursor-default'
                        : 'border-amber-400/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                    }`}
                  >
                    {isLogged ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Logged
                      </>
                    ) : (
                      <>
                        <BookmarkPlus className="h-3.5 w-3.5" />
                        Log Prediction
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
