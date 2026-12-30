import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  Download,
  Flame,
  RefreshCw,
  ShieldAlert,
  Target,
  Timer,
  Waves,
  Zap,
} from 'lucide-react';
import { AssetSymbol, CandlePoint } from '../types';
import { ASSET_ORDER, ASSETS, fmtPct, fmtPrice, fmtTimeShort, fmtUsdCompact } from '../lib/format';
import {
  LiveTradePrint,
  OiCandle,
  OrderflowResolution,
  fetchOrderflowBundle,
} from '../lib/orderflowApi';
import {
  BigTradesStrategyMode,
  analyzeOrderflow,
  exportAbsorptionBacktestCsv,
  exportBigTradesBacktestCsv,
  runAbsorptionBacktest,
  runBigTradesBacktest,
} from '../lib/orderflowEngine';
import { OrderflowChart } from '../components/OrderflowChart';

interface Props {
  yearCandles: Partial<Record<AssetSymbol, CandlePoint[]>>;
  yearLoading: boolean;
  onReloadYear: () => void;
}

const LOOKBACK_PRESETS: Array<{ label: string; res: OrderflowResolution; days: number }> = [
  { label: '1m · 1D', res: '1m', days: 1 },
  { label: '3m · 3D', res: '3m', days: 3 },
  { label: '5m · 3D', res: '5m', days: 3 },
  { label: '5m · 7D', res: '5m', days: 7 },
  { label: '15m · 7D', res: '15m', days: 7 },
  { label: '15m · 14D', res: '15m', days: 14 },
  { label: '30m · 14D', res: '30m', days: 14 },
  { label: '1h · 30D', res: '1h', days: 30 },
];

