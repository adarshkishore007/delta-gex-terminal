/**
 * Combined Big Players Positioning Engine (Options + Futures/Perps)
 * for Delta Exchange India (`BTC`, `XAUT`, `ETH`).
 *
 * - Options side: synthesizes institutional-size OI & turnover positions from
 *   SmartMoneySnapshot (transparently noting Buy/Sell lean is inferred).
 * - Futures side: fetches live `/v2/tickers/{perp}` (funding_rate already in %)
 *   and `/v2/trades/{perp}` (real taker aggressor `buyer_role`).
 * - Hosting-aware: uses `https://api.india.delta.exchange/v2` directly on
 *   `*.github.io` / non-localhost HTTPS hosts to avoid proxy 404s; tries
 *   `/api/delta/v2` first on localhost.
 */

import type { RawPerpTicker } from '../types';
import type { LiveOptionsTrade } from './optionsPredictions';
import type {
  FuturesTradeIdea,
  SideBias,
  SmartMoneyAsset,
  SmartMoneySnapshot,
} from './smartMoneyEngine';

export interface BigPlayerOptionPosition {
  symbol: string;
  type: 'call' | 'put';
  strike: number;
  expiry: string;
  dte: number;
  oi: number; // coins
  oiUsd: number;
  turnoverUsd: number;
  volToOi: number;
  iv: number; // decimal
  delta: number;
  sideBias: SideBias;
  sideConfidence: number; // 0..100
  betInterpretation: string;
}

export interface BigPlayerOptionsSummary {
  totalOiUsd: number;
  callOiUsd: number;
  putOiUsd: number;
  callBuyUsd: number;
  callSellUsd: number;
  putBuyUsd: number;
  putSellUsd: number;
  dominantBias: SideBias;
  dominantPct: number;
  dominantNote: string;
}

export interface WhalePrint {
  id: string;
  timeMs: number;
  side: 'BUY' | 'SELL';
  price: number;
  sizeContracts: number;
  sizeCoins: number;
  notionalUsd: number;
  isWhale: boolean;
}

export type FundingCrowding = 'longs_crowded' | 'shorts_crowded' | 'balanced';

export interface BigPlayerFuturesSummary {
  symbol: string;
  markPrice: number;
  spotPrice: number;
  basisPct: number;
  oiContracts: number;
  oiCoins: number;
  oiUsd: number;
  volume24hUsd: number;
  volToOi24h: number;
  fundingRatePct: number; // ALREADY in percent from Delta India API
  fundingPeriodHrs: number; // BTC/ETH: 8, XAUT: 4
  fundingCrowding: FundingCrowding;
  crowdingNote: string;
  whaleThresholdUsd: number;
  whaleBuyUsd: number;
  whaleSellUsd: number;
  whaleNetUsd: number;
  whaleBuyPct: number;
  whalePrints: WhalePrint[];
  totalTradesSampled: number;
}

export type BigPlayerStance =
  | 'BULLISH'
  | 'BEARISH'
  | 'NEUTRAL_PIN'
  | 'DIVERGENT'
  | 'VOLATILITY_BUILD';

export type BigPlayerAlignment =
  | 'ALIGNED_BULL'
  | 'ALIGNED_BEAR'
  | 'DIVERGENT'
  | 'PINNING';

export interface BigPlayersVerdict {
  headline: string;
  stance: BigPlayerStance;
  summary: string;
  optionsSignal: string;
  futuresSignal: string;
  alignment: BigPlayerAlignment;
  watchLevels: string[];
  transparencyNote: string;
}

export interface BigPlayersReport {
  asset: SmartMoneyAsset;
  fetchedAt: string;
  dataSource: 'proxy' | 'direct';
  optionsSummary: BigPlayerOptionsSummary;
  topOptionsPositions: BigPlayerOptionPosition[];
  futures: BigPlayerFuturesSummary;
  verdict: BigPlayersVerdict;
}

interface AssetCfg {
  perpSymbol: string;
  contractValue: number;
  fundingPeriodHrs: number;
  whaleMinUsd: number;
  decimals: number;
}

