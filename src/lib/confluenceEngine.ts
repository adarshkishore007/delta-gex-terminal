/**
 * GEX + Big Players Confluence Engine, 0DTE/1DTE Fast Trades (w/ Big-Player
 * Probability Adjustments), and Delta-Style Custom Strategy Builder Math.
 *
 * Hosting-aware: uses `https://api.india.delta.exchange/v2` directly on
 * `*.github.io` / non-localhost HTTPS hosts; `/api/delta/v2` first on localhost.
 * Zero NaN/Infinity guards throughout.
 */

import type { RawOptionTicker } from '../types';
import type { BigPlayersReport } from './bigPlayersEngine';
import type { LiveOptionLeg, LiveOptionsTrade } from './optionsPredictions';
import type { FuturesTradeIdea, SmartMoneyAsset, SmartMoneySnapshot } from './smartMoneyEngine';

// ---------- Shared Config & Helpers ----------

const CONTRACT_VALUES: Record<SmartMoneyAsset, number> = {
  BTC: 0.001,
  XAUT: 0.001,
  ETH: 0.01,
};

const SETTLEMENT_HOUR: Record<SmartMoneyAsset, number> = {
  BTC: 12,
  XAUT: 16,
  ETH: 12,
};

const PROXY_BASE = '/api/delta/v2';
const DIRECT_BASE = 'https://api.india.delta.exchange/v2';

function safeNum(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function safeDiv(num: number, den: number, fallback = 0): number {
  if (!Number.isFinite(num) || !Number.isFinite(den) || Math.abs(den) < 1e-12) return fallback;
  const r = num / den;
  return Number.isFinite(r) ? r : fallback;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function erf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const y =
    1 -
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t +
      0.254829592) *
      t) *
      Math.exp(-ax * ax);
  return sign * y;
}

function ncdf(x: number): number {
  return 0.5 * (1 + erf(x / Math.SQRT2));
}

