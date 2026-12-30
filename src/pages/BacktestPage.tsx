import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  Clock,
  Download,
  LineChart,
  RefreshCw,
} from 'lucide-react';
import { AssetSymbol, BacktestConfig, CandlePoint } from '../types';
import { ASSET_ORDER, ASSETS, fmtPrice, fmtUsdCompact } from '../lib/format';
import {
  DEFAULT_BACKTEST_CONFIG,
  exportBacktestCsv,
  runGexBacktest,
} from '../lib/backtestEngine';

interface Props {
  initialAsset: AssetSymbol;
  yearCandles: Partial<Record<AssetSymbol, CandlePoint[]>>;
  loading: boolean;
  onReload: () => void;
  onOpenHistoricPrimary: (asset: AssetSymbol) => void;
}

export const BacktestPage: React.FC<Props> = ({
  initialAsset,
  yearCandles,
  loading,
  onReload,
  onOpenHistoricPrimary,
}) => {
  const [asset, setAsset] = useState<AssetSymbol>(initialAsset);
  const [config, setConfig] = useState<BacktestConfig>(DEFAULT_BACKTEST_CONFIG);
  const cfg = ASSETS[asset];
  const candles = yearCandles[asset] || [];

  const summary = useMemo(() => runGexBacktest(asset, candles, config), [asset, candles, config]);

  return (
    <div className={`min-h-[calc(100vh-61px)] ${cfg.gridClass}`}>
      <div className="mx-auto max-w-[1600px] space-y-5 px-4 py-6 sm:px-6">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <div className="mb-1.5 inline-flex items-center gap-1.5 rounded-full border border-cyan-500/35 bg-cyan-500/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-cyan-200">
              <LineChart className="h-3 w-3" /> Real Delta Exchange Historical Candles
            </div>
            <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">
              1-Year GEX Strategy Backtest
            </h1>
            <p className="mt-1 text-xs text-slate-400">
              {summary.daysCovered > 0
                ? `${asset}USD · ${summary.startDate} → ${summary.endDate} (${summary.daysCovered} days · ${summary.totalBars.toLocaleString()} real 4h candles)`
                : `Loading historical 4h candles for ${asset}USD…`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => onOpenHistoricPrimary(asset)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-400/50 bg-indigo-500/20 px-3.5 py-2 text-xs font-bold text-indigo-100 transition hover:bg-indigo-500/30"
            >
              Historic Primary Setups ({summary.primaryTradesCount})
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={onReload}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Reload 1Y
            </button>
          </div>
        </div>

        {/* Transparent Proxy Notice */}
        <div className="rounded-xl border border-amber-500/25 bg-amber-500/[0.08] px-4 py-2.5 text-xs text-amber-100">
          <b>Methodology Transparency:</b> Delta Exchange&apos;s public API provides real 1-year OHLCV candles (365d for BTC &amp; ETH, 256d for XAUT since listing) but does not archive historical options-chain OI/gamma snapshots. This backtest faithfully simulates our GEX strategy rules using <b>strictly lookahead-free rolling volatility-regime Flip + round-strike swing Wall proxies</b>, conservative stop-first execution, and editable trading fees.
        </div>

        {/* Pair & Parameters Bar */}
        <div className={`${cfg.cardClass} flex flex-wrap items-center justify-between gap-4 rounded-2xl p-4`}>
          <div className="flex flex-wrap items-center gap-2">
            {ASSET_ORDER.map((sym) => (
              <button
                key={sym}
                onClick={() => setAsset(sym)}
                className={`rounded-xl border px-3.5 py-1.5 text-xs font-bold transition ${
                  asset === sym ? 'text-white shadow' : 'border-white/10 bg-black/30 text-slate-400 hover:text-white'
                }`}
                style={
                  asset === sym
                    ? { backgroundColor: ASSETS[sym].accentSoft, borderColor: `${ASSETS[sym].accentHex}77` }
                    : undefined
                }
              >
                {sym}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 font-mono-num text-[11px]">
            <label className="flex items-center gap-1.5 text-slate-300">
              Capital $
              <input
                type="number"
                value={config.initialCapital}
                min={500}
                step={1000}
                onChange={(e) =>
                  setConfig((c) => ({ ...c, initialCapital: Math.max(500, Number(e.target.value) || 10000) }))
                }
                className="w-24 rounded-lg border border-white/15 bg-black/40 px-2 py-1 text-white outline-none"
              />
            </label>
            <label className="flex items-center gap-1.5 text-slate-300">
              Risk/Trade %
              <select
                value={config.riskPerTradePct}
                onChange={(e) => setConfig((c) => ({ ...c, riskPerTradePct: Number(e.target.value) }))}
                className="rounded-lg border border-white/15 bg-black/40 px-2 py-1 text-white outline-none"
              >
                <option value={0.5}>0.5%</option>
                <option value={1}>1.0%</option>
                <option value={1.5}>1.5%</option>
                <option value={2}>2.0%</option>
                <option value={3}>3.0%</option>
              </select>
            </label>
            <label className="flex items-center gap-1.5 text-slate-300">
              Fee %/side
              <input
                type="number"
                value={config.feePctPerSide}
                step={0.01}
                min={0}
                max={0.5}
                onChange={(e) => setConfig((c) => ({ ...c, feePctPerSide: Math.max(0, Number(e.target.value) || 0) }))}
                className="w-16 rounded-lg border border-white/15 bg-black/40 px-2 py-1 text-white outline-none"
              />
            </label>
            <select
              value={config.strategyFilter}
              onChange={(e) =>
                setConfig((c) => ({ ...c, strategyFilter: e.target.value as BacktestConfig['strategyFilter'] }))
              }
              className="rounded-lg border border-white/15 bg-black/40 px-2.5 py-1 text-white outline-none"
            >
              <option value="ALL">All Setups</option>
              <option value="PRIMARY_ONLY">Primary Setups Only</option>
              <option value="POS_GAMMA">Positive-γ Regime Only</option>
              <option value="NEG_GAMMA">Negative-γ Regime Only</option>
            </select>
            {summary.trades.length > 0 && (
              <button
                onClick={() => exportBacktestCsv(summary.trades, asset, config.strategyFilter.toLowerCase())}
                className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-black/30 px-2.5 py-1 text-slate-200 hover:bg-white/10"
              >
                <Download className="h-3 w-3" /> CSV
              </button>
            )}
          </div>
        </div>

        {loading && !candles.length ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-white/10 bg-black/30 py-20 text-sm text-slate-300">
            <RefreshCw className="h-7 w-7 animate-spin text-cyan-400" />
            Downloading 1 year of real Delta Exchange 4h candles for {asset}USD…
          </div>
        ) : (
          <>
            {/* KPI Summary Cards */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8 font-mono-num">
              <div className={`${cfg.cardClass} rounded-2xl p-3`}>
                <div className="text-[10px] uppercase text-slate-400">Net PnL</div>
                <div className={`mt-1 text-lg font-bold ${summary.netPnlUsd >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {fmtUsdCompact(summary.netPnlUsd, true)}
                </div>
                <div className="text-[10px] text-slate-400">
                  {summary.netReturnPct >= 0 ? '+' : ''}
                  {summary.netReturnPct.toFixed(1)}%
                </div>
              </div>
              <div className={`${cfg.cardClass} rounded-2xl p-3`}>
                <div className="text-[10px] uppercase text-slate-400">Final Equity</div>
                <div className="mt-1 text-lg font-bold text-white">{fmtUsdCompact(summary.finalEquity)}</div>
                <div className="text-[10px] text-slate-500">From {fmtUsdCompact(config.initialCapital)}</div>
              </div>
              <div className={`${cfg.cardClass} rounded-2xl p-3`}>
                <div className="text-[10px] uppercase text-slate-400">Win Rate</div>
                <div className="mt-1 text-lg font-bold text-white">{summary.winRatePct.toFixed(1)}%</div>
                <div className="text-[10px] text-slate-500">{summary.wins}W / {summary.losses}L</div>
              </div>
              <div className={`${cfg.cardClass} rounded-2xl p-3`}>
                <div className="text-[10px] uppercase text-slate-400">Profit Factor</div>
                <div className="mt-1 text-lg font-bold text-amber-300">{summary.profitFactor.toFixed(2)}</div>
                <div className="text-[10px] text-slate-500">Avg {summary.avgRMultiple.toFixed(2)}R</div>
              </div>
              <div className={`${cfg.cardClass} rounded-2xl p-3`}>
                <div className="text-[10px] uppercase text-slate-400">Max DD</div>
                <div className="mt-1 text-lg font-bold text-rose-400">-{summary.maxDrawdownPct.toFixed(1)}%</div>
                <div className="text-[10px] text-slate-500">-{fmtUsdCompact(summary.maxDrawdownUsd)}</div>
              </div>
              <div className={`${cfg.cardClass} rounded-2xl p-3`}>
                <div className="text-[10px] uppercase text-slate-400">Sharpe (Est)</div>
                <div className="mt-1 text-lg font-bold text-sky-300">{summary.sharpeProxy.toFixed(2)}</div>
                <div className="text-[10px] text-slate-500">{summary.totalTrades} trades</div>
              </div>
              <div className={`${cfg.cardClass} rounded-2xl p-3`}>
                <div className="text-[10px] uppercase text-slate-400">Total Fees</div>
                <div className="mt-1 text-lg font-bold text-slate-200">{fmtUsdCompact(summary.totalFeesUsd)}</div>
                <div className="text-[10px] text-slate-500">{config.feePctPerSide}% / side</div>
              </div>
              <div className={`${cfg.cardClass} rounded-2xl p-3`}>
                <div className="text-[10px] uppercase text-slate-400">Avg Hold</div>
                <div className="mt-1 text-lg font-bold text-white">{summary.avgHoldHours.toFixed(0)}h</div>
                <div className="text-[10px] text-slate-500">Max 96h cap</div>
              </div>
            </div>

            {/* Equity Curve & Monthly PnL */}
            <div className="grid gap-4 lg:grid-cols-12">
              <div className={`${cfg.cardClass} rounded-2xl p-4 lg:col-span-8`}>
                <h3 className="mb-3 font-display text-sm font-semibold text-white">
                  Equity Curve ({asset}USD · 1-Year GEX Strategy)
                </h3>
                <div className="h-[290px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={summary.equityCurve} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                      <defs>
                        <linearGradient id={`btEq-${asset}`} x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor={cfg.accentHex} stopOpacity={0.38} />
                          <stop offset="95%" stopColor={cfg.accentHex} stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.08)" vertical={false} />
                      <XAxis dataKey="date" tick={{ fill: '#94A3B8', fontSize: 10, fontFamily: 'JetBrains Mono' }} minTickGap={30} />
                      <YAxis
                        tickFormatter={(v) => fmtUsdCompact(v)}
                        tick={{ fill: '#94A3B8', fontSize: 10, fontFamily: 'JetBrains Mono' }}
                        domain={['auto', 'auto']}
                        width={60}
                      />
                      <ReferenceLine y={config.initialCapital} stroke="rgba(148,163,184,0.35)" strokeDasharray="3 3" />
                      <Tooltip
                        content={({ active, payload }) => {
                          if (!active || !payload?.length) return null;
                          const p = payload[0].payload;
                          return (
                            <div className="rounded-xl border border-white/15 bg-[#0D1118]/95 p-2.5 font-mono-num text-[11px] shadow-xl">
                              <div className="font-bold text-white">{p.date}</div>
                              <div className="text-emerald-300">Equity: ${p.equity.toLocaleString()}</div>
                              <div className="text-rose-300">Drawdown: -{p.drawdownPct.toFixed(2)}%</div>
                            </div>
                          );
                        }}
                      />
                      <Area type="monotone" dataKey="equity" stroke={cfg.accentHex} strokeWidth={2.2} fill={`url(#btEq-${asset})`} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className={`${cfg.cardClass} rounded-2xl p-4 lg:col-span-4`}>
                <h3 className="mb-3 font-display text-sm font-semibold text-white">Monthly Net PnL</h3>
                <div className="h-[290px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={summary.monthly} margin={{ top: 8, right: 8, left: 0, bottom: 20 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.08)" vertical={false} />
                      <XAxis dataKey="month" tick={{ fill: '#94A3B8', fontSize: 9, fontFamily: 'JetBrains Mono' }} angle={-35} textAnchor="end" />
                      <YAxis tickFormatter={(v) => fmtUsdCompact(v)} tick={{ fill: '#94A3B8', fontSize: 10, fontFamily: 'JetBrains Mono' }} width={56} />
                      <ReferenceLine y={0} stroke="rgba(148,163,184,0.3)" />
                      <Tooltip
                        content={({ active, payload }) => {
                          if (!active || !payload?.length) return null;
                          const m = payload[0].payload;
                          return (
                            <div className="rounded-xl border border-white/15 bg-[#0D1118]/95 p-2.5 font-mono-num text-[11px] shadow-xl">
                              <div className="font-bold text-white">{m.month}</div>
                              <div className={m.netPnlUsd >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                                Net: {fmtUsdCompact(m.netPnlUsd, true)}
                              </div>
                              <div className="text-slate-400">
                                {m.wins}/{m.trades} wins ({((m.wins / Math.max(m.trades, 1)) * 100).toFixed(0)}%)
                              </div>
                            </div>
                          );
                        }}
                      />
                      <Bar dataKey="netPnlUsd" radius={[3, 3, 0, 0]}>
                        {summary.monthly.map((m) => (
                          <Cell key={m.month} fill={m.netPnlUsd >= 0 ? '#10B981' : '#F43F5E'} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            {/* Best Trading Sessions Table (Real Historical Volatility) */}
            <div className={`${cfg.cardClass} rounded-2xl p-4`}>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-amber-400" />
                  <h3 className="font-display text-sm font-semibold text-white">
                    Real Historical Session Volatility ({asset} · Best Time to Trade)
                  </h3>
                </div>
                {summary.bestTradingWindow && (
                  <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-200">
                    Peak Window: {summary.bestTradingWindow.label} ({summary.bestTradingWindow.istWindow})
                  </span>
                )}
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 font-mono-num">
                {summary.sessionStats.map((w) => (
                  <div
                    key={w.id}
                    className={`rounded-xl border p-3 ${
                      w.isActiveNow ? 'border-amber-400/60 bg-amber-500/10' : 'border-white/[0.08] bg-black/25'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-semibold text-white">
                      <span className="truncate">{w.label}</span>
                      {w.isActiveNow && <span className="rounded bg-amber-400 px-1 text-[9px] text-black">NOW</span>}
                    </div>
                    <div className="mt-0.5 text-[10px] text-slate-300">{w.istWindow}</div>
                    <div className="text-[9px] text-slate-500">{w.utcWindow}</div>
                    <div className="mt-2 flex items-center justify-between">
                      <span className="text-sm font-bold text-white">{w.avgRangePct.toFixed(2)}%</span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${
                          w.volatilityRank === 'HIGH'
                            ? 'bg-rose-500/20 text-rose-300'
                            : w.volatilityRank === 'MEDIUM'
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-emerald-500/20 text-emerald-300'
                        }`}
                      >
                        {w.volatilityRank}
                      </span>
                    </div>
                    <div className="mt-1 font-sans text-[10px] text-slate-400">{w.recommendedStyle}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Trade Ledger */}
            <div className={`${cfg.cardClass} overflow-hidden rounded-2xl`}>
              <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
                <h3 className="font-display text-sm font-semibold text-white">
                  Backtest Trade Ledger ({summary.trades.length} trades)
                </h3>
                <span className="text-[11px] text-slate-400">Most recent 100 shown · CSV has full list</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[920px] text-left font-mono-num text-[11px]">
                  <thead className="border-b border-white/10 bg-black/40 text-[10px] uppercase text-slate-400">
                    <tr>
                      <th className="px-3 py-2">#</th>
                      <th className="px-3 py-2">Entry (UTC)</th>
                      <th className="px-3 py-2">Dir / Tag</th>
                      <th className="px-3 py-2">Type</th>
                      <th className="px-3 py-2 text-right">Entry</th>
                      <th className="px-3 py-2 text-right">Exit</th>
                      <th className="px-3 py-2 text-center">Outcome</th>
                      <th className="px-3 py-2 text-right">Fees</th>
                      <th className="px-3 py-2 text-right">Net PnL</th>
                      <th className="px-3 py-2 text-right">R</th>
                      <th className="px-3 py-2 text-right">Equity</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {[...summary.trades].reverse().slice(0, 100).map((t) => (
                      <tr key={t.id} className="hover:bg-white/[0.03]">
                        <td className="px-3 py-2 text-slate-500">{t.id}</td>
                        <td className="px-3 py-2 whitespace-nowrap text-slate-300">{t.entryDate}</td>
                        <td className="px-3 py-2">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                              t.direction === 'LONG' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'
                            }`}
                          >
                            {t.direction}
                          </span>
                          <span className="ml-1.5 text-[10px] text-slate-400">{t.tag}</span>
                        </td>
                        <td className="px-3 py-2">
                          {t.isPrimary ? (
                            <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-bold text-amber-300">
                              PRIMARY
                            </span>
                          ) : (
                            <span className="text-[10px] text-slate-500">Secondary</span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right text-white">{fmtPrice(t.entryPrice, asset)}</td>
                        <td className="px-3 py-2 text-right text-slate-200">{fmtPrice(t.exitPrice, asset)}</td>
                        <td className="px-3 py-2 text-center text-[10px] text-slate-300">{t.outcome}</td>
                        <td className="px-3 py-2 text-right text-slate-500">-${t.feesUsd.toFixed(2)}</td>
                        <td className={`px-3 py-2 text-right font-bold ${t.netPnlUsd >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                          {t.netPnlUsd >= 0 ? '+' : ''}${t.netPnlUsd.toFixed(2)}
                        </td>
                        <td className={`px-3 py-2 text-right ${t.rMultiple >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                          {t.rMultiple >= 0 ? '+' : ''}
                          {t.rMultiple.toFixed(2)}R
                        </td>
                        <td className="px-3 py-2 text-right text-slate-200">${t.equityAfter.toFixed(0)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