const ASSET_CFG: Record<SmartMoneyAsset, AssetCfg> = {
  BTC: { perpSymbol: 'BTCUSD', contractValue: 0.001, fundingPeriodHrs: 8, whaleMinUsd: 1000, decimals: 0 },
  XAUT: { perpSymbol: 'XAUTUSD', contractValue: 0.001, fundingPeriodHrs: 4, whaleMinUsd: 400, decimals: 1 },
  ETH: { perpSymbol: 'ETHUSD', contractValue: 0.01, fundingPeriodHrs: 8, whaleMinUsd: 800, decimals: 1 },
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

function fmtPx(px: number, decimals: number): string {
  return `$${px.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}`;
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

async function fetchJsonSmart<T>(
  path: string,
  signal?: AbortSignal
): Promise<{ json: T; source: 'proxy' | 'direct' }> {
  const tryFetch = async (base: string) => {
    const res = await fetch(`${base}${path}`, {
      signal,
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new Error(`Delta API ${res.status}`);
    const json = await res.json();
    if (json && json.success === false) {
      throw new Error(json.error?.code || 'Delta API error');
    }
    return json as T;
  };

  if (shouldPreferDirectApi()) {
    return { json: await tryFetch(DIRECT_BASE), source: 'direct' };
  }
  try {
    return { json: await tryFetch(PROXY_BASE), source: 'proxy' };
  } catch (err) {
    if (signal?.aborted) throw err;
    return { json: await tryFetch(DIRECT_BASE), source: 'direct' };
  }
}

function interpretOptionBet(sideBias: SideBias, strike: number, spot: number, decimals: number): string {
  const k = fmtPx(strike, decimals);
  switch (sideBias) {
    case 'call_buy':
      return strike >= spot ? `Betting on breakout above ${k}` : `Accumulating ITM call delta near ${k}`;
    case 'call_sell':
      return `Capping upside / selling premium above ${k}`;
    case 'put_buy':
      return `Hedging or betting on drop below ${k}`;
    case 'put_sell':
      return `Defending support / selling puts near ${k}`;
  }
}

function biasLabel(b: SideBias): string {
  switch (b) {
    case 'call_buy':
      return 'Call Buying';
    case 'call_sell':
      return 'Call Writing';
    case 'put_buy':
      return 'Put Buying';
    case 'put_sell':
      return 'Put Writing';
  }
}

interface RawTrade {
  id?: string | number;
  size?: number | string;
  timestamp?: number | string;
  price?: string | number;
  buyer_role?: string;
  seller_role?: string;
}

export async function fetchBigPlayersReport(
  asset: SmartMoneyAsset,
  snapshot: SmartMoneySnapshot,
  signal?: AbortSignal
): Promise<BigPlayersReport> {
  const cfg = ASSET_CFG[asset];
  const bust = `_t=${Date.now()}`;

  const [perpResp, tradesResp] = await Promise.all([
    fetchJsonSmart<{ result?: RawPerpTicker }>(`/tickers/${cfg.perpSymbol}?${bust}`, signal).catch(() => ({
      json: { result: undefined as RawPerpTicker | undefined },
      source: 'direct' as const,
    })),
    fetchJsonSmart<{ result?: RawTrade[] }>(`/trades/${cfg.perpSymbol}`, signal).catch(() => ({
      json: { result: [] as RawTrade[] },
      source: 'direct' as const,
    })),
  ]);

  const dataSource =
    perpResp.source === 'direct' || tradesResp.source === 'direct' ? 'direct' : 'proxy';

  // --- 1. Options Big Players Summary (from SmartMoneySnapshot) ---
  let callBuyUsd = 0;
  let callSellUsd = 0;
  let putBuyUsd = 0;
  let putSellUsd = 0;
  for (const lvl of snapshot.oiLevels) {
    callBuyUsd += safeNum(lvl.callBuyUsd);
    callSellUsd += safeNum(lvl.callSellUsd);
    putBuyUsd += safeNum(lvl.putBuyUsd);
    putSellUsd += safeNum(lvl.putSellUsd);
  }
  const callOiUsd = snapshot.summary.totalCallOiUsd;
  const putOiUsd = snapshot.summary.totalPutOiUsd;
  const totalOiUsd = Math.max(0, callOiUsd + putOiUsd);

  const buckets: Array<{ bias: SideBias; usd: number }> = (
    [
      { bias: 'call_buy' as SideBias, usd: callBuyUsd },
      { bias: 'call_sell' as SideBias, usd: callSellUsd },
      { bias: 'put_buy' as SideBias, usd: putBuyUsd },
      { bias: 'put_sell' as SideBias, usd: putSellUsd },
    ]
  ).sort((a, b) => b.usd - a.usd);
  const dominantBias = buckets[0].bias;
  const dominantPct = Number((safeDiv(buckets[0].usd, totalOiUsd, 0.25) * 100).toFixed(1));
  const dominantNote = `${biasLabel(dominantBias)} leads inferred options OI at ${dominantPct}% (${fmtUsd(buckets[0].usd)} of ${fmtUsd(totalOiUsd)}).`;

  const optionsSummary: BigPlayerOptionsSummary = {
    totalOiUsd: Number(totalOiUsd.toFixed(0)),
    callOiUsd: Number(callOiUsd.toFixed(0)),
    putOiUsd: Number(putOiUsd.toFixed(0)),
    callBuyUsd: Number(callBuyUsd.toFixed(0)),
    callSellUsd: Number(callSellUsd.toFixed(0)),
    putBuyUsd: Number(putBuyUsd.toFixed(0)),
    putSellUsd: Number(putSellUsd.toFixed(0)),
    dominantBias,
    dominantPct,
    dominantNote,
  };

  // Top 12 institutional-size options contracts (blending OI $ + 24h turnover $)
  const topOptionsPositions: BigPlayerOptionPosition[] = [...snapshot.alerts]
    .sort((a, b) => b.oiUsd + b.turnoverUsd * 0.5 - (a.oiUsd + a.turnoverUsd * 0.5))
    .slice(0, 12)
    .map((a) => ({
      symbol: a.symbol,
      type: a.type,
      strike: a.strike,
      expiry: a.expiry,
      dte: a.dte,
      oi: a.oi,
      oiUsd: a.oiUsd,
      turnoverUsd: a.turnoverUsd,
      volToOi: a.volToOi,
      iv: a.iv,
      delta: a.delta,
      sideBias: a.sideBias,
      sideConfidence: a.sideConfidence,
      betInterpretation: interpretOptionBet(a.sideBias, a.strike, snapshot.summary.spot, cfg.decimals),
    }));

  // --- 2. Futures / Perp Big Players Summary ---
  const perp = perpResp.json.result;
  const spotPrice = safeNum(perp?.spot_price, snapshot.summary.spot);
  const markPrice = safeNum(perp?.mark_price, snapshot.summary.markPrice || spotPrice);
  const basisPct = safeDiv(markPrice - spotPrice, spotPrice, 0) * 100;
  // Delta Exchange India returns funding_rate ALREADY in percent — do NOT multiply by 100!
  const fundingRatePct = perp?.funding_rate !== undefined
    ? safeNum(perp.funding_rate, snapshot.summary.perpFundingRatePct)
    : snapshot.summary.perpFundingRatePct;

  const oiCoins = safeNum(perp?.oi, safeDiv(snapshot.summary.perpOiUsd, spotPrice, 0));
  const oiContracts = Math.round(safeDiv(oiCoins, cfg.contractValue, 0));
  const oiUsd = safeNum(perp?.oi_value_usd, oiCoins * spotPrice);
  const volume24hUsd = safeNum(perp?.turnover_usd, snapshot.summary.perpTurnoverUsd);
  const volToOi24h = safeDiv(volume24hUsd, oiUsd, 0);

  let fundingCrowding: FundingCrowding = 'balanced';
  let crowdingNote = 'Neutral funding — no extreme leverage crowding detected.';
  if (fundingRatePct >= 0.02) {
    fundingCrowding = 'longs_crowded';
    crowdingNote = `Elevated positive funding (+${fundingRatePct.toFixed(4)}%/${cfg.fundingPeriodHrs}h): leveraged longs are paying shorts (long-squeeze risk).`;
  } else if (fundingRatePct <= -0.01) {
    fundingCrowding = 'shorts_crowded';
    crowdingNote = `Negative funding (${fundingRatePct.toFixed(4)}%/${cfg.fundingPeriodHrs}h): leveraged shorts are crowded (short-squeeze fuel).`;
  }

  // Parse live trades tape (buyer_role === 'taker' => aggressor BUY)
  const rawTrades = Array.isArray(tradesResp.json.result) ? tradesResp.json.result : [];
  const parsedPrints: WhalePrint[] = [];
  for (let i = 0; i < rawTrades.length; i++) {
    const t = rawTrades[i];
    const price = safeNum(t.price, spotPrice);
    const sizeContracts = safeNum(t.size, 0);
    if (price <= 0 || sizeContracts <= 0) continue;
    const sizeCoins = sizeContracts * cfg.contractValue;
    const notionalUsd = sizeCoins * price;
    const rawTs = safeNum(t.timestamp, Date.now() * 1000);
    // Delta India trade timestamps are in microseconds (>1e14)
    const timeMs = rawTs > 1e14 ? Math.round(rawTs / 1000) : rawTs > 1e11 ? Math.round(rawTs) : Math.round(rawTs * 1000);
    const side: 'BUY' | 'SELL' = t.buyer_role === 'taker' ? 'BUY' : 'SELL';
    parsedPrints.push({
      id: t.id !== undefined ? String(t.id) : `${timeMs}-${i}`,
      timeMs,
      side,
      price,
      sizeContracts,
      sizeCoins: Number(sizeCoins.toFixed(4)),
      notionalUsd: Number(notionalUsd.toFixed(2)),
      isWhale: false,
    });
  }

  // Adaptive whale threshold: max(floor, 80th percentile of sampled prints)
  const notionals = parsedPrints.map((p) => p.notionalUsd).sort((a, b) => a - b);
  const p80 = notionals.length ? notionals[Math.floor(notionals.length * 0.8)] : cfg.whaleMinUsd;
  const whaleThresholdUsd = Number(Math.max(cfg.whaleMinUsd, p80).toFixed(0));

  let whaleBuyUsd = 0;
  let whaleSellUsd = 0;
  for (const p of parsedPrints) {
    if (p.notionalUsd >= whaleThresholdUsd) {
      p.isWhale = true;
      if (p.side === 'BUY') whaleBuyUsd += p.notionalUsd;
      else whaleSellUsd += p.notionalUsd;
    }
  }
  const whaleNetUsd = whaleBuyUsd - whaleSellUsd;
  const whaleTotal = whaleBuyUsd + whaleSellUsd;
  const whaleBuyPct = whaleTotal > 0 ? Number(((whaleBuyUsd / whaleTotal) * 100).toFixed(1)) : 50;

  const whalePrints = [...parsedPrints]
    .sort((a, b) => (a.isWhale === b.isWhale ? b.notionalUsd - a.notionalUsd : a.isWhale ? -1 : 1))
    .slice(0, 25);

  const futures: BigPlayerFuturesSummary = {
    symbol: cfg.perpSymbol,
    markPrice,
    spotPrice,
    basisPct: Number(basisPct.toFixed(4)),
    oiContracts,
    oiCoins: Number(oiCoins.toFixed(2)),
    oiUsd: Number(oiUsd.toFixed(0)),
    volume24hUsd: Number(volume24hUsd.toFixed(0)),
    volToOi24h: Number(volToOi24h.toFixed(2)),
    fundingRatePct: Number(fundingRatePct.toFixed(5)),
    fundingPeriodHrs: cfg.fundingPeriodHrs,
    fundingCrowding,
    crowdingNote,
    whaleThresholdUsd,
    whaleBuyUsd: Number(whaleBuyUsd.toFixed(2)),
    whaleSellUsd: Number(whaleSellUsd.toFixed(2)),
    whaleNetUsd: Number(whaleNetUsd.toFixed(2)),
    whaleBuyPct,
    whalePrints,
    totalTradesSampled: parsedPrints.length,
  };

  // --- 3. Combined Verdict ---
  const optBullScore = callBuyUsd + putSellUsd - (putBuyUsd + callSellUsd);
  const optDirection: 'BULL' | 'BEAR' | 'NEUTRAL' =
    safeDiv(optBullScore, totalOiUsd, 0) > 0.08
      ? 'BULL'
      : safeDiv(optBullScore, totalOiUsd, 0) < -0.08
      ? 'BEAR'
      : 'NEUTRAL';
  const futDirection: 'BULL' | 'BEAR' | 'NEUTRAL' =
    whaleTotal > 0 && whaleBuyPct >= 58
      ? 'BULL'
      : whaleTotal > 0 && whaleBuyPct <= 42
      ? 'BEAR'
      : 'NEUTRAL';

  let stance: BigPlayerStance = 'NEUTRAL_PIN';
  let alignment: BigPlayerAlignment = 'PINNING';
  let headline = `${asset} Big Players balanced — pinning between ${fmtPx(snapshot.summary.putWall, cfg.decimals)} and ${fmtPx(snapshot.summary.callWall, cfg.decimals)}.`;

  if (snapshot.summary.gammaRegime === 'volatile_breakout' && optDirection === futDirection && optDirection === 'NEUTRAL') {
    stance = 'VOLATILITY_BUILD';
    alignment = 'DIVERGENT';
    headline = `${asset} volatility build — negative Net GEX fuels breakout risk.`;
  } else if (optDirection === 'BULL' && futDirection === 'BULL') {
    stance = 'BULLISH';
    alignment = 'ALIGNED_BULL';
    headline = `${asset} Options & Futures whales aligned BULLISH.`;
  } else if (optDirection === 'BEAR' && futDirection === 'BEAR') {
    stance = 'BEARISH';
    alignment = 'ALIGNED_BEAR';
    headline = `${asset} Options & Futures whales aligned BEARISH.`;
  } else if (optDirection !== 'NEUTRAL' && futDirection !== 'NEUTRAL' && optDirection !== futDirection) {
    stance = 'DIVERGENT';
    alignment = 'DIVERGENT';
    headline = `${asset} divergence: Options lean ${optDirection} while Futures tape leans ${futDirection}.`;
  } else if (optDirection === 'BULL' || futDirection === 'BULL') {
    stance = 'BULLISH';
    alignment = 'ALIGNED_BULL';
    headline = `${asset} mild BULLISH lean from big-player flow.`;
  } else if (optDirection === 'BEAR' || futDirection === 'BEAR') {
    stance = 'BEARISH';
    alignment = 'ALIGNED_BEAR';
    headline = `${asset} mild BEARISH lean from big-player flow.`;
  }

  const optionsSignal =
    optDirection === 'BULL'
      ? `Bullish (${biasLabel(dominantBias)} leads; PCR ${snapshot.summary.pcrOi.toFixed(2)})`
      : optDirection === 'BEAR'
      ? `Bearish/Defensive (${biasLabel(dominantBias)} leads; PCR ${snapshot.summary.pcrOi.toFixed(2)})`
      : `Balanced/Range (${snapshot.summary.gammaRegime}; PCR ${snapshot.summary.pcrOi.toFixed(2)})`;

  const futuresSignal =
    whaleTotal > 0
      ? `${futDirection === 'BULL' ? 'Taker Buy Lean' : futDirection === 'BEAR' ? 'Taker Sell Lean' : 'Balanced Tape'} (${whaleBuyPct}% whale buys, net ${fmtUsd(whaleNetUsd)})`
      : `Funding ${fundingRatePct >= 0 ? '+' : ''}${fundingRatePct.toFixed(4)}%/${cfg.fundingPeriodHrs}h (${fundingCrowding.replace('_', ' ')})`;

  const summary = `${optionsSummary.dominantNote} On ${cfg.perpSymbol} perps, ${fundingCrowding === 'balanced' ? 'funding is balanced' : crowdingNote} Recent whale taker prints show ${whaleBuyPct}% BUY (${fmtUsd(whaleBuyUsd)} vs ${fmtUsd(whaleSellUsd)} SELL).`;

  const verdict: BigPlayersVerdict = {
    headline,
    stance,
    summary,
    optionsSignal,
    futuresSignal,
    alignment,
    watchLevels: [
      `Put Wall: ${fmtPx(snapshot.summary.putWall, cfg.decimals)}`,
      `Gamma Flip: ${fmtPx(snapshot.summary.gammaFlip, cfg.decimals)}`,
      `Max Pain: ${fmtPx(snapshot.summary.maxPain, cfg.decimals)}`,
      `Call Wall: ${fmtPx(snapshot.summary.callWall, cfg.decimals)}`,
    ],
    transparencyNote:
      'Options Buy/Sell side is inferred probabilistically from mark vs bid/ask mid, IV dislocation, and OI/volume surges (public feeds omit signed aggressor tags). Futures whale prints use REAL Delta India taker aggressor direction (`buyer_role`).',
  };

  return {
    asset,
    fetchedAt: new Date().toISOString(),
    dataSource,
    optionsSummary,
    topOptionsPositions,
    futures,
    verdict,
  };
}

// ---------- Phase 7: Big-Player Aligned Best Option & Futures Trade Picks ----------

export interface BigPlayerOptionsPick {
  trade: LiveOptionsTrade | null;
  alignmentTag: string;
  whyBest: string;
  bigPlayerTrigger: string;
  invalidation: string;
}

export interface BigPlayerFuturesPick {
  idea: FuturesTradeIdea;
  alignmentTag: string;
  whyBest: string;
  bigPlayerTrigger: string;
  invalidation: string;
}

export interface BigPlayerTradePicks {
  headline: string;
  rationaleBullets: string[];
  bestOptionsPick: BigPlayerOptionsPick | null;
  bestFuturesPick: BigPlayerFuturesPick;
}

export function buildBigPlayerTradePicks(
  report: BigPlayersReport,
  snapshot: SmartMoneySnapshot,
  optionsTrades: LiveOptionsTrade[]
): BigPlayerTradePicks {
  const cfg = ASSET_CFG[report.asset];
  const d = cfg.decimals;
  const s = snapshot.summary;
  const f = report.futures;
  const os = report.optionsSummary;
  const topOpt = report.topOptionsPositions[0];
  const stance = report.verdict.stance;

  const headline =
    stance === 'BULLISH'
      ? `Follow aligned bullish flow: ${biasLabel(os.dominantBias)} + ${f.whaleBuyPct}% whale buys`
      : stance === 'BEARISH'
      ? `Respect defensive/bearish flow: ${biasLabel(os.dominantBias)} + ${(100 - f.whaleBuyPct).toFixed(1)}% whale sells`
      : stance === 'VOLATILITY_BUILD'
      ? `Play volatility expansion: negative Net GEX (${fmtUsd(s.netGexUsd)})`
      : stance === 'DIVERGENT'
      ? `Wait for break of ${fmtPx(s.gammaFlip, d)} — Options & Futures whales disagree`
      : `Harvest dealer pinning between ${fmtPx(s.putWall, d)} and ${fmtPx(s.callWall, d)}`;

  const rationaleBullets: string[] = [
    topOpt
      ? `Dominant options flow is ${biasLabel(os.dominantBias)} (${os.dominantPct}%). #1 position: ${topOpt.symbol} (${fmtUsd(topOpt.oiUsd)} OI) — ${topOpt.betInterpretation}.`
      : `Options OI totals ${fmtUsd(os.totalOiUsd)} with ${biasLabel(os.dominantBias)} leading at ${os.dominantPct}%.`,
    `Futures whale tape (${f.totalTradesSampled} prints): ${f.whaleBuyPct}% BUY (${fmtUsd(f.whaleBuyUsd)} vs ${fmtUsd(f.whaleSellUsd)} SELL) | Funding ${f.fundingRatePct >= 0 ? '+' : ''}${f.fundingRatePct.toFixed(4)}%/${f.fundingPeriodHrs}h (${f.fundingCrowding.replace('_', ' ')}).`,
    `Key structure: Put Wall ${fmtPx(s.putWall, d)} | Gamma Flip ${fmtPx(s.gammaFlip, d)} | Max Pain ${fmtPx(s.maxPain, d)} | Call Wall ${fmtPx(s.callWall, d)}.`,
  ];

  // --- Select Best Live Options Trade ---
  const findTrade = (pred: (t: LiveOptionsTrade) => boolean): LiveOptionsTrade | null =>
    optionsTrades.find(pred) ?? null;

  let chosenOpt: LiveOptionsTrade | null = null;
  let optAlignTag = 'FLOW ALIGNED';
  let optWhy = '';
  let optTrigger = '';
  let optInvalid = '';

  if (optionsTrades.length > 0) {
    if (stance === 'BULLISH') {
      chosenOpt =
        findTrade((t) => t.strategyId === 'bull_put_spread') ??
        findTrade((t) => t.direction === 'BULLISH') ??
        findTrade((t) => t.strategyId === 'iron_condor') ??
        optionsTrades[0];
      optAlignTag = chosenOpt.direction === 'BULLISH' ? 'BULLISH ALIGNED' : 'DEFINED-RISK INCOME';
      optWhy = `Captures theta and downside support defense aligned with ${f.whaleBuyPct}% whale perp buying and ${biasLabel(os.dominantBias)} options flow.`;
      optTrigger = `Enter when spot holds above Put Wall (${fmtPx(s.putWall, d)}) with whale buy share > 50%.`;
      optInvalid = `Exit early if spot breaks below ${fmtPx(s.putWall, d)} or SL (-$${Math.abs(chosenOpt.slUsd).toFixed(2)}) triggers.`;
    } else if (stance === 'BEARISH') {
      chosenOpt =
        findTrade((t) => t.strategyId === 'bear_call_spread') ??
        findTrade((t) => t.direction === 'BEARISH') ??
        findTrade((t) => t.strategyId === 'iron_butterfly') ??
        findTrade((t) => t.strategyId === 'iron_condor') ??
        optionsTrades[0];
      optAlignTag = chosenOpt.direction === 'BEARISH' ? 'BEARISH ALIGNED' : 'DEFENSIVE PIN';
      optWhy = `Sells upside resistance/premium into Call Wall (${fmtPx(s.callWall, d)}) alongside defensive whale futures selling (${(100 - f.whaleBuyPct).toFixed(1)}% sell share).`;
      optTrigger = `Enter on rejections below ${fmtPx(s.callWall, d)} while perp funding stays capped.`;
      optInvalid = `Exit on sustained breakout above ${fmtPx(s.callWall, d)} or SL (-$${Math.abs(chosenOpt.slUsd).toFixed(2)}).`;
    } else if (stance === 'VOLATILITY_BUILD' || stance === 'DIVERGENT') {
      chosenOpt =
        findTrade((t) => t.strategyId === 'reverse_iron_condor') ??
        findTrade((t) => t.direction === 'VOLATILITY') ??
        findTrade((t) => t.strategyId === 'iron_condor') ??
        optionsTrades[0];
      optAlignTag = chosenOpt.direction === 'VOLATILITY' ? 'BREAKOUT HEDGE' : 'DEFINED-RISK NEUTRAL';
      optWhy = `Options and Futures positioning show tension/negative Net GEX (${fmtUsd(s.netGexUsd)}), favoring capped-risk convex exposure.`;
      optTrigger = `Trigger when spot tests Gamma Flip (${fmtPx(s.gammaFlip, d)}) with expanding volume.`;
      optInvalid = `Time-stop or exit at -55% debit (-$${Math.abs(chosenOpt.slUsd).toFixed(2)}) if price pins inside walls.`;
    } else {
      // NEUTRAL_PIN: XAUT prefers ATM Iron Butterfly (Phase 1 winner), BTC/ETH prefer Iron Condor
      chosenOpt =
        report.asset === 'XAUT'
          ? findTrade((t) => t.strategyId === 'iron_butterfly') ?? findTrade((t) => t.strategyId === 'iron_condor') ?? optionsTrades[0]
          : findTrade((t) => t.strategyId === 'iron_condor') ?? findTrade((t) => t.strategyId === 'iron_butterfly') ?? optionsTrades[0];
      optAlignTag = 'PINNING ALIGNED';
      optWhy = `Balanced big-player flow with Max Pain at ${fmtPx(s.maxPain, d)} makes defined-risk theta harvesting optimal.`;
      optTrigger = `Enter while spot remains inside ${fmtPx(s.putWall, d)}–${fmtPx(s.callWall, d)} range.`;
      optInvalid = `Close if short strike breaches or SL (-$${Math.abs(chosenOpt.slUsd).toFixed(2)}) triggers.`;
    }
  }

  const bestOptionsPick: BigPlayerOptionsPick | null = chosenOpt
    ? {
        trade: chosenOpt,
        alignmentTag: optAlignTag,
        whyBest: optWhy,
        bigPlayerTrigger: optTrigger,
        invalidation: optInvalid,
      }
    : null;

  // --- Select / Synthesize Best Futures Trade Idea ---
  const ideas = snapshot.tradeIdeas;
  let chosenIdea: FuturesTradeIdea | undefined;
  let futAlignTag = 'FLOW ALIGNED';
  let futWhy = '';
  let futTrigger = '';
  let futInvalid = '';

  if (stance === 'BULLISH') {
    chosenIdea =
      ideas.find((i) => i.direction === 'LONG' && i.strategyId === 'bb_rsi_fade') ??
      ideas.find((i) => i.direction === 'LONG') ??
      ideas[0];
    futAlignTag = report.verdict.alignment === 'ALIGNED_BULL' ? 'ALIGNED BULL' : 'BULLISH LEAN';
    futWhy = `Big-player tape leans BUY (${f.whaleBuyPct}% whale buys, net ${fmtUsd(f.whaleNetUsd)}) with options support defending ${fmtPx(s.putWall, d)}.`;
    futTrigger = `Look for whale buyer defense near ${chosenIdea.entryZone} or reclaim above ${fmtPx(s.gammaFlip, d)}.`;
    futInvalid = `Hard invalidation on close below ${fmtPx(chosenIdea.stopLoss, d)} with negative whale net flow.`;
  } else if (stance === 'BEARISH') {
    chosenIdea =
      ideas.find((i) => i.direction === 'SHORT' && i.strategyId === 'wall_mean_reversion') ??
      ideas.find((i) => i.direction === 'SHORT') ??
      ideas[1] ??
      ideas[0];
    futAlignTag = report.verdict.alignment === 'ALIGNED_BEAR' ? 'ALIGNED BEAR' : 'BEARISH LEAN';
    futWhy = `Big-player perp flow leans SELL (${(100 - f.whaleBuyPct).toFixed(1)}% whale sells, net ${fmtUsd(f.whaleNetUsd)}) against Call Wall ${fmtPx(s.callWall, d)}.`;
    futTrigger = `Enter on failed rallies into ${chosenIdea.entryZone} while whale sells lead tape.`;
    futInvalid = `Hard stop above ${fmtPx(chosenIdea.stopLoss, d)} if call-buy squeeze accelerates.`;
  } else if (stance === 'VOLATILITY_BUILD') {
    chosenIdea =
      ideas.find((i) => i.strategyId === 'breakout_squeeze') ??
      ideas[2] ??
      ideas[0];
    futAlignTag = 'SQUEEZE BREAKOUT';
    futWhy = `Negative Net GEX (${fmtUsd(s.netGexUsd)}) forces dealers to chase breaks past Gamma Flip (${fmtPx(s.gammaFlip, d)}).`;
    futTrigger = `Trade break-and-hold beyond ${chosenIdea.entryZone} confirmed by rising taker volume.`;
    futInvalid = `Re-acceptance back across ${fmtPx(s.gammaFlip, d)} within 2 candles.`;
  } else if (stance === 'DIVERGENT') {
    chosenIdea =
      ideas.find((i) => i.strategyId === 'vol_target_trend') ??
      ideas.find((i) => i.strategyId === 'breakout_squeeze') ??
      ideas[0];
    futAlignTag = 'SELECTIVE / DIVERGENT';
    futWhy = `Options and Futures whales disagree — keep sizing light and let price confirm above/below Gamma Flip (${fmtPx(s.gammaFlip, d)}).`;
    futTrigger = `Wait for alignment between whale prints and ${fmtPx(s.gammaFlip, d)} break before adding size.`;
    futInvalid = `Abort on choppy whipsaw across ${fmtPx(s.maxPain, d)}.`;
  } else {
    // NEUTRAL_PIN
    chosenIdea =
      ideas.find((i) => i.strategyId === 'wall_mean_reversion') ??
      ideas.find((i) => i.direction === 'RANGE') ??
      ideas[0];
    futAlignTag = 'RANGE / PINNING';
    futWhy = `Balanced big-player flow with Max Pain magnet at ${fmtPx(s.maxPain, d)} rewards fading extremes back to center.`;
    futTrigger = `Fade touches of ${fmtPx(s.putWall, d)} (long) or ${fmtPx(s.callWall, d)} (short) back toward ${fmtPx(s.maxPain, d)}.`;
    futInvalid = `Cut immediately on decisive break outside the Put/Call Wall corridor.`;
  }

  return {
    headline,
    rationaleBullets,
    bestOptionsPick,
    bestFuturesPick: {
      idea: chosenIdea,
      alignmentTag: futAlignTag,
      whyBest: futWhy,
      bigPlayerTrigger: futTrigger,
      invalidation: futInvalid,
    },
  };
}