export const OrderflowPage: React.FC<Props> = ({ yearCandles, yearLoading, onReloadYear }) => {
  const [asset, setAsset] = useState<AssetSymbol>('BTC');
  const [presetIdx, setPresetIdx] = useState<number>(4); // default 15m · 7D
  const [volThresh, setVolThresh] = useState<number>(2.2);
  const [autoSec, setAutoSec] = useState<number>(15);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [onlyWhales, setOnlyWhales] = useState<boolean>(false);

  const [candles, setCandles] = useState<CandlePoint[]>([]);
  const [oiCandles, setOiCandles] = useState<OiCandle[]>([]);
  const [trades, setTrades] = useState<LiveTradePrint[]>([]);
  const [fetchedAt, setFetchedAt] = useState<string | null>(null);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);

  // Backtest settings
  const [btTab, setBtTab] = useState<'absorption' | 'bigtrades' | 'compare'>('bigtrades');
  const [btMode, setBtMode] = useState<BigTradesStrategyMode>('FOLLOW');
  const [btCapital, setBtCapital] = useState<number>(10000);
  const [btRiskPct, setBtRiskPct] = useState<number>(1.5);
  const [btFeePct, setBtFeePct] = useState<number>(0.05);

  const preset = LOOKBACK_PRESETS[presetIdx];
  const cfg = ASSETS[asset];
  const abortRef = useRef<AbortController | null>(null);

  const loadOrderflow = useCallback(async () => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setLoading(true);
    setError(null);
    try {
      const bundle = await fetchOrderflowBundle(asset, preset.res, preset.days, ctrl.signal);
      setCandles(bundle.candles);
      setOiCandles(bundle.oiCandles);
      setTrades(bundle.trades);
      setFetchedAt(bundle.fetchedAt);
      setLatencyMs(bundle.latencyMs);
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setError((err as Error).message || 'Failed to load live orderflow data');
      }
    } finally {
      setLoading(false);
    }
  }, [asset, preset.res, preset.days]);

  useEffect(() => {
    loadOrderflow();
    return () => abortRef.current?.abort();
  }, [loadOrderflow]);

  useEffect(() => {
    if (!autoSec || autoSec <= 0) return;
    const id = window.setInterval(() => {
      loadOrderflow();
    }, autoSec * 1000);
    return () => window.clearInterval(id);
  }, [autoSec, loadOrderflow]);

  const analysis = useMemo(
    () => analyzeOrderflow(asset, candles, oiCandles, trades, volThresh),
    [asset, candles, oiCandles, trades, volThresh]
  );

  const absBacktest = useMemo(
    () =>
      runAbsorptionBacktest(
        asset,
        yearCandles[asset] || [],
        Math.max(1.5, volThresh - 0.3),
        btCapital,
        btRiskPct,
        btFeePct
      ),
    [asset, yearCandles, volThresh, btCapital, btRiskPct, btFeePct]
  );

  const bigFollowBt = useMemo(
    () =>
      runBigTradesBacktest(
        asset,
        yearCandles[asset] || [],
        Math.max(1.6, volThresh - 0.2),
        'FOLLOW',
        btCapital,
        btRiskPct,
        btFeePct
      ),
    [asset, yearCandles, volThresh, btCapital, btRiskPct, btFeePct]
  );

  const bigFadeBt = useMemo(
    () =>
      runBigTradesBacktest(
        asset,
        yearCandles[asset] || [],
        Math.max(1.6, volThresh - 0.2),
        'FADE',
        btCapital,
        btRiskPct,
        btFeePct
      ),
    [asset, yearCandles, volThresh, btCapital, btRiskPct, btFeePct]
  );

  const bigBt = btMode === 'FOLLOW' ? bigFollowBt : bigFadeBt;

  const displayedTrades = onlyWhales ? trades.filter((t) => t.isWhale) : trades;

  return (
    <div className="min-h-[calc(100vh-61px)] bg-[#070B10] terminal-grid">
      <div className="mx-auto max-w-[1600px] space-y-5 px-4 py-5 sm:px-6">
        {/* Header & Live Refresh Bar */}
        <div className="relative overflow-hidden rounded-3xl border border-cyan-500/25 bg-gradient-to-r from-cyan-950/50 via-[#0C111A] to-emerald-950/30 p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-cyan-400/40 bg-cyan-500/20 text-cyan-300 shadow-lg shadow-cyan-500/15">
                <Waves className="h-6 w-6" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-display text-2xl font-bold text-white">
                    Orderflow, Absorption & Sudden OI / CVD Desk
                  </h1>
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase text-emerald-300">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse-soft" />
                    Live Tape + 1W History
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-400">
                  Big volume spikes, passive bid/ask absorption zones, live taker CVD, sudden OI surges, trade setups & 1-year absorption PnL backtest
                </p>
              </div>
            </div>

            {/* Dedicated Orderflow Refresh & Auto-Refresh */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="hidden items-center gap-1.5 rounded-lg border border-white/10 bg-black/40 px-2.5 py-1.5 font-mono-num text-[11px] text-slate-400 md:flex">
                <span className={`h-1.5 w-1.5 rounded-full ${loading ? 'bg-amber-400 animate-pulse-soft' : 'bg-emerald-400'}`} />
                {fetchedAt ? fmtTimeShort(fetchedAt) : 'Loading…'}
                {latencyMs != null && <span className="text-slate-500">· {latencyMs}ms</span>}
              </div>

              <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-black/40 px-2 py-1.5 text-[11px] text-slate-300">
                <Timer className="h-3.5 w-3.5 text-cyan-400" />
                <select
                  value={autoSec}
                  onChange={(e) => setAutoSec(Number(e.target.value))}
                  className="bg-transparent font-mono-num text-[11px] font-semibold text-white outline-none cursor-pointer"
                >
                  <option value={0} className="bg-slate-900">Auto: Off</option>
                  <option value={5} className="bg-slate-900">Auto: 5s</option>
                  <option value={10} className="bg-slate-900">Auto: 10s</option>
                  <option value={15} className="bg-slate-900">Auto: 15s</option>
                  <option value={30} className="bg-slate-900">Auto: 30s</option>
                </select>
              </div>

              <button
                onClick={loadOrderflow}
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 px-3.5 py-1.5 text-xs font-bold text-black shadow-lg shadow-cyan-500/20 transition hover:brightness-110 disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                {loading ? 'Syncing…' : 'Refresh Flow'}
              </button>
            </div>
          </div>

          {/* Controls Strip */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {ASSET_ORDER.map((sym) => (
                <button
                  key={sym}
                  onClick={() => setAsset(sym)}
                  className={`rounded-lg border px-3 py-1 font-mono-num text-xs font-bold transition ${
                    asset === sym ? 'text-white shadow' : 'border-white/10 bg-black/30 text-slate-400 hover:text-white'
                  }`}
                  style={
                    asset === sym
                      ? { backgroundColor: ASSETS[sym].accentSoft, borderColor: `${ASSETS[sym].accentHex}88` }
                      : undefined
                  }
                >
                  {sym}
                </button>
              ))}

              <div className="mx-1 h-4 w-px bg-white/10" />

              {LOOKBACK_PRESETS.map((p, idx) => (
                <button
                  key={p.label}
                  onClick={() => setPresetIdx(idx)}
                  className={`rounded-lg border px-2.5 py-1 font-mono-num text-[11px] font-medium transition ${
                    presetIdx === idx
                      ? 'border-cyan-400/60 bg-cyan-500/20 text-cyan-200'
                      : 'border-white/5 bg-black/30 text-slate-400 hover:text-white'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 text-[11px] text-slate-300">
              <span>Big Vol Threshold:</span>
              {[1.8, 2.2, 2.8, 3.5].map((v) => (
                <button
                  key={v}
                  onClick={() => setVolThresh(v)}
                  className={`rounded-md border px-2 py-0.5 font-mono-num text-[11px] font-semibold transition ${
                    volThresh === v
                      ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
                      : 'border-white/10 bg-black/30 text-slate-400 hover:text-white'
                  }`}
                >
                  {v}×
                </button>
              ))}
            </div>
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs text-rose-200">
            {error}
          </div>
        )}

        {/* KPI Strip */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6 font-mono-num">
          <div className="desk-card rounded-2xl p-3">
            <div className="text-[10px] uppercase text-slate-400">{cfg.perpSymbol} Spot</div>
            <div className="mt-1 text-lg font-bold text-white">{fmtPrice(analysis.spot, asset)}</div>
            <div className="text-[10px] text-slate-500">{candles.length} live bars</div>
          </div>
          <div className="desk-card rounded-2xl p-3">
            <div className="text-[10px] uppercase text-slate-400">Live OI ({asset})</div>
            <div className="mt-1 text-lg font-bold text-amber-300">
              {analysis.latestOi != null ? analysis.latestOi.toFixed(1) : '—'}
            </div>
            <div
              className={`text-[10px] font-semibold ${
                (analysis.oi24hChangePct ?? 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              24h: {fmtPct(analysis.oi24hChangePct, 2)}
            </div>
          </div>
          <div className="desk-card rounded-2xl p-3">
            <div className="text-[10px] uppercase text-slate-400">Live Tick CVD</div>
            <div
              className={`mt-1 text-lg font-bold ${
                analysis.tickDeltaUsd >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {fmtUsdCompact(analysis.tickDeltaUsd, true)}
            </div>
            <div className="text-[10px] text-slate-400">
              {analysis.tickBuySharePct.toFixed(0)}% Buy / {(100 - analysis.tickBuySharePct).toFixed(0)}% Sell
            </div>
          </div>
          <div className="desk-card rounded-2xl p-3">
            <div className="text-[10px] uppercase text-emerald-300/80">Bid Absorption</div>
            <div className="mt-1 text-lg font-bold text-emerald-300">
              {analysis.activeBullishZone ? fmtPrice(analysis.activeBullishZone.midPrice, asset) : '—'}
            </div>
            <div className="text-[10px] text-slate-400">
              {analysis.activeBullishZone ? `${analysis.activeBullishZone.volRatio}× vol · ${analysis.activeBullishZone.status}` : 'None active'}
            </div>
          </div>
          <div className="desk-card rounded-2xl p-3">
            <div className="text-[10px] uppercase text-rose-300/80">Ask Absorption</div>
            <div className="mt-1 text-lg font-bold text-rose-300">
              {analysis.activeBearishZone ? fmtPrice(analysis.activeBearishZone.midPrice, asset) : '—'}
            </div>
            <div className="text-[10px] text-slate-400">
              {analysis.activeBearishZone ? `${analysis.activeBearishZone.volRatio}× vol · ${analysis.activeBearishZone.status}` : 'None active'}
            </div>
          </div>
          <div className="desk-card rounded-2xl p-3">
            <div className="text-[10px] uppercase text-slate-400">Alerts / Whales</div>
            <div className="mt-1 text-lg font-bold text-cyan-300">
              {analysis.suddenEvents.length} / {analysis.whaleCount}
            </div>
            <div className="text-[10px] text-slate-500">{analysis.spikes.length} vol spikes</div>
          </div>
        </div>

        {/* Main Hero Row: 1-Week Chart + CVD/OI (8 cols) | Live Sudden OI/CVD Feed + Big Prints (4 cols) */}
        <div className="grid gap-4 xl:grid-cols-12">
          <div className="xl:col-span-8">
            <OrderflowChart
              asset={asset}
              candles={candles}
              analysis={analysis}
              resolutionLabel={preset.label}
              loading={loading}
            />
          </div>

          <div className="space-y-4 xl:col-span-4">
            {/* Sudden OI & CVD Alerts Feed */}
            <div className="rounded-2xl border border-amber-500/25 bg-[#0C1118]/90 p-4">
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Zap className="h-4 w-4 text-amber-400" />
                  <h3 className="font-display text-sm font-bold text-white">
                    Live Sudden OI & CVD Feed
                  </h3>
                </div>
                <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-amber-300">
                  {analysis.suddenEvents.length} Events
                </span>
              </div>

              <div className="max-h-[300px] space-y-1.5 overflow-y-auto pr-1">
                {!analysis.suddenEvents.length ? (
                  <p className="py-6 text-center text-xs text-slate-500">
                    No sudden OI or CVD bursts detected above threshold yet.
                  </p>
                ) : (
                  analysis.suddenEvents.map((ev) => {
                    const clsStyle =
                      ev.classification === 'LONG BUILDUP' || ev.classification === 'BID ABSORPTION'
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                        : ev.classification === 'SHORT BUILDUP' || ev.classification === 'ASK ABSORPTION'
                        ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                        : ev.classification === 'LONG LIQUIDATION'
                        ? 'border-orange-500/40 bg-orange-500/15 text-orange-300'
                        : 'border-sky-500/40 bg-sky-500/15 text-sky-300';
                    return (
                      <div
                        key={ev.id}
                        className="rounded-xl border border-white/[0.06] bg-black/30 px-2.5 py-2 text-[11px]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className={`rounded border px-1.5 py-0.5 font-mono-num text-[9px] font-bold ${clsStyle}`}>
                            {ev.classification}
                          </span>
                          <span className="font-mono-num text-[10px] text-slate-400">
                            {ev.timeLabel} · {fmtPrice(ev.price, asset)}
                          </span>
                        </div>
                        <div className="mt-1 flex items-center justify-between gap-2 text-[10px] text-slate-300">
                          <span>{ev.detail}</span>
                          {ev.severity === 'EXTREME' && (
                            <span className="shrink-0 rounded bg-rose-500 px-1 text-[8px] font-black text-white">
                              EXTREME
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Live Big Prints Whale Tape (/v2/trades) */}
            <div className="rounded-2xl border border-cyan-500/25 bg-[#0C1118]/90 p-4">
              <div className="mb-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Flame className="h-4 w-4 text-cyan-400" />
                  <h3 className="font-display text-sm font-bold text-white">
                    Live Trade Prints (True Taker CVD)
                  </h3>
                </div>
                <button
                  onClick={() => setOnlyWhales((v) => !v)}
                  className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold transition ${
                    onlyWhales
                      ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
                      : 'border-white/10 bg-black/30 text-slate-400 hover:text-white'
                  }`}
                >
                  {onlyWhales ? 'Whales Only' : 'All Prints'}
                </button>
              </div>

              {/* Buy vs Sell Taker Pressure Bar */}
              <div className="mb-2.5">
                <div className="mb-1 flex justify-between font-mono-num text-[10px]">
                  <span className="text-emerald-300">
                    Buy Taker {fmtUsdCompact(analysis.tickBuyUsd)} ({analysis.tickBuySharePct.toFixed(0)}%)
                  </span>
                  <span className="text-rose-300">
                    Sell Taker {fmtUsdCompact(analysis.tickSellUsd)} ({(100 - analysis.tickBuySharePct).toFixed(0)}%)
                  </span>
                </div>
                <div className="flex h-2 w-full overflow-hidden rounded-full bg-rose-500/40">
                  <div
                    className="h-full bg-emerald-400 transition-all"
                    style={{ width: `${analysis.tickBuySharePct}%` }}
                  />
                </div>
              </div>

              <div className="max-h-[290px] overflow-y-auto pr-1">
                <table className="w-full font-mono-num text-[10px]">
                  <thead className="sticky top-0 bg-[#0C1118] text-[9px] uppercase text-slate-500">
                    <tr>
                      <th className="py-1 text-left">Time</th>
                      <th className="py-1 text-left">Side</th>
                      <th className="py-1 text-right">Price</th>
                      <th className="py-1 text-right">USD Value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.04]">
                    {displayedTrades.slice(0, 40).map((t) => (
                      <tr
                        key={t.id}
                        className={t.isWhale ? 'bg-amber-500/[0.08]' : 'hover:bg-white/[0.02]'}
                      >
                        <td className="py-1 text-slate-400">
                          {new Date(t.timeMs).toLocaleTimeString([], { hour12: false })}
                        </td>
                        <td
                          className={`py-1 font-bold ${
                            t.side === 'BUY' ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {t.side}
                          {t.isWhale && (
                            <span className="ml-1 rounded bg-amber-400/25 px-1 text-[8px] text-amber-200">
                              BIG
                            </span>
                          )}
                        </td>
                        <td className="py-1 text-right text-slate-200">{fmtPrice(t.price, asset)}</td>
                        <td className={`py-1 text-right font-semibold ${t.isWhale ? 'text-amber-200' : 'text-slate-300'}`}>
                          {fmtUsdCompact(t.notionalUsd)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>

        {/* Absorption Trade Setups */}
        <div className="rounded-2xl border border-white/10 bg-[#0C1118]/90 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Target className="h-4 w-4 text-emerald-400" />
              <h3 className="font-display text-base font-bold text-white">
                Trade Suggestions at Absorption Locations
              </h3>
            </div>
            <span className="text-[11px] text-slate-400">
              Built directly from unmitigated bid/ask absorption pockets on the live chart
            </span>
          </div>

          {!analysis.setups.length ? (
            <p className="text-xs text-slate-500">
              No active absorption zones found at this volume threshold — try lowering threshold to 1.8×.
            </p>
          ) : (
            <div className="grid gap-3.5 lg:grid-cols-3">
              {analysis.setups.map((s) => {
                const isLong = s.direction === 'LONG';
                return (
                  <div
                    key={s.id}
                    className={`rounded-2xl border p-4 ${
                      isLong
                        ? 'border-emerald-500/30 bg-emerald-500/[0.05]'
                        : 'border-rose-500/30 bg-rose-500/[0.05]'
                    }`}
                  >
                    <div className="mb-2 flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-0.5 rounded px-2 py-0.5 font-mono-num text-[10px] font-bold ${
                              isLong ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'
                            }`}
                          >
                            {isLong ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
                            {s.direction}
                          </span>
                          <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono-num text-[9px] font-semibold text-slate-200">
                            {s.zoneStatus} · {s.volRatio}× VOL
                          </span>
                        </div>
                        <h4 className="mt-1 font-display text-sm font-bold text-white">{s.title}</h4>
                      </div>
                      <div className="text-right font-mono-num">
                        <div className="text-sm font-bold text-white">{s.confidence}%</div>
                        <div className="text-[9px] text-slate-400">Strength</div>
                      </div>
                    </div>

                    <div className="mb-2.5 grid grid-cols-2 gap-2 rounded-xl border border-white/10 bg-black/35 p-2.5 font-mono-num text-[11px]">
                      <div>
                        <div className="text-[9px] uppercase text-slate-400">Absorbed Entry Zone</div>
                        <div className="font-semibold text-white">
                          {fmtPrice(s.entryLow, asset)} – {fmtPrice(s.entryHigh, asset)}
                        </div>
                      </div>
                      <div>
                        <div className="flex items-center gap-1 text-[9px] uppercase text-rose-400">
                          <ShieldAlert className="h-2.5 w-2.5" /> Stop Loss
                        </div>
                        <div className="font-semibold text-rose-300">{fmtPrice(s.stopLoss, asset)}</div>
                      </div>
                      <div>
                        <div className="text-[9px] uppercase text-emerald-400">Targets (T1 / T2)</div>
                        <div className="font-semibold text-emerald-300">
                          {fmtPrice(s.target1, asset)} / {fmtPrice(s.target2, asset)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[9px] uppercase text-slate-400">Risk : Reward</div>
                        <div className="font-bold text-sky-300">1 : {s.rr.toFixed(2)}</div>
                      </div>
                    </div>

                    <p className="text-[11px] text-slate-200">
                      <b className="text-amber-300">Trigger:</b> {s.trigger}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-400">{s.rationale}</p>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Live Big Volume Trades Indicator Setups */}
        <div className="rounded-2xl border border-amber-500/25 bg-[#0C1118]/90 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Flame className="h-4 w-4 text-amber-400" />
              <h3 className="font-display text-base font-bold text-white">
                Big Trades Indicator — Live Trade Suggestions ({asset})
              </h3>
            </div>
            <span className="text-[11px] text-slate-400">
              {analysis.spikes.length} big volume spikes ({volThresh}×+ avg) detected in {preset.label}
            </span>
          </div>

          {!analysis.bigTradeSetups.length ? (
            <p className="text-xs text-slate-500">
              No big volume spikes found above {volThresh}× avg volume in this window — try lowering threshold to 1.8×.
            </p>
          ) : (
            <div className="grid gap-3.5 lg:grid-cols-3">
              {analysis.bigTradeSetups.map((s) => {
                const isLong = s.direction === 'LONG';
                return (
                  <div
                    key={s.id}
                    className={`rounded-2xl border p-4 ${
                      isLong
                        ? 'border-amber-500/30 bg-amber-500/[0.04]'
                        : 'border-rose-500/30 bg-rose-500/[0.04]'
                    }`}
                  >
                    <div className="mb-2 flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-0.5 rounded px-2 py-0.5 font-mono-num text-[10px] font-bold ${
                              isLong ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'
                            }`}
                          >
                            {isLong ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
                            {s.direction}
                          </span>
                          <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono-num text-[9px] font-bold text-amber-200">
                            {s.mode} · {s.volRatio}×
                          </span>
                        </div>
                        <h4 className="mt-1 font-display text-sm font-bold text-white">{s.title}</h4>
                      </div>
                      <span className="font-mono-num text-[10px] text-slate-400">{s.dateLabel}</span>
                    </div>

                    <div className="mb-2 grid grid-cols-2 gap-2 rounded-xl border border-white/10 bg-black/35 p-2.5 font-mono-num text-[11px]">
                      <div>
                        <div className="text-[9px] uppercase text-slate-400">Entry Zone</div>
                        <div className="font-semibold text-white">
                          {fmtPrice(s.entryLow, asset)} – {fmtPrice(s.entryHigh, asset)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[9px] uppercase text-rose-400">Stop Loss</div>
                        <div className="font-semibold text-rose-300">{fmtPrice(s.stopLoss, asset)}</div>
                      </div>
                      <div>
                        <div className="text-[9px] uppercase text-emerald-400">Targets (T1 / T2)</div>
                        <div className="font-semibold text-emerald-300">
                          {fmtPrice(s.target1, asset)} / {fmtPrice(s.target2, asset)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[9px] uppercase text-slate-400">R:R</div>
                        <div className="font-bold text-sky-300">1 : {s.rr.toFixed(1)}</div>
                      </div>
                    </div>

                    <p className="text-[11px] text-slate-200">
                      <b className="text-amber-300">Trigger:</b> {s.trigger}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-400">{s.rationale}</p>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* All Detected Absorption Zones Table */}
        <div className="rounded-2xl border border-white/10 bg-[#0C1118]/90 overflow-hidden">
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
            <h3 className="font-display text-sm font-bold text-white">
              Marked Absorption Areas ({analysis.absorptionZones.length} detected in {preset.label})
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left font-mono-num text-[11px]">
              <thead className="bg-black/40 text-[10px] uppercase text-slate-400">
                <tr>
                  <th className="px-3 py-2">Time (UTC)</th>
                  <th className="px-3 py-2">Type</th>
                  <th className="px-3 py-2 text-right">Absorbed Zone</th>
                  <th className="px-3 py-2 text-right">Vol Ratio</th>
                  <th className="px-3 py-2 text-right">Wick %</th>
                  <th className="px-3 py-2 text-right">Dist %</th>
                  <th className="px-3 py-2 text-center">Status</th>
                  <th className="px-3 py-2 text-right">Strength</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {analysis.absorptionZones.map((z) => (
                  <tr key={z.id} className="hover:bg-white/[0.03]">
                    <td className="px-3 py-2 text-slate-300">{z.dateLabel}</td>
                    <td className="px-3 py-2">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                          z.type === 'BULLISH'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-rose-500/20 text-rose-300'
                        }`}
                      >
                        {z.type === 'BULLISH' ? 'BID ABSORB' : 'ASK ABSORB'}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right text-white">
                      {fmtPrice(z.zoneLow, asset)} – {fmtPrice(z.zoneHigh, asset)}
                    </td>
                    <td className="px-3 py-2 text-right font-semibold text-amber-300">{z.volRatio}×</td>
                    <td className="px-3 py-2 text-right text-slate-300">{z.wickPct}%</td>
                    <td className={`px-3 py-2 text-right ${z.distancePct >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                      {fmtPct(z.distancePct, 2)}
                    </td>
                    <td className="px-3 py-2 text-center">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${
                          z.status === 'ACTIVE'
                            ? 'bg-cyan-500/20 text-cyan-300'
                            : z.status === 'RETESTED'
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-slate-600/30 text-slate-400'
                        }`}
                      >
                        {z.status}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right font-bold text-white">{z.strengthScore}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* 1-Year Historic Orderflow Backtests: Big Trades Indicator & Absorption */}
        <div className="space-y-4 rounded-3xl border border-indigo-500/25 bg-[#0A0F1A]/90 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Activity className="h-4 w-4 text-indigo-400" />
                <h2 className="font-display text-lg font-bold text-white">
                  1-Year Historic Orderflow Trades & PnL ({asset}USD)
                </h2>
              </div>
              <p className="mt-0.5 text-xs text-slate-400">
                {absBacktest.daysCovered > 0
                  ? `${absBacktest.startDate} → ${absBacktest.endDate} (${absBacktest.daysCovered} days · ${absBacktest.totalBars.toLocaleString()} real Delta 4h candles · stop-first execution)`
                  : 'Loading 1-year historical Delta Exchange 4h candles…'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 font-mono-num text-[11px]">
              {/* Backtest Switcher Tabs */}
              <div className="flex rounded-xl border border-white/10 bg-black/45 p-0.5">
                <button
                  onClick={() => setBtTab('bigtrades')}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                    btTab === 'bigtrades' ? 'bg-amber-500 text-black' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Big Trades (1Y)
                </button>
                <button
                  onClick={() => setBtTab('absorption')}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                    btTab === 'absorption' ? 'bg-emerald-500 text-black' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Absorption (1Y)
                </button>
                <button
                  onClick={() => setBtTab('compare')}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                    btTab === 'compare' ? 'bg-indigo-500 text-white' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Compare
                </button>
              </div>

              {btTab === 'bigtrades' && (
                <div className="flex rounded-lg border border-white/10 bg-black/45 p-0.5">
                  {(['FOLLOW', 'FADE'] as BigTradesStrategyMode[]).map((m) => (
                    <button
                      key={m}
                      onClick={() => setBtMode(m)}
                      className={`rounded-md px-2 py-0.5 text-[10px] font-bold transition ${
                        btMode === m ? 'bg-white/20 text-white' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              )}

              <label className="flex items-center gap-1 text-slate-300">
                Cap $
                <input
                  type="number"
                  value={btCapital}
                  min={500}
                  step={1000}
                  onChange={(e) => setBtCapital(Math.max(500, Number(e.target.value) || 10000))}
                  className="w-20 rounded-lg border border-white/15 bg-black/40 px-2 py-1 text-white outline-none"
                />
              </label>
              <label className="flex items-center gap-1 text-slate-300">
                Risk %
                <select
                  value={btRiskPct}
                  onChange={(e) => setBtRiskPct(Number(e.target.value))}
                  className="rounded-lg border border-white/15 bg-black/40 px-1.5 py-1 text-white outline-none"
                >
                  <option value={0.5}>0.5%</option>
                  <option value={1}>1.0%</option>
                  <option value={1.5}>1.5%</option>
                  <option value={2}>2.0%</option>
                </select>
              </label>
              <label className="flex items-center gap-1 text-slate-300">
                Fee %
                <input
                  type="number"
                  value={btFeePct}
                  step={0.01}
                  min={0}
                  onChange={(e) => setBtFeePct(Math.max(0, Number(e.target.value) || 0))}
                  className="w-14 rounded-lg border border-white/15 bg-black/40 px-1.5 py-1 text-white outline-none"
                />
              </label>
              <button
                onClick={onReloadYear}
                disabled={yearLoading}
                className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-black/40 px-2.5 py-1 text-slate-200 hover:bg-white/10"
              >
                <RefreshCw className={`h-3 w-3 ${yearLoading ? 'animate-spin' : ''}`} /> Reload 1Y
              </button>
              {btTab === 'absorption' && absBacktest.trades.length > 0 && (
                <button
                  onClick={() => exportAbsorptionBacktestCsv(absBacktest.trades, asset)}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-1 text-emerald-200 hover:bg-emerald-500/25"
                >
                  <Download className="h-3 w-3" /> CSV
                </button>
              )}
              {btTab === 'bigtrades' && bigBt.trades.length > 0 && (
                <button
                  onClick={() => exportBigTradesBacktestCsv(bigBt.trades, asset, btMode)}
                  className="inline-flex items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-500/15 px-2.5 py-1 text-amber-200 hover:bg-amber-500/25"
                >
                  <Download className="h-3 w-3" /> CSV
                </button>
              )}
            </div>
          </div>

          {yearLoading && !absBacktest.trades.length && !bigBt.trades.length ? (
            <div className="py-12 text-center text-sm text-slate-400">
              Loading 1-year historical candles from Delta Exchange…
            </div>
          ) : btTab === 'compare' ? (
            <div className="overflow-x-auto rounded-xl border border-white/10 bg-black/30">
              <table className="w-full min-w-[700px] text-left font-mono-num text-xs">
                <thead className="bg-black/50 text-[10px] uppercase text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Strategy ({asset}USD · 1Y)</th>
                    <th className="px-4 py-3 text-right">Trades</th>
                    <th className="px-4 py-3 text-right">Win Rate</th>
                    <th className="px-4 py-3 text-right">Profit Factor</th>
                    <th className="px-4 py-3 text-right">Avg R</th>
                    <th className="px-4 py-3 text-right">Max DD</th>
                    <th className="px-4 py-3 text-right">Fees</th>
                    <th className="px-4 py-3 text-right">Net PnL</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {[
                    { name: 'Absorption (Bid/Ask Reject)', data: absBacktest, accent: 'text-emerald-300' },
                    { name: 'Big Trades Indicator — FOLLOW', data: bigFollowBt, accent: 'text-amber-300' },
                    { name: 'Big Trades Indicator — FADE', data: bigFadeBt, accent: 'text-cyan-300' },
                  ].map((row) => (
                    <tr key={row.name} className="hover:bg-white/[0.03]">
                      <td className={`px-4 py-3 font-sans font-semibold ${row.accent}`}>{row.name}</td>
                      <td className="px-4 py-3 text-right text-slate-200">{row.data.totalTrades}</td>
                      <td className="px-4 py-3 text-right text-white">{row.data.winRatePct.toFixed(1)}%</td>
                      <td className="px-4 py-3 text-right text-amber-200">{row.data.profitFactor.toFixed(2)}</td>
                      <td className={`px-4 py-3 text-right ${row.data.avgRMultiple >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                        {row.data.avgRMultiple >= 0 ? '+' : ''}
                        {row.data.avgRMultiple.toFixed(2)}R
                      </td>
                      <td className="px-4 py-3 text-right text-rose-400">-{row.data.maxDrawdownPct.toFixed(1)}%</td>
                      <td className="px-4 py-3 text-right text-slate-400">{fmtUsdCompact(row.data.totalFeesUsd)}</td>
                      <td className={`px-4 py-3 text-right font-bold ${row.data.netPnlUsd >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {fmtUsdCompact(row.data.netPnlUsd, true)} ({fmtPct(row.data.netReturnPct, 1)})
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (() => {
            const activeBt = btTab === 'bigtrades' ? bigBt : absBacktest;
            const eqColor = btTab === 'bigtrades' ? '#F59E0B' : '#10B981';
            return (
            <>
              {/* PnL KPIs */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6 font-mono-num">
                <div className="rounded-xl border border-white/10 bg-black/35 p-3">
                  <div className="text-[10px] uppercase text-slate-400">Net PnL</div>
                  <div className={`mt-1 text-lg font-bold ${activeBt.netPnlUsd >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {fmtUsdCompact(activeBt.netPnlUsd, true)}
                  </div>
                  <div className="text-[10px] text-slate-400">{fmtPct(activeBt.netReturnPct, 1)}</div>
                </div>
                <div className="rounded-xl border border-white/10 bg-black/35 p-3">
                  <div className="text-[10px] uppercase text-slate-400">Final Equity</div>
                  <div className="mt-1 text-lg font-bold text-white">{fmtUsdCompact(activeBt.finalEquity)}</div>
                  <div className="text-[10px] text-slate-500">Fees: {fmtUsdCompact(activeBt.totalFeesUsd)}</div>
                </div>
                <div className="rounded-xl border border-white/10 bg-black/35 p-3">
                  <div className="text-[10px] uppercase text-slate-400">Win Rate</div>
                  <div className="mt-1 text-lg font-bold text-white">{activeBt.winRatePct.toFixed(1)}%</div>
                  <div className="text-[10px] text-slate-500">
                    {activeBt.wins}W / {activeBt.losses}L ({activeBt.totalTrades})
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-black/35 p-3">
                  <div className="text-[10px] uppercase text-slate-400">Profit Factor</div>
                  <div className="mt-1 text-lg font-bold text-amber-300">{activeBt.profitFactor.toFixed(2)}</div>
                  <div className="text-[10px] text-slate-500">Avg {activeBt.avgRMultiple.toFixed(2)}R</div>
                </div>
                <div className="rounded-xl border border-white/10 bg-black/35 p-3">
                  <div className="text-[10px] uppercase text-slate-400">Max DD</div>
                  <div className="mt-1 text-lg font-bold text-rose-400">-{activeBt.maxDrawdownPct.toFixed(1)}%</div>
                  <div className="text-[10px] text-slate-500">Peak to trough</div>
                </div>
                <div className="rounded-xl border border-white/10 bg-black/35 p-3">
                  <div className="text-[10px] uppercase text-slate-400">Best / Worst</div>
                  <div className="mt-1 text-xs font-bold text-emerald-400">+{fmtUsdCompact(activeBt.bestTradeUsd)}</div>
                  <div className="text-xs font-bold text-rose-400">{fmtUsdCompact(activeBt.worstTradeUsd)}</div>
                </div>
              </div>

              {/* Charts */}
              <div className="grid gap-4 lg:grid-cols-12">
                <div className="rounded-2xl border border-white/10 bg-black/30 p-3.5 lg:col-span-8">
                  <h4 className="mb-2 text-xs font-semibold text-white">
                    {btTab === 'bigtrades'
                      ? `Big Trades Indicator (${btMode}) Equity Curve`
                      : 'Absorption Strategy Equity Curve'}
                  </h4>
                  <div className="h-[220px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={activeBt.equityCurve}>
                        <defs>
                          <linearGradient id={`btEqGrad-${btTab}-${asset}`} x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor={eqColor} stopOpacity={0.35} />
                            <stop offset="95%" stopColor={eqColor} stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.08)" vertical={false} />
                        <XAxis dataKey="date" tick={{ fill: '#94A3B8', fontSize: 10, fontFamily: 'JetBrains Mono' }} minTickGap={30} />
                        <YAxis tickFormatter={(v) => fmtUsdCompact(v)} tick={{ fill: '#94A3B8', fontSize: 10, fontFamily: 'JetBrains Mono' }} domain={['auto', 'auto']} width={58} />
                        <ReferenceLine y={btCapital} stroke="rgba(148,163,184,0.3)" strokeDasharray="3 3" />
                        <Tooltip />
                        <Area type="monotone" dataKey="equity" stroke={eqColor} strokeWidth={2} fill={`url(#btEqGrad-${btTab}-${asset})`} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="rounded-2xl border border-white/10 bg-black/30 p-3.5 lg:col-span-4">
                  <h4 className="mb-2 text-xs font-semibold text-white">Monthly PnL</h4>
                  <div className="h-[220px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={activeBt.monthly} margin={{ bottom: 18 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.08)" vertical={false} />
                        <XAxis dataKey="month" tick={{ fill: '#94A3B8', fontSize: 9, fontFamily: 'JetBrains Mono' }} angle={-35} textAnchor="end" />
                        <YAxis tickFormatter={(v) => fmtUsdCompact(v)} tick={{ fill: '#94A3B8', fontSize: 10, fontFamily: 'JetBrains Mono' }} width={52} />
                        <ReferenceLine y={0} stroke="rgba(148,163,184,0.3)" />
                        <Tooltip />
                        <Bar dataKey="netPnlUsd" radius={[3, 3, 0, 0]}>
                          {activeBt.monthly.map((m) => (
                            <Cell key={m.month} fill={m.netPnlUsd >= 0 ? '#10B981' : '#F43F5E'} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              {/* Trade-by-Trade Ledger */}
              <div className="overflow-x-auto rounded-xl border border-white/10 bg-black/25">
                <table className="w-full min-w-[860px] text-left font-mono-num text-[11px]">
                  <thead className="bg-black/50 text-[10px] uppercase text-slate-400">
                    <tr>
                      <th className="px-3 py-2">#</th>
                      <th className="px-3 py-2">Entry (UTC)</th>
                      <th className="px-3 py-2">Signal / Dir</th>
                      <th className="px-3 py-2 text-right">Vol Ratio</th>
                      <th className="px-3 py-2 text-right">Entry</th>
                      <th className="px-3 py-2 text-right">Exit</th>
                      <th className="px-3 py-2 text-center">Outcome</th>
                      <th className="px-3 py-2 text-right">Fees</th>
                      <th className="px-3 py-2 text-right">Net PnL</th>
                      <th className="px-3 py-2 text-right">R</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {btTab === 'bigtrades'
                      ? [...bigBt.trades].reverse().slice(0, 80).map((t) => (
                          <tr key={t.id} className="hover:bg-white/[0.03]">
                            <td className="px-3 py-1.5 text-slate-500">{t.id}</td>
                            <td className="px-3 py-1.5 whitespace-nowrap text-slate-300">{t.entryDate}</td>
                            <td className="px-3 py-1.5">
                              <span
                                className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                  t.direction === 'LONG' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'
                                }`}
                              >
                                {t.spikeSide === 'BUY_SPIKE' ? 'BIG BUY' : 'BIG SELL'} {t.mode} · {t.direction}
                              </span>
                            </td>
                            <td className="px-3 py-1.5 text-right text-amber-300">{t.volRatio}×</td>
                            <td className="px-3 py-1.5 text-right text-white">{fmtPrice(t.entryPrice, asset)}</td>
                            <td className="px-3 py-1.5 text-right text-slate-200">{fmtPrice(t.exitPrice, asset)}</td>
                            <td className="px-3 py-1.5 text-center text-[10px] text-slate-300">{t.outcome}</td>
                            <td className="px-3 py-1.5 text-right text-slate-500">-${t.feesUsd.toFixed(2)}</td>
                            <td className={`px-3 py-1.5 text-right font-bold ${t.netPnlUsd >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                              {t.netPnlUsd >= 0 ? '+' : ''}${t.netPnlUsd.toFixed(2)}
                            </td>
                            <td className={`px-3 py-1.5 text-right ${t.rMultiple >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                              {t.rMultiple >= 0 ? '+' : ''}
                              {t.rMultiple.toFixed(2)}R
                            </td>
                          </tr>
                        ))
                      : [...absBacktest.trades].reverse().slice(0, 80).map((t) => (
                          <tr key={t.id} className="hover:bg-white/[0.03]">
                            <td className="px-3 py-1.5 text-slate-500">{t.id}</td>
                            <td className="px-3 py-1.5 whitespace-nowrap text-slate-300">{t.entryDate}</td>
                            <td className="px-3 py-1.5">
                              <span
                                className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                  t.direction === 'LONG' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'
                                }`}
                              >
                                {t.type === 'BULLISH' ? 'BID ABS' : 'ASK ABS'} · {t.direction}
                              </span>
                            </td>
                            <td className="px-3 py-1.5 text-right text-amber-300">{t.volRatio}×</td>
                            <td className="px-3 py-1.5 text-right text-white">{fmtPrice(t.entryPrice, asset)}</td>
                            <td className="px-3 py-1.5 text-right text-slate-200">{fmtPrice(t.exitPrice, asset)}</td>
                            <td className="px-3 py-1.5 text-center text-[10px] text-slate-300">{t.outcome}</td>
                            <td className="px-3 py-1.5 text-right text-slate-500">-${t.feesUsd.toFixed(2)}</td>
                            <td className={`px-3 py-1.5 text-right font-bold ${t.netPnlUsd >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                              {t.netPnlUsd >= 0 ? '+' : ''}${t.netPnlUsd.toFixed(2)}
                            </td>
                            <td className={`px-3 py-1.5 text-right ${t.rMultiple >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                              {t.rMultiple >= 0 ? '+' : ''}
                              {t.rMultiple.toFixed(2)}R
                            </td>
                          </tr>
                        ))}
                  </tbody>
                </table>
              </div>
            </>
            );
          })()}
        </div>
      </div>
    </div>
  );
};