function fmtUsd(usd: number): string {
  const a = Math.abs(usd);
  const s = usd < 0 ? '-' : '';
  if (a >= 1e9) return `${s}$${(a / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `${s}$${(a / 1e6).toFixed(2)}M`;
  if (a >= 1e3) return `${s}$${(a / 1e3).toFixed(1)}K`;
  return `${s}$${a.toFixed(0)}`;
}

function shouldPreferDirectApi(): boolean {
  if (typeof window === 'undefined') return true;
  const host = window.location.hostname || '';
  if (host.endsWith('github.io')) return true;
  if (window.location.protocol === 'https:' && host !== 'localhost' && host !== '127.0.0.1') {
    return true;
  }
  return false;
}

async function fetchLiveChain(
  asset: SmartMoneyAsset,
  signal?: AbortSignal
): Promise<RawOptionTicker[]> {
  const path = `/tickers?contract_types=call_options,put_options&underlying_asset_symbols=${asset}&_t=${Date.now()}`;
  const tryUrl = async (base: string) => {
    const res = await fetch(`${base}${path}`, {
      signal,
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new Error(`Delta API ${res.status}`);
    const json = await res.json();
    return Array.isArray(json?.result) ? (json.result as RawOptionTicker[]) : [];
  };
  if (shouldPreferDirectApi()) return tryUrl(DIRECT_BASE);
  try {
    return await tryUrl(PROXY_BASE);
  } catch (err) {
    if (signal?.aborted) throw err;
    return await tryUrl(DIRECT_BASE);
  }
}

function parseExpiryIso(symbol: string): string {
  const code = symbol.split('-')[3] || '';
  if (!/^\d{6}$/.test(code)) return '';
  return `20${code.slice(4, 6)}-${code.slice(2, 4)}-${code.slice(0, 2)}`;
}

function calcOptionFeeUsd(
  spot: number,
  mark: number,
  qtyCoins: number,
  feeTier = 0.0001,
  includeGst = true
): { fee: number; capSavings: number } {
  if (qtyCoins <= 0 || spot <= 0 || mark <= 0) return { fee: 0, capSavings: 0 };
  const rawNotional = feeTier * spot * qtyCoins;
  const premCap = 0.035 * mark * qtyCoins;
  const capped = Math.min(rawNotional, premCap);
  const gst = includeGst ? 1.18 : 1.0;
  return {
    fee: capped * gst,
    capSavings: Math.max(0, rawNotional - capped) * gst,
  };
}

// ---------- 1. GEX + Big Players Confluence Report ----------

export type ConfluenceSignal = 'BULLISH' | 'BEARISH' | 'PINNING' | 'VOLATILE' | 'NEUTRAL';

export interface ConfluenceDimension {
  key: 'gex' | 'options_whales' | 'futures_whales' | 'funding';
  label: string;
  signal: ConfluenceSignal;
  score: number; // 0..100 strength/conviction
  evidence: string;
}

export interface ConfluenceTradeRec {
  id: string;
  kind: 'OPTIONS' | 'FUTURES';
  title: string;
  direction: 'LONG' | 'SHORT' | 'NEUTRAL' | 'VOLATILITY';
  probabilityPct: number;
  entrySummary: string;
  slSummary: string;
  tpSummary: string;
  rrNote: string;
  whyNow: string;
  linkedOptionsTrade: LiveOptionsTrade | null;
  linkedFuturesIdea: FuturesTradeIdea | null;
}

export interface ConfluenceReport {
  asset: SmartMoneyAsset;
  score: number; // 0..100 overall confluence strength
  stance: 'BULLISH' | 'BEARISH' | 'PINNING' | 'VOLATILE_BREAKOUT' | 'DIVERGENT';
  agreementLabel: string; // e.g. "3/4 Aligned Bullish"
  headline: string;
  dimensions: ConfluenceDimension[];
  whyNowBullets: string[];
  topTrades: ConfluenceTradeRec[];
}

export function computeConfluenceReport(
  snapshot: SmartMoneySnapshot,
  bigPlayers: BigPlayersReport,
  optionsTrades: LiveOptionsTrade[]
): ConfluenceReport {
  const s = snapshot.summary;
  const os = bigPlayers.optionsSummary;
  const f = bigPlayers.futures;

  // Dimension 1: GEX Regime
  const gexSig: ConfluenceSignal =
    s.gammaRegime === 'pinning'
      ? 'PINNING'
      : s.gammaRegime === 'volatile_breakout'
      ? 'VOLATILE'
      : 'NEUTRAL';
  const gexScore = s.gammaRegime === 'pinning' ? 78 : s.gammaRegime === 'volatile_breakout' ? 74 : 52;
  const gexEvidence = `Net GEX ${fmtUsd(s.netGexUsd)} | Flip $${s.gammaFlip.toLocaleString()} | Put/Call Walls $${s.putWall.toLocaleString()} / $${s.callWall.toLocaleString()}.`;

  // Dimension 2: Options Whales (inferred 4-bucket net direction)
  const optNet = os.callBuyUsd + os.putSellUsd - (os.putBuyUsd + os.callSellUsd);
  const optNetFrac = safeDiv(optNet, Math.max(1, os.totalOiUsd), 0);
  const optSig: ConfluenceSignal =
    optNetFrac > 0.06 ? 'BULLISH' : optNetFrac < -0.06 ? 'BEARISH' : 'PINNING';
  const optScore = Math.round(clamp(50 + Math.abs(optNetFrac) * 180, 45, 92));
  const optEvidence = `Dominant: ${os.dominantBias.replace('_', ' ')} (${os.dominantPct}% of ${fmtUsd(os.totalOiUsd)} OI) | PCR OI ${s.pcrOi.toFixed(2)}.`;

  // Dimension 3: Futures Whales (real taker aggressor buyer_role)
  const futSig: ConfluenceSignal =
    f.whaleBuyPct >= 57 ? 'BULLISH' : f.whaleBuyPct <= 43 ? 'BEARISH' : 'NEUTRAL';
  const futScore = Math.round(clamp(50 + Math.abs(f.whaleBuyPct - 50) * 1.4, 42, 92));
  const futEvidence = `${f.whaleBuyPct}% whale BUY (${fmtUsd(f.whaleBuyUsd)} vs ${fmtUsd(f.whaleSellUsd)} SELL) | Basis ${f.basisPct >= 0 ? '+' : ''}${f.basisPct.toFixed(3)}%.`;

  // Dimension 4: Funding Crowding (contrarian nuance!)
  const fundSig: ConfluenceSignal =
    f.fundingCrowding === 'shorts_crowded'
      ? 'BULLISH'
      : f.fundingCrowding === 'longs_crowded'
      ? 'BEARISH'
      : 'NEUTRAL';
  const fundScore = f.fundingCrowding === 'balanced' ? 58 : 76;
  const fundEvidence = `${f.fundingRatePct >= 0 ? '+' : ''}${f.fundingRatePct.toFixed(4)}%/${f.fundingPeriodHrs}h (${f.fundingCrowding.replace('_', ' ')}).`;

  const dimensions: ConfluenceDimension[] = [
    { key: 'gex', label: 'GEX Regime', signal: gexSig, score: gexScore, evidence: gexEvidence },
    { key: 'options_whales', label: 'Options Whales', signal: optSig, score: optScore, evidence: optEvidence },
    { key: 'futures_whales', label: 'Futures Whales', signal: futSig, score: futScore, evidence: futEvidence },
    { key: 'funding', label: 'Funding Crowding', signal: fundSig, score: fundScore, evidence: fundEvidence },
  ];

  // Count alignment across directional / regime factors
  const bullCount = dimensions.filter((d) => d.signal === 'BULLISH').length;
  const bearCount = dimensions.filter((d) => d.signal === 'BEARISH').length;
  const pinCount = dimensions.filter((d) => d.signal === 'PINNING').length;
  const volCount = dimensions.filter((d) => d.signal === 'VOLATILE').length;

  let stance: ConfluenceReport['stance'] = 'DIVERGENT';
  let agreementLabel = 'Mixed / Divergent';
  let score = 52;

  if (bullCount >= 2 && bearCount === 0) {
    stance = 'BULLISH';
    agreementLabel = `${bullCount}/4 Aligned Bullish`;
    score = Math.round(clamp(56 + bullCount * 11 + (pinCount > 0 ? 5 : 0), 55, 94));
  } else if (bearCount >= 2 && bullCount === 0) {
    stance = 'BEARISH';
    agreementLabel = `${bearCount}/4 Aligned Bearish`;
    score = Math.round(clamp(56 + bearCount * 11 + (volCount > 0 ? 5 : 0), 55, 94));
  } else if (pinCount >= 2 && bullCount === 0 && bearCount === 0) {
    stance = 'PINNING';
    agreementLabel = `${pinCount}/4 Pinning Consensus`;
    score = Math.round(clamp(62 + pinCount * 9, 60, 88));
  } else if (volCount >= 1 && (bullCount >= 1 && bearCount >= 1)) {
    stance = 'VOLATILE_BREAKOUT';
    agreementLabel = 'Breakout Tension (Neg GEX)';
    score = 68;
  } else if (bullCount >= 1 && bearCount >= 1) {
    stance = 'DIVERGENT';
    agreementLabel = `Divergent (${bullCount}B / ${bearCount}S)`;
    score = 48;
  } else if (bullCount === 1 && bearCount === 0) {
    stance = 'BULLISH';
    agreementLabel = 'Mild Bullish Lean';
    score = 61;
  } else if (bearCount === 1 && bullCount === 0) {
    stance = 'BEARISH';
    agreementLabel = 'Mild Bearish Lean';
    score = 61;
  } else if (pinCount >= 1) {
    stance = 'PINNING';
    agreementLabel = 'Pinning Bias';
    score = 64;
  }

  const headline =
    stance === 'BULLISH'
      ? `${snapshot.asset}: Bullish confluence (${score}/100) — favor put-selling & dip longs.`
      : stance === 'BEARISH'
      ? `${snapshot.asset}: Bearish confluence (${score}/100) — favor call-selling & rally fades.`
      : stance === 'PINNING'
      ? `${snapshot.asset}: Pinning confluence (${score}/100) — range-bound theta edge.`
      : stance === 'VOLATILE_BREAKOUT'
      ? `${snapshot.asset}: Negative-GEX breakout tension (${score}/100) — keep risk convex.`
      : `${snapshot.asset}: Mixed/divergent signals (${score}/100) — stay selective & defined-risk.`;

  const whyNowBullets = [
    `GEX & Dealer Hedging: ${gexEvidence}`,
    `Options Big Players (inferred): ${optEvidence}`,
    `Futures Whale Tape (real taker): ${futEvidence}`,
    `Leverage Crowding: ${fundEvidence}`,
  ];

  // Combine 2–3 concrete trade recommendations
  const topTrades: ConfluenceTradeRec[] = [];
  const optMatch =
    stance === 'BULLISH'
      ? optionsTrades.find((t) => t.strategyId === 'bull_put_spread') ?? optionsTrades[0]
      : stance === 'BEARISH'
      ? optionsTrades.find((t) => t.strategyId === 'bear_call_spread') ?? optionsTrades[1] ?? optionsTrades[0]
      : stance === 'VOLATILE_BREAKOUT' || stance === 'DIVERGENT'
      ? optionsTrades.find((t) => t.strategyId === 'reverse_iron_condor') ?? optionsTrades[0]
      : optionsTrades.find((t) => t.strategyId === 'iron_condor') ?? optionsTrades[0];

  if (optMatch) {
    topTrades.push({
      id: `conf-opt-${optMatch.id}`,
      kind: 'OPTIONS',
      title: optMatch.name,
      direction: optMatch.direction === 'VOLATILITY' ? 'VOLATILITY' : optMatch.direction === 'BULLISH' ? 'LONG' : optMatch.direction === 'BEARISH' ? 'SHORT' : 'NEUTRAL',
      probabilityPct: clamp(Math.round(optMatch.popPct + (score >= 70 ? 4 : -2)), 25, 88),
      entrySummary: `${optMatch.netCreditUsd >= 0 ? 'Credit' : 'Debit'} $${Math.abs(optMatch.netCreditUsd).toFixed(2)} (${optMatch.expiry})`,
      slSummary: `$${optMatch.slUsd.toFixed(2)}`,
      tpSummary: `+$${optMatch.tpUsd.toFixed(2)}`,
      rrNote: `Fees ~$${optMatch.estimatedFeesUsd.toFixed(2)}`,
      whyNow: optMatch.whyRightNow,
      linkedOptionsTrade: optMatch,
      linkedFuturesIdea: null,
    });
  }

  const futMatch =
    stance === 'BULLISH'
      ? snapshot.tradeIdeas.find((i) => i.direction === 'LONG') ?? snapshot.tradeIdeas[0]
      : stance === 'BEARISH'
      ? snapshot.tradeIdeas.find((i) => i.direction === 'SHORT') ?? snapshot.tradeIdeas[1] ?? snapshot.tradeIdeas[0]
      : stance === 'VOLATILE_BREAKOUT'
      ? snapshot.tradeIdeas.find((i) => i.strategyId === 'breakout_squeeze') ?? snapshot.tradeIdeas[2] ?? snapshot.tradeIdeas[0]
      : snapshot.tradeIdeas.find((i) => i.strategyId === 'wall_mean_reversion') ?? snapshot.tradeIdeas[0];

  if (futMatch) {
    topTrades.push({
      id: `conf-fut-${futMatch.id}`,
      kind: 'FUTURES',
      title: futMatch.title,
      direction: futMatch.direction === 'RANGE' ? 'NEUTRAL' : futMatch.direction,
      probabilityPct: clamp(Math.round(futMatch.confidencePct + (score >= 70 ? 4 : -2)), 42, 82),
      entrySummary: futMatch.entryZone,
      slSummary: `$${futMatch.stopLoss.toLocaleString()}`,
      tpSummary: `$${futMatch.tp1.toLocaleString()} / $${futMatch.tp2.toLocaleString()}`,
      rrNote: futMatch.riskReward,
      whyNow: futMatch.whyGoodTrade,
      linkedOptionsTrade: null,
      linkedFuturesIdea: futMatch,
    });
  }

  // Optional 3rd rec: ATM Iron Butterfly if not already included
  const flyAlt = optionsTrades.find((t) => t.strategyId === 'iron_butterfly' && t.id !== optMatch?.id);
  if (flyAlt) {
    topTrades.push({
      id: `conf-alt-${flyAlt.id}`,
      kind: 'OPTIONS',
      title: flyAlt.name,
      direction: 'NEUTRAL',
      probabilityPct: flyAlt.popPct,
      entrySummary: `Credit $${flyAlt.netCreditUsd.toFixed(2)} (${flyAlt.expiry})`,
      slSummary: `$${flyAlt.slUsd.toFixed(2)}`,
      tpSummary: `+$${flyAlt.tpUsd.toFixed(2)}`,
      rrNote: `Fees ~$${flyAlt.estimatedFeesUsd.toFixed(2)}`,
      whyNow: flyAlt.whyRightNow,
      linkedOptionsTrade: flyAlt,
      linkedFuturesIdea: null,
    });
  }

  return {
    asset: snapshot.asset,
    score,
    stance,
    agreementLabel,
    headline,
    dimensions,
    whyNowBullets,
    topTrades,
  };
}

// ---------- 2. 0DTE / 1DTE Fast Trades w/ Big-Player Probability ----------

export interface ShortDteTrade extends LiveOptionsTrade {
  dteBucket: '0DTE' | '1DTE' | '2DTE';
  basePopPct: number; // Neutral Black-Scholes probability
  bigPlayerPopPct: number; // Transparently adjusted by live big-player flow
  probAdjustmentNote: string;
}

interface ParsedOpt {
  symbol: string;
  type: 'call' | 'put';
  expiry: string;
  dte: number;
  strike: number;
  mark: number;
  bid: number;
  ask: number;
  iv: number;
  delta: number;
  gamma: number;
  theta: number;
  vega: number;
}

function parseChain(raw: RawOptionTicker[], asset: SmartMoneyAsset, fallbackIv: number): ParsedOpt[] {
  const hr = SETTLEMENT_HOUR[asset];
  const now = Date.now();
  const out: ParsedOpt[] = [];
  for (const o of raw) {
    const strike = safeNum(o.strike_price, 0);
    const mark = safeNum(o.mark_price, 0);
    if (strike <= 0 || mark <= 0) continue;
    const expiry = parseExpiryIso(o.symbol);
    if (!expiry) continue;
    const expMs = Date.parse(`${expiry}T${String(hr).padStart(2, '0')}:00:00Z`);
    const dte = (expMs - now) / 86400000;
    if (dte < 0.05) continue;
    const bid = safeNum(o.quotes?.best_bid, mark);
    const ask = safeNum(o.quotes?.best_ask, mark);
    out.push({
      symbol: o.symbol,
      type: o.contract_type === 'call_options' ? 'call' : 'put',
      expiry,
      dte: Number(dte.toFixed(2)),
      strike,
      mark,
      bid: bid > 0 ? bid : mark,
      ask: ask >= bid && ask > 0 ? ask : mark,
      iv: clamp(safeNum(o.quotes?.mark_iv || o.mark_vol, fallbackIv), 0.05, 3.0),
      delta: safeNum(o.greeks?.delta, 0),
      gamma: safeNum(o.greeks?.gamma, 0),
      theta: safeNum(o.greeks?.theta, 0),
      vega: safeNum(o.greeks?.vega, 0),
    });
  }
  return out;
}

function pickNearestByDelta(
  pool: ParsedOpt[],
  type: 'call' | 'put',
  targetAbsDelta: number,
  filterFn?: (o: ParsedOpt) => boolean
): ParsedOpt | null {
  const cands = pool.filter((o) => o.type === type && (!filterFn || filterFn(o)));
  if (!cands.length) return null;
  cands.sort((a, b) => Math.abs(Math.abs(a.delta) - targetAbsDelta) - Math.abs(Math.abs(b.delta) - targetAbsDelta));
  return cands[0];
}

function pickNearestByStrike(pool: ParsedOpt[], type: 'call' | 'put', targetK: number): ParsedOpt | null {
  const cands = pool.filter((o) => o.type === type);
  if (!cands.length) return null;
  cands.sort((a, b) => Math.abs(a.strike - targetK) - Math.abs(b.strike - targetK));
  return cands[0];
}

export async function buildShortDteBigPlayerTrades(
  snapshot: SmartMoneySnapshot,
  bigPlayers: BigPlayersReport,
  qtyContracts = 100,
  signal?: AbortSignal
): Promise<ShortDteTrade[]> {
  const asset = snapshot.asset;
  const contractValue = CONTRACT_VALUES[asset];
  const { spot, atmIv, gammaRegime, maxPain, putWall, callWall } = snapshot.summary;
  const f = bigPlayers.futures;
  const os = bigPlayers.optionsSummary;

  const raw = await fetchLiveChain(asset, signal);
  const parsed = parseChain(raw, asset, atmIv);
  if (!parsed.length) return [];

  // Shortest live expiry with >= 8 contracts
  const counts = new Map<string, { dte: number; count: number }>();
  for (const o of parsed) {
    const c = counts.get(o.expiry) ?? { dte: o.dte, count: 0 };
    c.count++;
    counts.set(o.expiry, c);
  }
  const sortedExps = [...counts.entries()]
    .filter(([, v]) => v.count >= 8)
    .sort((a, b) => a[1].dte - b[1].dte);
  if (!sortedExps.length) return [];

  const [expiry, expMeta] = sortedExps[0];
  const dte = expMeta.dte;
  const dteBucket: ShortDteTrade['dteBucket'] = dte < 0.95 ? '0DTE' : dte < 1.9 ? '1DTE' : '2DTE';
  const pool = parsed.filter((o) => o.expiry === expiry);
  const qty = Math.max(1, Math.round(qtyContracts));
  const qtyCoins = qty * contractValue;

  const buildOne = (
    id: string,
    strategyId: string,
    name: string,
    direction: LiveOptionsTrade['direction'],
    legsSpec: Array<{ side: 'BUY' | 'SELL'; opt: ParsedOpt }>,
    whyRightNow: string,
    riskNote: string
  ): ShortDteTrade => {
    const legs: LiveOptionLeg[] = legsSpec.map(({ side, opt }) => ({
      side,
      type: opt.type,
      symbol: opt.symbol,
      strike: opt.strike,
      mark: opt.mark,
      bid: opt.bid,
      ask: opt.ask,
      iv: opt.iv,
      delta: opt.delta,
      gamma: opt.gamma,
      theta: opt.theta,
      vega: opt.vega,
      qty,
    }));

    const summary = computeCustomStrategyMetrics(
      legs.map((l) => ({
        id: l.symbol,
        side: l.side,
        type: l.type,
        symbol: l.symbol,
        strike: l.strike,
        qty: l.qty,
        mark: l.mark,
        bid: l.bid,
        ask: l.ask,
        iv: l.iv,
        delta: l.delta,
        gamma: l.gamma,
        theta: l.theta,
        vega: l.vega,
      })),
      spot,
      contractValue,
      0.0001,
      true,
      dte,
      atmIv
    );

    const basePopPct = summary.popPct;
    let adj = 0;
    const reasons: string[] = [];

    if (direction === 'NEUTRAL') {
      if (gammaRegime === 'pinning') {
        adj += 6;
        reasons.push('pinning GEX +6%');
      } else if (gammaRegime === 'volatile_breakout') {
        adj -= 6;
        reasons.push('neg GEX -6%');
      }
      if (f.fundingCrowding === 'balanced') {
        adj += 2;
        reasons.push('balanced funding +2%');
      }
    } else if (direction === 'BULLISH') {
      if (os.dominantBias === 'put_sell' || os.dominantBias === 'call_buy') {
        adj += 5;
        reasons.push(`${os.dominantBias.replace('_', ' ')} +5%`);
      }
      if (f.whaleBuyPct >= 55) {
        adj += 4;
        reasons.push(`${f.whaleBuyPct}% whale buys +4%`);
      } else if (f.whaleBuyPct <= 45) {
        adj -= 5;
        reasons.push(`weak whale buys -5%`);
      }
    } else if (direction === 'BEARISH') {
      if (os.dominantBias === 'call_sell' || os.dominantBias === 'put_buy') {
        adj += 5;
        reasons.push(`${os.dominantBias.replace('_', ' ')} +5%`);
      }
      if (f.whaleBuyPct <= 45) {
        adj += 4;
        reasons.push(`${(100 - f.whaleBuyPct).toFixed(0)}% whale sells +4%`);
      } else if (f.whaleBuyPct >= 55) {
        adj -= 5;
        reasons.push(`whale buying headwind -5%`);
      }
    } else if (direction === 'VOLATILITY') {
      if (gammaRegime === 'volatile_breakout') {
        adj += 8;
        reasons.push('neg GEX breakout +8%');
      } else if (gammaRegime === 'pinning') {
        adj -= 7;
        reasons.push('pinning headwind -7%');
      }
    }

    const bigPlayerPopPct = Math.round(clamp(basePopPct + adj, 20, 88));
    const signStr = adj >= 0 ? `+${adj}%` : `${adj}%`;
    const probAdjustmentNote = reasons.length
      ? `${signStr} (${reasons.join(', ')})`
      : 'Neutral flow (0% adjustment)';

    const isCredit = summary.netCreditUsd >= 0;
    const maxProfitUsd = summary.maxProfitUsd ?? Math.max(0.01, Math.abs(summary.netCreditUsd));
    const maxLossUsd = summary.maxLossUsd ?? Math.max(0.01, Math.abs(summary.netCreditUsd) * 2);
    const tpUsd = isCredit
      ? Number((Math.max(summary.netCreditUsd, maxProfitUsd * 0.5) * 0.5).toFixed(2))
      : Number((Math.min(maxProfitUsd, Math.abs(summary.netCreditUsd) * 0.7)).toFixed(2));
    const slUsd = isCredit
      ? -Number(Math.min(maxLossUsd, Math.max(Math.abs(summary.netCreditUsd) * 1.5, 0.01)).toFixed(2))
      : -Number(Math.min(maxLossUsd, Math.abs(summary.netCreditUsd) * 0.5).toFixed(2));

    return {
      id,
      strategyId,
      name,
      direction,
      expiry,
      dte,
      qtyContracts: qty,
      contractValue,
      legs,
      netCreditUsd: summary.netCreditUsd,
      maxProfitUsd,
      maxLossUsd,
      isDefinedRisk: summary.maxLossUsd !== null,
      tpPriceNote: isCredit ? `Close at 50% credit (+$${tpUsd.toFixed(2)})` : `Take profit +70% debit (+$${tpUsd.toFixed(2)})`,
      slPriceNote: isCredit ? `Stop at 1.5× credit (-$${Math.abs(slUsd).toFixed(2)})` : `Stop at -50% debit (-$${Math.abs(slUsd).toFixed(2)})`,
      tpUsd,
      slUsd,
      breakevens: summary.breakevens,
      popPct: bigPlayerPopPct,
      netDelta: summary.netDelta,
      netThetaPerDay: summary.netThetaPerDay,
      netGamma: summary.netGamma,
      netVega: summary.netVega,
      estimatedFeesUsd: summary.estimatedFeesUsd,
      confidencePct: clamp(Math.round(52 + Math.max(-6, adj) + (qtyCoins > 0 ? 4 : 0)), 45, 82),
      whyRightNow,
      riskNote,
      dteBucket,
      basePopPct,
      bigPlayerPopPct,
      probAdjustmentNote,
    };
  };

  const out: ShortDteTrade[] = [];
  const atmC = pickNearestByStrike(pool, 'call', Math.abs(maxPain - spot) / Math.max(1, spot) < 0.03 ? maxPain : spot);
  const atmP = atmC ? pickNearestByStrike(pool, 'put', atmC.strike) : null;

  // 1) Fast ATM Iron Butterfly Pin
  const flyPutL = atmP ? pickNearestByDelta(pool, 'put', 0.15, (o) => o.strike < atmP.strike) : null;
  const flyCallL = atmC ? pickNearestByDelta(pool, 'call', 0.15, (o) => o.strike > atmC.strike) : null;
  if (atmP && atmC && flyPutL && flyCallL) {
    out.push(
      buildOne(
        `${asset}-${dteBucket}-fly`,
        'iron_butterfly',
        `${dteBucket} ATM Iron Butterfly (${atmC.strike.toLocaleString()})`,
        'NEUTRAL',
        [
          { side: 'SELL', opt: atmP },
          { side: 'SELL', opt: atmC },
          { side: 'BUY', opt: flyPutL },
          { side: 'BUY', opt: flyCallL },
        ],
        `Fastest theta decay into ${expiry} around Max Pain ($${maxPain.toLocaleString()}).`,
        `Exit early on fast break; final-hour gamma risk is sharp on ${dteBucket}.`
      )
    );
  }

  // 2) Fast Iron Condor
  const icPutS = pickNearestByDelta(pool, 'put', 0.18, (o) => o.strike < spot);
  const icPutL = icPutS ? pickNearestByDelta(pool, 'put', 0.06, (o) => o.strike < icPutS.strike) : null;
  const icCallS = pickNearestByDelta(pool, 'call', 0.18, (o) => o.strike > spot);
  const icCallL = icCallS ? pickNearestByDelta(pool, 'call', 0.06, (o) => o.strike > icCallS.strike) : null;
  if (icPutS && icPutL && icCallS && icCallL) {
    out.push(
      buildOne(
        `${asset}-${dteBucket}-ic`,
        'iron_condor',
        `${dteBucket} Iron Condor (${icPutS.strike.toLocaleString()}/${icCallS.strike.toLocaleString()})`,
        'NEUTRAL',
        [
          { side: 'SELL', opt: icPutS },
          { side: 'BUY', opt: icPutL },
          { side: 'SELL', opt: icCallS },
          { side: 'BUY', opt: icCallL },
        ],
        `Defined-risk range harvest between $${putWall.toLocaleString()}–$${callWall.toLocaleString()} walls.`,
        `Close at 1.5× credit SL; watch 4-leg fee ratio on small lot counts.`
      )
    );
  }

  // 3) Fast Directional Spread
  if (f.whaleBuyPct >= 50) {
    const bpS = pickNearestByDelta(pool, 'put', 0.25, (o) => o.strike < spot);
    const bpL = bpS ? pickNearestByDelta(pool, 'put', 0.10, (o) => o.strike < bpS.strike) : null;
    if (bpS && bpL) {
      out.push(
        buildOne(
          `${asset}-${dteBucket}-bps`,
          'bull_put_spread',
          `${dteBucket} Bull Put Spread (${bpS.strike.toLocaleString()}/${bpL.strike.toLocaleString()})`,
          'BULLISH',
          [
            { side: 'SELL', opt: bpS },
            { side: 'BUY', opt: bpL },
          ],
          `Rides short-term whale buying (${f.whaleBuyPct}%) with defined downside.`,
          `Close quickly if Put Wall ($${putWall.toLocaleString()}) fails.`
        )
      );
    }
  } else {
    const bcS = pickNearestByDelta(pool, 'call', 0.25, (o) => o.strike > spot);
    const bcL = bcS ? pickNearestByDelta(pool, 'call', 0.10, (o) => o.strike > bcS.strike) : null;
    if (bcS && bcL) {
      out.push(
        buildOne(
          `${asset}-${dteBucket}-bcs`,
          'bear_call_spread',
          `${dteBucket} Bear Call Spread (${bcS.strike.toLocaleString()}/${bcL.strike.toLocaleString()})`,
          'BEARISH',
          [
            { side: 'SELL', opt: bcS },
            { side: 'BUY', opt: bcL },
          ],
          `Aligns with whale selling (${(100 - f.whaleBuyPct).toFixed(0)}%) below Call Wall.`,
          `Respect stop if Call Wall ($${callWall.toLocaleString()}) breaks.`
        )
      );
    }
  }

  // 4) Fast Breakout Long Straddle
  if (atmC && atmP) {
    out.push(
      buildOne(
        `${asset}-${dteBucket}-strad`,
        'long_straddle',
        `${dteBucket} ATM Straddle Breakout (${atmC.strike.toLocaleString()})`,
        'VOLATILITY',
        [
          { side: 'BUY', opt: atmC },
          { side: 'BUY', opt: atmP },
        ],
        `Convex fast-breakout ticket if spot rips outside expected ${dteBucket} move.`,
        `High theta bleed if market pins flat; cut at -50% debit.`
      )
    );
  }

  return out;
}

// ---------- 3. Custom Strategy Builder Math ----------

export interface BuilderLeg {
  id: string;
  side: 'BUY' | 'SELL';
  type: 'call' | 'put';
  symbol: string;
  strike: number;
  qty: number; // integer contract lots
  mark: number;
  bid: number;
  ask: number;
  iv: number; // decimal
  delta: number;
  gamma: number;
  theta: number;
  vega: number;
}

export interface PayoffCurvePoint {
  spot: number;
  pnlUsd: number;
}

export interface BuilderSummary {
  netCreditUsd: number; // >0 credit, <0 debit
  maxProfitUsd: number | null; // null = unlimited
  maxLossUsd: number | null; // null = unlimited (positive magnitude when finite)
  breakevens: number[];
  popPct: number;
  estimatedFeesUsd: number;
  feeCapSavingsUsd: number;
  estimatedMarginUsd: number;
  netDelta: number;
  netGamma: number;
  netThetaPerDay: number;
  netVega: number;
  curve: PayoffCurvePoint[];
}

export interface LiveBuilderChain {
  asset: SmartMoneyAsset;
  spot: number;
  contractValue: number;
  expiries: string[];
  byExpiry: Record<string, BuilderLeg[]>;
}

export async function fetchLiveBuilderChain(
  asset: SmartMoneyAsset,
  signal?: AbortSignal
): Promise<LiveBuilderChain> {
  const raw = await fetchLiveChain(asset, signal);
  const contractValue = CONTRACT_VALUES[asset];
  const byExpiry: Record<string, BuilderLeg[]> = {};
  let spot = 0;

  for (const o of raw) {
    const strike = safeNum(o.strike_price, 0);
    const mark = safeNum(o.mark_price, 0);
    const sp = safeNum(o.spot_price, 0);
    if (sp > 0) spot = sp;
    if (strike <= 0) continue;
    const exp = parseExpiryIso(o.symbol);
    if (!exp) continue;
    const bid = safeNum(o.quotes?.best_bid, mark);
    const ask = safeNum(o.quotes?.best_ask, mark);
    const leg: BuilderLeg = {
      id: o.symbol,
      side: 'SELL',
      type: o.contract_type === 'call_options' ? 'call' : 'put',
      symbol: o.symbol,
      strike,
      qty: 100,
      mark,
      bid: bid > 0 ? bid : mark,
      ask: ask >= bid && ask > 0 ? ask : mark,
      iv: clamp(safeNum(o.quotes?.mark_iv || o.mark_vol, asset === 'XAUT' ? 0.22 : 0.48), 0.05, 3.0),
      delta: safeNum(o.greeks?.delta, 0),
      gamma: safeNum(o.greeks?.gamma, 0),
      theta: safeNum(o.greeks?.theta, 0),
      vega: safeNum(o.greeks?.vega, 0),
    };
    if (!byExpiry[exp]) byExpiry[exp] = [];
    byExpiry[exp].push(leg);
  }

  for (const exp of Object.keys(byExpiry)) {
    byExpiry[exp].sort((a, b) => (a.strike === b.strike ? a.type.localeCompare(b.type) : a.strike - b.strike));
  }
  const expiries = Object.keys(byExpiry).sort();
  return { asset, spot, contractValue, expiries, byExpiry };
}

export function computeCustomStrategyMetrics(
  legs: BuilderLeg[],
  spot: number,
  contractValue: number,
  feeTier = 0.0001,
  includeGst = true,
  dteDays = 7,
  atmIv = 0.48
): BuilderSummary {
  if (!legs.length || spot <= 0) {
    return {
      netCreditUsd: 0,
      maxProfitUsd: 0,
      maxLossUsd: 0,
      breakevens: [],
      popPct: 50,
      estimatedFeesUsd: 0,
      feeCapSavingsUsd: 0,
      estimatedMarginUsd: 0,
      netDelta: 0,
      netGamma: 0,
      netThetaPerDay: 0,
      netVega: 0,
      curve: [],
    };
  }

  let netCreditUsd = 0;
  let estimatedFeesUsd = 0;
  let feeCapSavingsUsd = 0;
  let netDelta = 0;
  let netGamma = 0;
  let netThetaPerDay = 0;
  let netVega = 0;
  let callSlopeUp = 0;
  let putSlopeDown = 0;

  for (const l of legs) {
    const qtyCoins = Math.max(0, l.qty) * contractValue;
    const sign = l.side === 'SELL' ? 1 : -1;
    netCreditUsd += sign * l.mark * qtyCoins;
    const { fee, capSavings } = calcOptionFeeUsd(spot, l.mark, qtyCoins, feeTier, includeGst);
    estimatedFeesUsd += fee;
    feeCapSavingsUsd += capSavings;
    netDelta += -sign * l.delta * qtyCoins;
    netGamma += -sign * l.gamma * qtyCoins;
    netThetaPerDay += -sign * l.theta * qtyCoins;
    netVega += -sign * l.vega * qtyCoins;
    if (l.type === 'call') callSlopeUp += (l.side === 'BUY' ? 1 : -1) * qtyCoins;
    if (l.type === 'put') putSlopeDown += (l.side === 'BUY' ? 1 : -1) * qtyCoins;
  }

  const evalAt = (S: number) => {
    let p = netCreditUsd;
    for (const l of legs) {
      const qtyCoins = Math.max(0, l.qty) * contractValue;
      const sign = l.side === 'SELL' ? -1 : 1;
      const intr = l.type === 'call' ? Math.max(0, S - l.strike) : Math.max(0, l.strike - S);
      p += sign * intr * qtyCoins;
    }
    return p;
  };

  // 81-point payoff curve spanning ±25% around spot (always includes key strikes)
  const strikes = legs.map((l) => l.strike).filter((k) => k > 0);
  const lo = Math.max(1, Math.min(spot * 0.78, Math.min(...strikes) * 0.92));
  const hi = Math.max(spot * 1.22, Math.max(...strikes) * 1.08);
  const curve: PayoffCurvePoint[] = [];
  let minP = Infinity;
  let maxP = -Infinity;
  let winPts = 0;

  const T = Math.max(dteDays / 365, 1 / 365);
  const sigma = Math.max(0.08, atmIv);
  const sd = sigma * Math.sqrt(T);
  const N = 80;
  let weightedWinProb = 0;
  let totalProb = 0;

  for (let i = 0; i <= N; i++) {
    const S = lo + ((hi - lo) * i) / N;
    const pnl = evalAt(S);
    curve.push({ spot: Number(S.toFixed(spot > 10000 ? 0 : 2)), pnlUsd: Number(pnl.toFixed(2)) });
    if (pnl < minP) minP = pnl;
    if (pnl > maxP) maxP = pnl;
    if (pnl > 0) winPts++;

    // Log-normal probability density weight for approximate POP
    const z = (Math.log(S / spot) + 0.5 * sigma * sigma * T) / sd;
    const w = Math.exp(-0.5 * z * z);
    totalProb += w;
    if (pnl > 0) weightedWinProb += w;
  }

  // Exact breakevens from sign changes
  const breakevens: number[] = [];
  for (let i = 1; i < curve.length; i++) {
    const p0 = curve[i - 1].pnlUsd;
    const p1 = curve[i].pnlUsd;
    if ((p0 < 0 && p1 >= 0) || (p0 > 0 && p1 <= 0)) {
      const frac = Math.abs(p0) / Math.max(1e-9, Math.abs(p0) + Math.abs(p1));
      const be = curve[i - 1].spot + frac * (curve[i].spot - curve[i - 1].spot);
      breakevens.push(Number(be.toFixed(spot > 10000 ? 0 : 1)));
    }
  }

  const unlimProfit = callSlopeUp > 1e-10;
  const unlimLoss = callSlopeUp < -1e-10;
  const finiteMaxProfit = unlimProfit ? null : Number(maxP.toFixed(2));
  const finiteMaxLoss = unlimLoss ? null : Number(Math.abs(Math.min(0, minP)).toFixed(2));
  const estimatedMarginUsd =
    finiteMaxLoss !== null
      ? Number(Math.max(Math.abs(netCreditUsd), finiteMaxLoss).toFixed(2))
      : Number((Math.abs(callSlopeUp) * spot * 0.15 + Math.abs(putSlopeDown) * spot * 0.15).toFixed(2));

  const popPct = totalProb > 0 ? Math.round(clamp((weightedWinProb / totalProb) * 100, 5, 95)) : Math.round((winPts / (N + 1)) * 100);

  return {
    netCreditUsd: Number(netCreditUsd.toFixed(2)),
    maxProfitUsd: finiteMaxProfit,
    maxLossUsd: finiteMaxLoss,
    breakevens: breakevens.slice(0, 4),
    popPct,
    estimatedFeesUsd: Number(estimatedFeesUsd.toFixed(2)),
    feeCapSavingsUsd: Number(feeCapSavingsUsd.toFixed(2)),
    estimatedMarginUsd,
    netDelta: Number(netDelta.toFixed(4)),
    netGamma: Number(netGamma.toFixed(6)),
    netThetaPerDay: Number(netThetaPerDay.toFixed(2)),
    netVega: Number(netVega.toFixed(2)),
    curve,
  };
}
