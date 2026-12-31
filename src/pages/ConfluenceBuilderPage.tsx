import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookmarkPlus,
  CheckCircle2,
  GitMerge,
  Layers,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import {
  fetchSmartMoneySnapshot,
  type SmartMoneyAsset,
  type SmartMoneySnapshot,
} from '../lib/smartMoneyEngine';
import {
  fetchBigPlayersReport,
  type BigPlayersReport,
} from '../lib/bigPlayersEngine';
import {
  buildBestOptionsTrades,
  logFuturesPrediction,
  logOptionsPrediction,
  type LiveOptionsTrade,
} from '../lib/optionsPredictions';
import {
  computeConfluenceReport,
  computeCustomStrategyMetrics,
  fetchLiveBuilderChain,
  type BuilderLeg,
  type ConfluenceReport,
  type ConfluenceSignal,
  type LiveBuilderChain,
} from '../lib/confluenceEngine';

export interface ConfluenceBuilderPageProps {
  initialBuilderLegs?: BuilderLeg[] | null;
  initialAsset?: SmartMoneyAsset;
  initialTab?: 'confluence' | 'builder';
  nonce?: number;
}

const fmtUsd = (v: number, sign = false) =>
  `${v < 0 ? '-' : sign && v > 0 ? '+' : ''}$${Math.abs(v).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const fmtCompact = (v: number, sign = false) => {
  const abs = Math.abs(v);
  const p = v < 0 ? '-' : sign && v > 0 ? '+' : '';
  if (abs >= 1e6) return `${p}$${(abs / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${p}$${(abs / 1e3).toFixed(1)}K`;
  return `${p}$${abs.toFixed(0)}`;
};

const SIG_STYLE: Record<ConfluenceSignal, string> = {
  BULLISH: 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300',
  BEARISH: 'border-rose-500/35 bg-rose-500/15 text-rose-300',
  PINNING: 'border-cyan-500/35 bg-cyan-500/15 text-cyan-300',
  VOLATILE: 'border-violet-500/35 bg-violet-500/15 text-violet-300',
  NEUTRAL: 'border-white/15 bg-white/5 text-slate-300',
};

const TEMPLATES = [
  { id: 'iron_condor', label: 'Iron Condor' },
  { id: 'iron_butterfly', label: 'ATM Iron Fly' },
  { id: 'bull_put', label: 'Bull Put Spread' },
  { id: 'bear_call', label: 'Bear Call Spread' },
  { id: 'long_straddle', label: 'Long Straddle' },
  { id: 'long_strangle', label: 'Long Strangle' },
  { id: 'call_fly', label: 'Call Butterfly' },
  { id: 'reverse_ic', label: 'Reverse IC' },
] as const;

export const ConfluenceBuilderPage: React.FC<ConfluenceBuilderPageProps> = ({
  initialBuilderLegs,
  initialAsset = 'BTC',
  initialTab = 'confluence',
  nonce,
}) => {
  const [asset, setAsset] = useState<SmartMoneyAsset>(initialAsset);
  const [tab, setTab] = useState<'confluence' | 'builder'>(initialTab);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [snapshot, setSnapshot] = useState<SmartMoneySnapshot | null>(null);
  const [bigPlayers, setBigPlayers] = useState<BigPlayersReport | null>(null);
  const [optTrades, setOptTrades] = useState<LiveOptionsTrade[]>([]);
  const [builderChain, setBuilderChain] = useState<LiveBuilderChain | null>(null);

  // Builder state
  const [selectedExpiry, setSelectedExpiry] = useState<string>('');
  const [legs, setLegs] = useState<BuilderLeg[]>([]);
  const [feeTier, setFeeTier] = useState<0.0001 | 0.0003>(0.0001);
  const [includeGst, setIncludeGst] = useState(true);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  const flashToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg((cur) => (cur === msg ? null : cur)), 3200);
  };

  // Sync incoming handoff from Smart Money / Big Players
  useEffect(() => {
    if (initialAsset) setAsset(initialAsset);
    if (initialTab) setTab(initialTab);
    if (initialBuilderLegs && initialBuilderLegs.length > 0) {
      setLegs(initialBuilderLegs.map((l, i) => ({ ...l, id: `${l.symbol}-${i}-${Date.now()}` })));
      const expCode = initialBuilderLegs[0].symbol.split('-')[3];
      if (expCode && /^\d{6}$/.test(expCode)) {
        setSelectedExpiry(`20${expCode.slice(4, 6)}-${expCode.slice(2, 4)}-${expCode.slice(0, 2)}`);
      }
      setTab('builder');
      flashToast(`Loaded ${initialBuilderLegs.length} live legs into Delta Strategy Builder`);
    }
  }, [initialBuilderLegs, initialAsset, initialTab, nonce]);

  const loadAll = useCallback(async (target: SmartMoneyAsset) => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setLoading(true);
    setError(null);
    try {
      const [snap, chain] = await Promise.all([
        fetchSmartMoneySnapshot(target, ctrl.signal),
        fetchLiveBuilderChain(target, ctrl.signal),
      ]);
      setSnapshot(snap);
      setBuilderChain(chain);
      if (chain.expiries.length > 0) {
        setSelectedExpiry((prev) => (prev && chain.expiries.includes(prev) ? prev : chain.expiries[0]));
      }
      const [bp, ot] = await Promise.all([
        fetchBigPlayersReport(target, snap, ctrl.signal).catch(() => null),
        buildBestOptionsTrades(snap, 100, ctrl.signal).catch(() => []),
      ]);
      setBigPlayers(bp);
      setOptTrades(ot);
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setError(err instanceof Error ? err.message : 'Failed to load live Delta India data');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll(asset);
    return () => abortRef.current?.abort();
  }, [asset, loadAll]);

  const confluence: ConfluenceReport | null = useMemo(() => {
    if (!snapshot || !bigPlayers) return null;
    return computeConfluenceReport(snapshot, bigPlayers, optTrades);
  }, [snapshot, bigPlayers, optTrades]);

  // Available contracts for selected expiry
  const expiryContracts = useMemo(() => {
    if (!builderChain || !selectedExpiry) return [];
    return (builderChain.byExpiry[selectedExpiry] ?? []).slice().sort((a, b) => a.strike - b.strike || a.type.localeCompare(b.type));
  }, [builderChain, selectedExpiry]);

  const dteDays = useMemo(() => {
    if (!selectedExpiry) return 7;
    const ms = new Date(`${selectedExpiry}T12:00:00Z`).getTime() - Date.now();
    return Math.max(0.25, ms / 86_400_000);
  }, [selectedExpiry]);

  const builderSummary = useMemo(() => {
    if (!builderChain || legs.length === 0) return null;
    return computeCustomStrategyMetrics(
      legs,
      builderChain.spot,
      builderChain.contractValue,
      feeTier,
      includeGst,
      dteDays,
      snapshot?.summary.atmIv ?? 0.45
    );
  }, [builderChain, legs, feeTier, includeGst, dteDays, snapshot]);

  // Helper to pick nearest contract by type & target delta/strike offset
  const pickContract = (type: 'call' | 'put', targetStrike: number): BuilderLeg | null => {
    const pool = expiryContracts.filter((c) => c.type === type);
    if (pool.length === 0) return null;
    return pool.reduce((best, cur) =>
      Math.abs(cur.strike - targetStrike) < Math.abs(best.strike - targetStrike) ? cur : best
    );
  };

  const applyTemplate = (tplId: (typeof TEMPLATES)[number]['id']) => {
    if (!builderChain || expiryContracts.length === 0) return;
    const s = builderChain.spot;
    const mk = (c: BuilderLeg | null, side: 'BUY' | 'SELL', qty = 100): BuilderLeg | null =>
      c ? { ...c, id: `${c.symbol}-${side}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, side, qty } : null;

    let built: Array<BuilderLeg | null> = [];
    if (tplId === 'iron_condor') {
      built = [
        mk(pickContract('put', s * 0.94), 'SELL'),
        mk(pickContract('put', s * 0.90), 'BUY'),
        mk(pickContract('call', s * 1.06), 'SELL'),
        mk(pickContract('call', s * 1.10), 'BUY'),
      ];
    } else if (tplId === 'iron_butterfly') {
      built = [
        mk(pickContract('put', s), 'SELL'),
        mk(pickContract('call', s), 'SELL'),
        mk(pickContract('put', s * 0.95), 'BUY'),
        mk(pickContract('call', s * 1.05), 'BUY'),
      ];
    } else if (tplId === 'bull_put') {
      built = [mk(pickContract('put', s * 0.96), 'SELL'), mk(pickContract('put', s * 0.92), 'BUY')];
    } else if (tplId === 'bear_call') {
      built = [mk(pickContract('call', s * 1.04), 'SELL'), mk(pickContract('call', s * 1.08), 'BUY')];
    } else if (tplId === 'long_straddle') {
      built = [mk(pickContract('call', s), 'BUY'), mk(pickContract('put', s), 'BUY')];
    } else if (tplId === 'long_strangle') {
      built = [mk(pickContract('call', s * 1.04), 'BUY'), mk(pickContract('put', s * 0.96), 'BUY')];
    } else if (tplId === 'call_fly') {
      built = [
        mk(pickContract('call', s * 0.98), 'BUY', 100),
        mk(pickContract('call', s * 1.02), 'SELL', 200),
        mk(pickContract('call', s * 1.06), 'BUY', 100),
      ];
    } else if (tplId === 'reverse_ic') {
      built = [
        mk(pickContract('put', s * 0.96), 'BUY'),
        mk(pickContract('put', s * 0.92), 'SELL'),
        mk(pickContract('call', s * 1.04), 'BUY'),
        mk(pickContract('call', s * 1.08), 'SELL'),
      ];
    }
    const valid = built.filter((x): x is BuilderLeg => x !== null);
    setLegs(valid);
    flashToast(`Loaded ${tplId.replace('_', ' ')} (${valid.length} live legs)`);
  };

  const addLeg = () => {
    if (!builderChain || expiryContracts.length === 0) return;
    const c = pickContract('call', builderChain.spot);
    if (!c) return;
    setLegs((prev) => [
      ...prev,
      { ...c, id: `${c.symbol}-${Date.now()}`, side: 'BUY', qty: 100 },
    ]);
  };

  const updateLeg = (id: string, patch: Partial<BuilderLeg>) => {
    setLegs((prev) =>
      prev.map((l) => {
        if (l.id !== id) return l;
        if (patch.symbol) {
          const found = expiryContracts.find((c) => c.symbol === patch.symbol);
          if (found) return { ...found, id: l.id, side: patch.side ?? l.side, qty: patch.qty ?? l.qty };
        }
        return { ...l, ...patch };
      })
    );
  };

  const logCustomToLedger = () => {
    if (!builderChain || !builderSummary || legs.length === 0) return;
    const isCredit = builderSummary.netCreditUsd >= 0;
    const tpUsd = isCredit
      ? Math.max(1, (builderSummary.maxProfitUsd ?? Math.abs(builderSummary.netCreditUsd)) * 0.55)
      : Math.max(1, Math.abs(builderSummary.netCreditUsd) * 0.6);
    const slUsd = isCredit
      ? -Math.max(1, Math.abs(builderSummary.netCreditUsd) * 1.5)
      : -Math.max(1, Math.abs(builderSummary.netCreditUsd) * 0.5);

    const syntheticTrade: LiveOptionsTrade = {
      id: `custom-${asset}-${Date.now()}`,
      strategyId: 'custom_builder',
      name: `Custom ${legs.length}-Leg ${asset} Strategy`,
      direction: builderSummary.netDelta > 0.01 ? 'BULLISH' : builderSummary.netDelta < -0.01 ? 'BEARISH' : 'NEUTRAL',
      expiry: selectedExpiry || 'custom',
      dte: Number(dteDays.toFixed(1)),
      qtyContracts: legs[0].qty,
      contractValue: builderChain.contractValue,
      legs: legs.map((l) => ({
        side: l.side,
        type: l.type,
        symbol: l.symbol,
        strike: l.strike,
        mark: l.mark,
        bid: l.bid,
        ask: l.ask,
        iv: l.iv,
        delta: l.delta,
        gamma: l.gamma,
        theta: l.theta,
        vega: l.vega,
        qty: l.qty,
      })),
      netCreditUsd: builderSummary.netCreditUsd,
      maxProfitUsd: builderSummary.maxProfitUsd ?? 0,
      maxLossUsd: builderSummary.maxLossUsd ?? 0,
      isDefinedRisk: builderSummary.maxLossUsd !== null,
      tpPriceNote: 'Target profit via builder curve',
      slPriceNote: 'Stop loss via builder risk limit',
      tpUsd,
      slUsd,
      breakevens: builderSummary.breakevens,
      popPct: builderSummary.popPct,
      netDelta: builderSummary.netDelta,
      netThetaPerDay: builderSummary.netThetaPerDay,
      netGamma: builderSummary.netGamma,
      netVega: builderSummary.netVega,
      estimatedFeesUsd: builderSummary.estimatedFeesUsd,
      confidencePct: Math.round(builderSummary.popPct),
      whyRightNow: 'Custom multi-leg strategy built in Delta Strategy Builder.',
      riskNote: builderSummary.maxLossUsd === null ? 'Unlimited risk leg detected.' : 'Defined risk.',
    };
    logOptionsPrediction(syntheticTrade, builderChain.spot, asset);
    flashToast('Custom strategy logged to Live Prediction Ledger!');
  };

  // Interactive SVG Payoff Chart renderer
  const renderPayoffSvg = () => {
    if (!builderSummary || builderSummary.curve.length < 2 || !builderChain) {
      return (
        <div className="flex h-64 items-center justify-center rounded-xl border border-white/10 bg-[#090d14]/70 text-xs text-slate-400">
          Add legs or click a Quick Template above to render live expiry payoff diagram.
        </div>
      );
    }
    const pts = builderSummary.curve;
    const vbW = 860;
    const vbH = 288;
    const padL = 62;
    const padR = 24;
    const padT = 30;
    const padB = 46;
    const plotW = vbW - padL - padR;
    const plotH = vbH - padT - padB;

    const minS = pts[0].spot;
    const maxS = pts[pts.length - 1].spot;
    let minP = Math.min(...pts.map((p) => p.pnlUsd), -10);
    let maxP = Math.max(...pts.map((p) => p.pnlUsd), 10);
    const pad = Math.max(5, (maxP - minP) * 0.14);
    minP -= pad;
    maxP += pad;

    const sx = (s: number) => padL + ((s - minS) / Math.max(1e-6, maxS - minS)) * plotW;
    const sy = (p: number) => padT + ((maxP - p) / Math.max(1e-6, maxP - minP)) * plotH;

    const zeroY = sy(0);
    const spotX = sx(builderChain.spot);
    const linePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${sx(p.spot).toFixed(1)},${sy(p.pnlUsd).toFixed(1)}`).join(' ');
    const upPts = pts.map((p) => `${sx(p.spot).toFixed(1)},${sy(Math.max(0, p.pnlUsd)).toFixed(1)}`);
    const dnPts = pts.map((p) => `${sx(p.spot).toFixed(1)},${sy(Math.min(0, p.pnlUsd)).toFixed(1)}`);
    const upPath = `M${sx(minS).toFixed(1)},${zeroY.toFixed(1)} L${upPts.join(' L')} L${sx(maxS).toFixed(1)},${zeroY.toFixed(1)} Z`;
    const dnPath = `M${sx(minS).toFixed(1)},${zeroY.toFixed(1)} L${dnPts.join(' L')} L${sx(maxS).toFixed(1)},${zeroY.toFixed(1)} Z`;

    const activePt = hoverIdx !== null && pts[hoverIdx] ? pts[hoverIdx] : null;

    return (
      <div className="rounded-xl border border-white/10 bg-[#090d14]/85 p-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 font-mono-num text-[11px]">
          <span className="font-sans text-xs font-semibold text-slate-200">
            Expiry Payoff Curve ({selectedExpiry})
          </span>
          {activePt ? (
            <span className="flex items-center gap-3">
              <span className="text-slate-400">
                Spot <span className="text-white">${activePt.spot.toLocaleString('en-US', { maximumFractionDigits: 0 })}</span>
              </span>
              <span className={activePt.pnlUsd >= 0 ? 'text-emerald-300 font-bold' : 'text-rose-300 font-bold'}>
                PnL {fmtUsd(activePt.pnlUsd, true)}
              </span>
            </span>
          ) : (
            <span className="text-slate-500">Hover chart for exact expiry PnL</span>
          )}
        </div>
        <svg
          viewBox={`0 0 ${vbW} ${vbH}`}
          className="h-auto w-full select-none"
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const relX = ((e.clientX - rect.left) / rect.width) * vbW;
            const ratio = Math.max(0, Math.min(1, (relX - padL) / plotW));
            setHoverIdx(Math.round(ratio * (pts.length - 1)));
          }}
          onMouseLeave={() => setHoverIdx(null)}
        >
          <defs>
            <linearGradient id="cb-up" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#34d399" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#34d399" stopOpacity="0.03" />
            </linearGradient>
            <linearGradient id="cb-dn" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fb7185" stopOpacity="0.03" />
              <stop offset="100%" stopColor="#fb7185" stopOpacity="0.32" />
            </linearGradient>
          </defs>

          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const v = minP + (maxP - minP) * t;
            const y = sy(v);
            return (
              <g key={t}>
                <line x1={padL} y1={y} x2={vbW - padR} y2={y} stroke="rgba(148,163,184,0.08)" />
                <text x={padL - 8} y={y + 3} textAnchor="end" fill="#64748b" fontSize="9.5" fontFamily="monospace">
                  {fmtCompact(v)}
                </text>
              </g>
            );
          })}

          <line x1={padL} y1={zeroY} x2={vbW - padR} y2={zeroY} stroke="rgba(148,163,184,0.4)" strokeDasharray="4 3" />
          <line x1={spotX} y1={padT} x2={spotX} y2={vbH - padB} stroke="rgba(245,158,11,0.55)" strokeDasharray="3 3" />
          <text
            x={Math.max(padL + 46, Math.min(vbW - padR - 46, spotX))}
            y={18}
            textAnchor="middle"
            fill="#fbbf24"
            fontSize="10"
            fontWeight="600"
            fontFamily="monospace"
          >
            SPOT ${builderChain.spot.toLocaleString('en-US', { maximumFractionDigits: 0 })}
          </text>

          <path d={upPath} fill="url(#cb-up)" />
          <path d={dnPath} fill="url(#cb-dn)" />
          <path d={linePath} fill="none" stroke="#e2e8f0" strokeWidth="2.1" />

          {(() => {
            const visibleBes = builderSummary.breakevens
              .filter((be) => be >= minS && be <= maxS)
              .sort((a, b) => a - b)
              .map((be) => ({ be, x: sx(be) }));

            const placed = visibleBes.map((item, idx) => {
              const prev = idx > 0 ? visibleBes[idx - 1] : null;
              const next = idx < visibleBes.length - 1 ? visibleBes[idx + 1] : null;
              const closeLeft = prev !== null && item.x - prev.x < 96;
              const closeRight = next !== null && next.x - item.x < 96;
              let anchor: 'start' | 'middle' | 'end' = 'middle';
              let labelX = item.x;
              let labelY = vbH - 12;

              if (closeRight && !closeLeft) {
                anchor = 'end';
                labelX = Math.max(padL + 82, item.x - 4);
              } else if (closeLeft && !closeRight) {
                anchor = 'start';
                labelX = Math.min(vbW - padR - 82, item.x + 4);
              } else if (closeLeft && closeRight) {
                labelY = idx % 2 === 0 ? vbH - 25 : vbH - 10;
              }
              return { ...item, anchor, labelX, labelY };
            });

            return placed.map(({ be, x, anchor, labelX, labelY }) => (
              <g key={be}>
                <line
                  x1={x}
                  y1={zeroY + 4}
                  x2={x}
                  y2={vbH - padB + 4}
                  stroke="rgba(56,189,248,0.22)"
                  strokeDasharray="2 2"
                />
                <circle cx={x} cy={zeroY} r="4" fill="#38bdf8" stroke="#070A0F" strokeWidth="1.5" />
                <text
                  x={labelX}
                  y={labelY}
                  textAnchor={anchor}
                  fill="#38bdf8"
                  fontSize="9.5"
                  fontWeight="500"
                  fontFamily="monospace"
                >
                  BE ${be.toLocaleString('en-US', { maximumFractionDigits: 0 })}
                </text>
              </g>
            ));
          })()}

          {activePt && (
            <g>
              <line x1={sx(activePt.spot)} y1={padT} x2={sx(activePt.spot)} y2={vbH - padB} stroke="rgba(226,232,240,0.3)" strokeDasharray="2 2" />
              <circle
                cx={sx(activePt.spot)}
                cy={sy(activePt.pnlUsd)}
                r="4.5"
                fill={activePt.pnlUsd >= 0 ? '#34d399' : '#fb7185'}
                stroke="#070A0F"
                strokeWidth="1.5"
              />
            </g>
          )}
        </svg>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Top Bar */}
      <div className="desk-card rounded-2xl p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <GitMerge className="h-5 w-5 text-sky-400" />
              <h1 className="font-display text-xl font-semibold tracking-tight text-white">
                GEX + Big Players &amp; Strategy Builder
              </h1>
            </div>

            <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-[#090d14] p-1">
              {(['BTC', 'XAUT', 'ETH'] as SmartMoneyAsset[]).map((a) => (
                <button
                  key={a}
                  onClick={() => setAsset(a)}
                  className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                    asset === a
                      ? a === 'BTC'
                        ? 'bg-amber-500/20 text-amber-300'
                        : a === 'ETH'
                        ? 'bg-indigo-500/20 text-indigo-300'
                        : 'bg-[#e5b84b]/20 text-[#e5b84b]'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {a}
                </button>
              ))}
            </div>

            <button
              onClick={() => void loadAll(asset)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/40 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-200 transition hover:bg-sky-500/25 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              {loading ? 'Scanning...' : 'Scan Live Now'}
            </button>
          </div>

          {snapshot && (
            <div className="flex flex-wrap items-center gap-2 font-mono-num text-[11px]">
              <span className="rounded-lg border border-white/10 bg-[#090d14] px-2.5 py-1 text-white">
                Spot ${snapshot.summary.spot.toLocaleString('en-US', { maximumFractionDigits: 2 })}
              </span>
              <span className="rounded-lg border border-cyan-500/25 bg-cyan-500/10 px-2 py-1 text-cyan-300">
                Net GEX {fmtCompact(snapshot.summary.netGexUsd)}
              </span>
              <span className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-2 py-1 text-emerald-300">
                {snapshot.dataSource.toUpperCase()} live
              </span>
            </div>
          )}
        </div>

        {toastMsg && (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            {toastMsg}
          </div>
        )}
        {error && (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            <AlertTriangle className="h-4 w-4 text-rose-400" />
            {error}
          </div>
        )}
      </div>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-white/10 pb-2">
        <button
          onClick={() => setTab('confluence')}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-semibold transition ${
            tab === 'confluence'
              ? 'border-sky-400/45 bg-sky-500/15 text-sky-200'
              : 'border-transparent bg-white/5 text-slate-400 hover:text-slate-200'
          }`}
        >
          <GitMerge className="h-3.5 w-3.5" />
          GEX + Big Players Confluence
        </button>
        <button
          onClick={() => setTab('builder')}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-semibold transition ${
            tab === 'builder'
              ? 'border-sky-400/45 bg-sky-500/15 text-sky-200'
              : 'border-transparent bg-white/5 text-slate-400 hover:text-slate-200'
          }`}
        >
          <Layers className="h-3.5 w-3.5" />
          Delta Strategy Builder ({legs.length} legs)
        </button>
      </div>

      {/* TAB 1: CONFLUENCE */}
      {tab === 'confluence' && confluence && (
        <div className="space-y-4">
          {/* Score Hero + Agreement Matrix */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Gauge Card */}
            <div className="desk-card flex flex-col items-center justify-center rounded-2xl p-5 text-center lg:col-span-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Confluence Score
              </div>
              <div className="relative mt-2 flex h-32 w-32 items-center justify-center">
                <svg viewBox="0 0 120 120" className="h-32 w-32 -rotate-90">
                  <circle cx="60" cy="60" r="50" fill="none" stroke="rgba(148,163,184,0.12)" strokeWidth="10" />
                  <circle
                    cx="60"
                    cy="60"
                    r="50"
                    fill="none"
                    stroke={
                      confluence.stance === 'BULLISH'
                        ? '#34d399'
                        : confluence.stance === 'BEARISH'
                        ? '#fb7185'
                        : confluence.stance === 'PINNING'
                        ? '#22d3ee'
                        : '#fbbf24'
                    }
                    strokeWidth="10"
                    strokeLinecap="round"
                    strokeDasharray={`${(confluence.score / 100) * 314.16} 314.16`}
                  />
                </svg>
                <div className="absolute flex flex-col items-center">
                  <span className="font-mono-num text-3xl font-bold text-white">
                    {confluence.score}
                  </span>
                  <span className="text-[10px] text-slate-400">/ 100</span>
                </div>
              </div>
              <div className="mt-2 rounded-lg border border-white/15 bg-white/5 px-3 py-1 text-xs font-bold text-white">
                {confluence.stance.replace('_', ' ')}
              </div>
              <div className="mt-1 text-xs text-sky-300">{confluence.agreementLabel}</div>
            </div>

            {/* 4-Factor Matrix */}
            <div className="desk-card rounded-2xl p-4 lg:col-span-8">
              <h2 className="font-display text-base font-semibold text-white">
                {confluence.headline}
              </h2>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {confluence.dimensions.map((d) => (
                  <div
                    key={d.key}
                    className="rounded-xl border border-white/10 bg-[#090d14]/80 p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-white">{d.label}</span>
                      <span className={`rounded border px-2 py-0.5 text-[10px] font-bold ${SIG_STYLE[d.signal]}`}>
                        {d.signal} · {d.score}
                      </span>
                    </div>
                    <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
                      {d.evidence}
                    </p>
                  </div>
                ))}
              </div>
              <ul className="mt-3 space-y-1.5 border-t border-white/10 pt-3">
                {confluence.whyNowBullets.map((b, i) => (
                  <li key={i} className="flex items-start gap-2 text-xs text-slate-300">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-sky-400" />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Combined Recommended Trades */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {confluence.topTrades.map((tr) => (
              <div key={tr.id} className="desk-card flex flex-col rounded-2xl p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded bg-white/10 px-2 py-0.5 text-[10px] font-bold text-slate-200">
                    {tr.kind} · {tr.direction}
                  </span>
                  <span className="font-mono-num text-[11px] font-semibold text-cyan-300">
                    {tr.probabilityPct}% prob
                  </span>
                </div>
                <h3 className="mt-2 font-display text-sm font-semibold text-white">{tr.title}</h3>
                <p className="mt-1 text-xs text-slate-300">{tr.whyNow}</p>
                <div className="mt-3 space-y-1 rounded-xl border border-white/10 bg-[#090d14]/80 p-2.5 font-mono-num text-[11px]">
                  <div className="text-slate-300">
                    <span className="text-slate-500">Entry:</span> {tr.entrySummary}
                  </div>
                  <div className="text-emerald-300">
                    <span className="text-slate-500">TP:</span> {tr.tpSummary}
                  </div>
                  <div className="text-rose-300">
                    <span className="text-slate-500">SL:</span> {tr.slSummary}
                  </div>
                  <div className="text-amber-300">
                    <span className="text-slate-500">R:R:</span> {tr.rrNote}
                  </div>
                </div>
                <div className="mt-auto flex flex-wrap justify-end gap-2 pt-3">
                  {tr.linkedOptionsTrade && (
                    <button
                      onClick={() => {
                        const ot = tr.linkedOptionsTrade!;
                        setLegs(
                          ot.legs.map((l, idx) => ({
                            ...l,
                            id: `${l.symbol}-${idx}-${Date.now()}`,
                          }))
                        );
                        setSelectedExpiry(ot.expiry);
                        setTab('builder');
                        flashToast(`Loaded ${ot.name} into Strategy Builder`);
                      }}
                      className="inline-flex items-center gap-1 rounded-xl border border-sky-400/40 bg-sky-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/25"
                    >
                      Open in Builder
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  )}
                  <button
                    onClick={() => {
                      if (!snapshot) return;
                      if (tr.linkedOptionsTrade) {
                        logOptionsPrediction(tr.linkedOptionsTrade, snapshot.summary.spot, asset);
                        flashToast(`Logged ${tr.title} to Prediction Ledger`);
                      } else if (tr.linkedFuturesIdea) {
                        logFuturesPrediction(tr.linkedFuturesIdea, snapshot.summary.spot, asset);
                        flashToast(`Logged ${tr.title} to Prediction Ledger`);
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-amber-400/40 bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/25"
                  >
                    <BookmarkPlus className="h-3 w-3" />
                    Log
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: DELTA STRATEGY BUILDER */}
      {tab === 'builder' && (
        <div className="space-y-4">
          {/* Expiry & Quick Templates */}
          <div className="desk-card rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-slate-400">Expiry:</span>
                <select
                  value={selectedExpiry}
                  onChange={(e) => setSelectedExpiry(e.target.value)}
                  className="rounded-lg border border-white/10 bg-[#090d14] px-2.5 py-1.5 font-mono-num text-xs text-white focus:border-sky-500/50 focus:outline-none"
                >
                  {(builderChain?.expiries ?? []).map((exp) => (
                    <option key={exp} value={exp}>
                      {exp}
                    </option>
                  ))}
                </select>

                <button
                  onClick={addLeg}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Leg
                </button>

                <button
                  onClick={() => setLegs([])}
                  disabled={legs.length === 0}
                  className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-slate-400 hover:text-slate-200 disabled:opacity-40"
                >
                  Clear Legs
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  onClick={() => setFeeTier((t) => (t === 0.0001 ? 0.0003 : 0.0001))}
                  className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-[11px] font-medium text-amber-300"
                >
                  Fee {(feeTier * 100).toFixed(2)}%
                </button>
                <button
                  onClick={() => setIncludeGst((v) => !v)}
                  className={`rounded-lg border px-2 py-1 text-[11px] font-medium ${
                    includeGst
                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                      : 'border-white/10 text-slate-500'
                  }`}
                >
                  GST {includeGst ? '18%' : 'OFF'}
                </button>
                <button
                  onClick={logCustomToLedger}
                  disabled={legs.length === 0}
                  className="inline-flex items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 disabled:opacity-40"
                >
                  <BookmarkPlus className="h-3.5 w-3.5" />
                  Log Custom Prediction
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[11px] text-slate-500">Quick Templates:</span>
              {TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  onClick={() => applyTemplate(tpl.id)}
                  className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-medium text-slate-300 transition hover:border-sky-400/40 hover:bg-sky-500/15 hover:text-sky-200"
                >
                  {tpl.label}
                </button>
              ))}
            </div>
          </div>

          {/* Interactive Payoff Diagram */}
          {renderPayoffSvg()}

          {/* Summary Strip */}
          {builderSummary && (
            <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4 xl:grid-cols-8">
              <div className="desk-card rounded-xl p-2.5">
                <div className="text-[10px] text-slate-500">
                  {builderSummary.netCreditUsd >= 0 ? 'Net Credit' : 'Net Debit'}
                </div>
                <div className={`font-mono-num text-sm font-bold ${builderSummary.netCreditUsd >= 0 ? 'text-emerald-300' : 'text-amber-300'}`}>
                  {fmtUsd(builderSummary.netCreditUsd, true)}
                </div>
              </div>
              <div className="desk-card rounded-xl p-2.5">
                <div className="text-[10px] text-slate-500">Max Profit</div>
                <div className="font-mono-num text-sm font-bold text-emerald-300">
                  {builderSummary.maxProfitUsd === null ? 'Unlimited' : fmtUsd(builderSummary.maxProfitUsd)}
                </div>
              </div>
              <div className="desk-card rounded-xl p-2.5">
                <div className="text-[10px] text-slate-500">Max Loss</div>
                <div className="font-mono-num text-sm font-bold text-rose-300">
                  {builderSummary.maxLossUsd === null ? 'Unlimited' : fmtUsd(builderSummary.maxLossUsd)}
                </div>
              </div>
              <div className="desk-card rounded-xl p-2.5">
                <div className="text-[10px] text-slate-500">POP (BS)</div>
                <div className="font-mono-num text-sm font-bold text-cyan-300">
                  {builderSummary.popPct.toFixed(1)}%
                </div>
              </div>
              <div className="desk-card rounded-xl p-2.5">
                <div className="text-[10px] text-slate-500">Est. Fees (GST)</div>
                <div className="font-mono-num text-sm font-bold text-amber-300">
                  {fmtUsd(builderSummary.estimatedFeesUsd)}
                </div>
              </div>
              <div className="desk-card rounded-xl p-2.5">
                <div className="text-[10px] text-slate-500">3.5% Cap Saved</div>
                <div className="font-mono-num text-sm font-bold text-emerald-400">
                  {fmtUsd(builderSummary.feeCapSavingsUsd)}
                </div>
              </div>
              <div className="desk-card rounded-xl p-2.5">
                <div className="text-[10px] text-slate-500">Est. Margin</div>
                <div className="font-mono-num text-sm font-bold text-slate-200">
                  {fmtCompact(builderSummary.estimatedMarginUsd)}
                </div>
              </div>
              <div className="desk-card rounded-xl p-2.5">
                <div className="text-[10px] text-slate-500">Net Δ / Θ / ν</div>
                <div className="font-mono-num text-[11px] font-semibold text-slate-200">
                  {builderSummary.netDelta.toFixed(3)} / {fmtUsd(builderSummary.netThetaPerDay, true)} / {fmtUsd(builderSummary.netVega, true)}
                </div>
              </div>
            </div>
          )}

          {/* Legs Editor Table */}
          <div className="desk-card overflow-hidden rounded-2xl">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] border-collapse text-left font-mono-num text-xs">
                <thead className="bg-[#090d14]/90 text-[10px] uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="px-3 py-2">Side</th>
                    <th className="px-3 py-2">Contract (Live Strike)</th>
                    <th className="px-3 py-2 text-right">Qty (lots)</th>
                    <th className="px-3 py-2 text-right">Mark</th>
                    <th className="px-3 py-2 text-right">Bid / Ask</th>
                    <th className="px-3 py-2 text-right">IV</th>
                    <th className="px-3 py-2 text-right">Δ</th>
                    <th className="px-3 py-2 text-right">Del</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {legs.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-8 text-center font-sans text-xs text-slate-500">
                        No legs yet. Pick a Quick Template above or click <strong>+ Add Leg</strong>.
                      </td>
                    </tr>
                  ) : (
                    legs.map((l) => (
                      <tr key={l.id} className="hover:bg-white/[0.02]">
                        <td className="px-3 py-2">
                          <button
                            onClick={() => updateLeg(l.id, { side: l.side === 'BUY' ? 'SELL' : 'BUY' })}
                            className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${
                              l.side === 'BUY'
                                ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
                                : 'border-rose-500/35 bg-rose-500/15 text-rose-300'
                            }`}
                          >
                            {l.side}
                          </button>
                        </td>
                        <td className="px-3 py-2">
                          <select
                            value={l.symbol}
                            onChange={(e) => updateLeg(l.id, { symbol: e.target.value })}
                            className="rounded border border-white/10 bg-[#090d14] px-2 py-1 text-xs text-slate-100 focus:border-sky-500/50 focus:outline-none"
                          >
                            {expiryContracts.length === 0 && <option value={l.symbol}>{l.symbol}</option>}
                            {expiryContracts.map((c) => (
                              <option key={c.symbol} value={c.symbol}>
                                {c.symbol} ({c.type.toUpperCase()} ${c.strike})
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-2 text-right">
                          <input
                            type="number"
                            min={1}
                            step={10}
                            value={l.qty}
                            onChange={(e) => updateLeg(l.id, { qty: Math.max(1, parseInt(e.target.value || '1', 10)) })}
                            className="w-20 rounded border border-white/10 bg-[#090d14] px-2 py-1 text-right text-xs text-white focus:border-sky-500/50 focus:outline-none"
                          />
                        </td>
                        <td className="px-3 py-2 text-right text-slate-100">${l.mark.toFixed(2)}</td>
                        <td className="px-3 py-2 text-right text-[11px] text-slate-400">
                          {l.bid.toFixed(2)} / {l.ask.toFixed(2)}
                        </td>
                        <td className="px-3 py-2 text-right text-cyan-300">{(l.iv * 100).toFixed(1)}%</td>
                        <td className="px-3 py-2 text-right text-slate-300">{l.delta.toFixed(2)}</td>
                        <td className="px-3 py-2 text-right">
                          <button
                            onClick={() => setLegs((prev) => prev.filter((x) => x.id !== l.id))}
                            className="rounded p-1 text-slate-500 hover:bg-rose-500/15 hover:text-rose-300"
                            title="Remove leg"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
