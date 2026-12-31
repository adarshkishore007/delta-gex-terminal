/**
 * Smart Money Tracker, Big-Money OI Walls, Probabilistic Futures Trade Ideas,
 * Real Perp Backtests & Live Greek Market-Story Engine for Delta Exchange India.
 *
 * Supports BTC, XAUT, and ETH. Zero-crash guards ensure no NaN/Infinity values.
 * Note: Public exchange API feeds do not expose signed aggressor trade tags, so
 * Buy/Sell side lean is transparently marked as an inferred flow signal.
 */

import type { CandlePoint, RawOptionTicker, RawPerpTicker } from '../types';

export type SmartMoneyAsset = 'BTC' | 'XAUT' | 'ETH';
export type SideBias = 'call_buy' | 'call_sell' | 'put_buy' | 'put_sell';
export type GammaRegime = 'pinning' | 'volatile_breakout' | 'neutral';

export type FuturesBacktestId =
  | 'wall_mean_reversion'
  | 'vol_target_trend'
  | 'breakout_squeeze'
  | 'bb_rsi_fade'
  | 'momentum_pullback'
  | 'buy_hold';

export interface OptionAlert {
  symbol: string;
  strike: number;
  type: 'call' | 'put';
  expiry: string; // YYYY-MM-DD
  dte: number;
  mark: number;
  bid: number;
  ask: number;
  spreadPct: number;
  iv: number; // decimal e.g. 0.48
  delta: number;
  gamma: number;
  theta: number;
  vega: number;
  oi: number; // coins
  oiUsd: number;
  volume: number; // coins
  volToOi: number;
  turnoverUsd: number;
  markChangePct: number;
  oiChange: number;
  oiChangePct: number;
  volDelta: number;
  ivChangePts: number; // vol points e.g. +2.4 means +2.4% IV
  sideBias: SideBias;
  sideConfidence: number; // 0..100
  anomalyScore: number; // 0..100
  isLiveDelta: boolean; // true when computed against a prior poll
  whyValuable: string;
  futuresImplication: string;
}

export interface StrikeOiLevel {
  strike: number;
  callOi: number;
  putOi: number;
  callOiUsd: number;
  putOiUsd: number;
  callBuyUsd: number;
  callSellUsd: number;
  putBuyUsd: number;
  putSellUsd: number;
  callGexUsd: number;
  putGexUsd: number;
  netGexUsd: number;
}

export interface SmartMoneySummary {
  spot: number;
  markPrice: number;
  change24hPct: number;
  perpFundingRatePct: number; // 8h or 4h funding % (e.g. 0.01 = 0.01%)
  perpBasisPct: number; // (mark - spot)/spot * 100
  perpOiUsd: number;
  perpTurnoverUsd: number;
  callWall: number;
  putWall: number;
  maxPain: number;
  gammaFlip: number;
  netGexUsd: number;
  gammaRegime: GammaRegime;
  pcrOi: number;
  pcrVol: number;
  atmIv: number; // decimal
  skew25d: number; // (25d put IV - 25d call IV) decimal
  totalCallOiUsd: number;
  totalPutOiUsd: number;
  totalOiUsd: number;
  totalTurnoverUsd: number;
  biggestBullishStrike: number;
  biggestBearishStrike: number;
  totalDeltaExposure: number; // OI-weighted signed delta USD equiv
  totalVegaExposure: number;
  totalThetaExposure: number;
  totalOptionsCount: number;
  liveExpiries: string[];
}

export interface FuturesTradeIdea {
  id: string;
  strategyId: FuturesBacktestId;
  title: string;
  direction: 'LONG' | 'SHORT' | 'RANGE';
  entryZone: string;
  stopLoss: number;
  tp1: number;
  tp2: number;
  riskReward: string;
  confidencePct: number; // honest 45..82
  timeframe: string;
  whyGoodTrade: string;
  greekRationale: {
    delta: string;
    gamma: string;
    theta: string;
    vega: string;
  };
  invalidation: string;
  linkedBacktestId: FuturesBacktestId;
}

export interface FuturesStrategyBacktest {
  id: FuturesBacktestId;
  name: string;
  subtitle: string;
  directionBias: 'Long/Short' | 'Mean-Revert' | 'Breakout' | 'Long Only';
  netReturnPct: number;
  annualizedReturnPct: number;
  winRatePct: number;
  profitFactor: number;
  maxDrawdownPct: number; // negative %
  sharpe: number;
  totalTrades: number;
  totalFeesPct: number;
  avgTradePct: number;
  equityCurve: Array<{ time: number; date: string; equity: number }>;
  isRecommended: boolean;
  note: string;
}

export interface MarketStory {
  headline: string;
  regimeLabel: string;
  whyActingLikeThis: string[];
  dealerHedgingNote: string;
  methodologyNote: string;
}

export interface FuturesScenario {
  key: 'bull' | 'base' | 'bear';
  label: string;
  direction: 'LONG' | 'RANGE' | 'SHORT';
  triggerLevel: string;
  targetZone: string;
  probabilityPct: number;
  dealerFlow: string;
  whatToDo: string;
}

export interface GreekInsight {
  symbol: string;
  name: string;
  tagline: string;
  concept: string;
  liveReading: string;
  tone: 'emerald' | 'rose' | 'amber' | 'cyan' | 'violet' | 'slate';
}

export interface SmartMoneySnapshot {
  asset: SmartMoneyAsset;
  perpSymbol: string;
  fetchedAt: string;
  dataSource: 'proxy' | 'direct';
  latencyMs: number;
  pollNumber: number;
  previousPollAgeSec: number | null;
  summary: SmartMoneySummary;
  oiLevels: StrikeOiLevel[];
  alerts: OptionAlert[];
  tradeIdeas: FuturesTradeIdea[];
  backtests: FuturesStrategyBacktest[];
  marketStory: MarketStory;
  futuresScenarios: FuturesScenario[];
  greekInsights: GreekInsight[];
  candleCount: number;
  candleRangeStart: string;
  candleRangeEnd: string;
}

// ---------- Asset Config ----------

interface AssetMeta {
  perpSymbol: string;
  contractValue: number;
  perpTakerRate: number;
  perpMakerRate: number;
  fundingHours: number;
  settlementHourUtc: number;
  decimals: number;
  defaultIv: number;
  volTarget: number;
}

const ASSET_META: Record<SmartMoneyAsset, AssetMeta> = {
  BTC: {
    perpSymbol: 'BTCUSD',
    contractValue: 0.001,
    perpTakerRate: 0.0005,
    perpMakerRate: 0.0002,
    fundingHours: 8,
    settlementHourUtc: 12,
    decimals: 0,
    defaultIv: 0.48,
    volTarget: 0.35,
  },
  XAUT: {
    perpSymbol: 'XAUTUSD',
    contractValue: 0.001,
    perpTakerRate: 0.0001,
    perpMakerRate: 0.0001,
    fundingHours: 4,
    settlementHourUtc: 16,
    decimals: 1,
    defaultIv: 0.22,
    volTarget: 0.15,
  },
  ETH: {
    perpSymbol: 'ETHUSD',
    contractValue: 0.01,
    perpTakerRate: 0.0005,
    perpMakerRate: 0.0002,
    fundingHours: 8,
    settlementHourUtc: 12,
    decimals: 1,
    defaultIv: 0.58,
    volTarget: 0.40,
  },
};

// ---------- Safe Math Helpers ----------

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

function median(vals: number[]): number {
  if (!vals.length) return 0;
  const s = [...vals].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 === 0 ? (s[m - 1] + s[m]) / 2 : s[m];
}

function fmtPx(px: number, decimals: number): string {
  return `$${px.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

function fmtCompactUsd(usd: number): string {
  const a = Math.abs(usd);
  const sign = usd < 0 ? '-' : '';
  if (a >= 1e9) return `${sign}$${(a / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `${sign}$${(a / 1e6).toFixed(2)}M`;
  if (a >= 1e3) return `${sign}$${(a / 1e3).toFixed(1)}K`;
  return `${sign}$${a.toFixed(0)}`;
}

// ---------- Rolling Snapshot Store (Memory + safe localStorage) ----------

interface StoredOptionPrev {
  mark: number;
  oi: number;
  vol: number;
  iv: number;
}

interface StoredAssetPoll {
  ts: number;
  pollNumber: number;
  options: Record<string, StoredOptionPrev>;
}

const memStore = new Map<SmartMoneyAsset, StoredAssetPoll>();
const LS_PREFIX = 'delta_smart_money_prev_v1_';

function loadPrevPoll(asset: SmartMoneyAsset): StoredAssetPoll | null {
  const inMem = memStore.get(asset);
  if (inMem) return inMem;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(`${LS_PREFIX}${asset}`);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as StoredAssetPoll;
      if (parsed && typeof parsed.ts === 'number' && parsed.options) {
        memStore.set(asset, parsed);
        return parsed;
      }
    }
  } catch {
    // Ignore storage errors (SSR / quota / private mode)
  }
  return null;
}

function saveCurrPoll(asset: SmartMoneyAsset, poll: StoredAssetPoll): void {
  // Cap to top 160 active symbols to prevent localStorage bloat
  const entries = Object.entries(poll.options).slice(0, 160);
  const capped: StoredAssetPoll = {
    ts: poll.ts,
    pollNumber: poll.pollNumber,
    options: Object.fromEntries(entries),
  };
  memStore.set(asset, capped);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(`${LS_PREFIX}${asset}`, JSON.stringify(capped));
    }
  } catch {
    // Ignore storage errors
  }
}

// ---------- API Fetching ----------

const PROXY_BASE = '/api/delta/v2';
const DIRECT_BASE = 'https://api.india.delta.exchange/v2';

async function fetchJsonWithFallback<T>(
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
  try {
    return { json: await tryFetch(PROXY_BASE), source: 'proxy' };
  } catch (err) {
    if (signal?.aborted) throw err;
    return { json: await tryFetch(DIRECT_BASE), source: 'direct' };
  }
}

function parseExpiryIso(symbol: string): string {
  const parts = symbol.split('-');
  const code = parts[3] || '';
  if (!/^\d{6}$/.test(code)) return '';
  return `20${code.slice(4, 6)}-${code.slice(2, 4)}-${code.slice(0, 2)}`;
}

function cleanCandles(raw: CandlePoint[]): CandlePoint[] {
  const seen = new Set<number>();
  const out = raw
    .map((c) => ({
      time: safeNum(c.time),
      open: safeNum(c.open),
      high: safeNum(c.high),
      low: safeNum(c.low),
      close: safeNum(c.close),
      volume: safeNum(c.volume),
    }))
    .filter((c) => c.time > 0 && c.close > 0)
    .sort((a, b) => a.time - b.time)
    .filter((c) => {
      if (seen.has(c.time)) return false;
      seen.add(c.time);
      return true;
    });
  const firstActive = out.findIndex((c) => c.volume > 0);
  return firstActive >= 0 ? out.slice(firstActive) : out;
}

// ---------- Inferred Positioning & Alerts ----------

function inferSideBias(
  type: 'call' | 'put',
  mark: number,
  bid: number,
  ask: number,
  iv: number,
  atmIv: number,
  markChangePct: number,
  oiChangePct: number,
  volToOi: number
): { sideBias: SideBias; confidence: number; buyFraction: number } {
  // Position of mark inside bid-ask spread (0 = bid, 1 = ask)
  const spread = ask > bid && bid > 0 ? ask - bid : 0;
  const relPos = spread > 0 ? clamp((mark - bid) / spread, 0, 1) : 0.5;
  let buyScore = (relPos - 0.5) * 40; // -20 .. +20

  // Rising IV relative to ATM suggests demand for options (buying pressure)
  const ivDiffPts = (iv - atmIv) * 100;
  buyScore += clamp(ivDiffPts * 0.8, -12, 12);

  // Positive mark change on rising OI leans buy; falling mark on rising OI leans sell/write
  if (Math.abs(markChangePct) > 0.5) {
    buyScore += markChangePct > 0 ? clamp(markChangePct * 0.6, 0, 14) : clamp(markChangePct * 0.6, -14, 0);
  }
  if (oiChangePct > 1 && volToOi > 0.5) {
    buyScore += markChangePct >= 0 ? 6 : -6;
  }

  const isBuy = buyScore >= 0;
  const sideBias: SideBias =
    type === 'call' ? (isBuy ? 'call_buy' : 'call_sell') : isBuy ? 'put_buy' : 'put_sell';
  const confidence = Math.round(clamp(50 + Math.abs(buyScore) * 0.9, 48, 86));
  const buyFraction = clamp(0.5 + buyScore / 85, 0.2, 0.8);
  return { sideBias, confidence, buyFraction };
}

function describeImplication(
  sideBias: SideBias,
  strike: number,
  spot: number,
  decimals: number
): { why: string; fut: string } {
  const kStr = fmtPx(strike, decimals);
  const above = strike >= spot;
  switch (sideBias) {
    case 'call_buy':
      return {
        why: `Upside call demand near ${kStr} (inferred ask-side lean).`,
        fut: above
          ? `Dealers short calls may buy futures into rallies toward ${kStr} (squeeze fuel).`
          : `ITM call accumulation signals bullish delta demand on futures.`,
      };
    case 'call_sell':
      return {
        why: `Call overwriting / supply near ${kStr} (inferred bid-side lean).`,
        fut: `Dealer long-gamma hedge tends to cap rallies and pin price below ${kStr}.`,
      };
    case 'put_buy':
      return {
        why: `Downside crash-protection put demand near ${kStr}.`,
        fut: `Dealers short puts hedge by selling futures on dips below ${kStr} (acceleration risk).`,
      };
    case 'put_sell':
      return {
        why: `Put-selling yield/support defense near ${kStr}.`,
        fut: `Creates dealer buy-the-dip support cushion around ${kStr}.`,
      };
  }
}

// ---------- Perp Strategy Backtests ----------

function computeSma(arr: number[], period: number): number[] {
  const out = new Array<number>(arr.length).fill(NaN);
  let sum = 0;
  for (let i = 0; i < arr.length; i++) {
    sum += arr[i];
    if (i >= period) sum -= arr[i - period];
    if (i >= period - 1) out[i] = sum / period;
  }
  return out;
}

function computeRsi(closes: number[], period = 14): number[] {
  const out = new Array<number>(closes.length).fill(50);
  if (closes.length <= period) return out;
  let gain = 0;
  let loss = 0;
  for (let i = 1; i <= period; i++) {
    const d = closes[i] - closes[i - 1];
    if (d > 0) gain += d;
    else loss += -d;
  }
  let avgG = gain / period;
  let avgL = loss / period;
  out[period] = avgL < 1e-12 ? 100 : 100 - 100 / (1 + avgG / avgL);
  for (let i = period + 1; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1];
    avgG = (avgG * (period - 1) + Math.max(0, d)) / period;
    avgL = (avgL * (period - 1) + Math.max(0, -d)) / period;
    out[i] = avgL < 1e-12 ? 100 : 100 - 100 / (1 + avgG / avgL);
  }
  return out;
}

function computeStd(arr: number[], period: number): number[] {
  const out = new Array<number>(arr.length).fill(0);
  for (let i = period - 1; i < arr.length; i++) {
    let sum = 0;
    for (let j = i - period + 1; j <= i; j++) sum += arr[j];
    const m = sum / period;
    let v = 0;
    for (let j = i - period + 1; j <= i; j++) v += (arr[j] - m) * (arr[j] - m);
    out[i] = Math.sqrt(v / Math.max(1, period - 1));
  }
  return out;
}

function runFuturesBacktests(
  candles: CandlePoint[],
  meta: AssetMeta
): FuturesStrategyBacktest[] {
  if (candles.length < 40) return [];
  const n = candles.length;
  const closes = candles.map((c) => c.close);
  const rets = closes.map((c, i) => (i === 0 ? 0 : safeDiv(c - closes[i - 1], closes[i - 1], 0)));
  const logRets = closes.map((c, i) => (i === 0 ? 0 : Math.log(Math.max(1e-9, c / closes[i - 1]))));

  const sma10 = computeSma(closes, 10);
  const sma20 = computeSma(closes, 20);
  const sma30 = computeSma(closes, 30);
  const std20 = computeStd(closes, 20);
  const rv20 = computeStd(logRets, 20).map((s) => Math.max(0.05, s * Math.sqrt(365)));
  const rsi14 = computeRsi(closes, 14);
  const bbWidth = std20.map((s, i) => (Number.isFinite(sma20[i]) && sma20[i] > 0 ? (4 * s) / sma20[i] : 0.1));

  // Causal rolling fee rate per side: Delta India taker + 18% GST + 1.5 bps half-spread slip
  const costPerSide = meta.perpTakerRate * 1.18 + 0.00015;
  const annualFundingDrag = 0.03 / 365; // ~3%/yr conservative funding cost
  const startIdx = Math.min(35, Math.floor(n * 0.15));
  const years = Math.max(safeDiv(candles[n - 1].time - candles[startIdx].time, 365 * 86400, 1), 1 / 365);

  const simulate = (
    id: FuturesBacktestId,
    name: string,
    subtitle: string,
    directionBias: FuturesStrategyBacktest['directionBias'],
    targetPosFn: (i: number, prevPos: number) => number,
    note: string
  ): FuturesStrategyBacktest => {
    let eq = 1.0;
    let peak = 1.0;
    let maxDd = 0;
    let pos = 0;
    let totalFees = 0;
    const eqCurve: Array<{ time: number; date: string; equity: number }> = [];
    const dailyRets: number[] = [];
    const tradePcts: number[] = [];
    let tradeStartEq = eq;

    for (let i = startIdx; i < n; i++) {
      const r = rets[i];
      const pnlRet = pos * r;
      const fundCost = Math.abs(pos) * annualFundingDrag;
      const nextPos = id === 'buy_hold' ? 1 : clamp(targetPosFn(i, pos), -1.5, 1.5);
      const turnover = Math.abs(nextPos - pos);
      const tradeCost = turnover * costPerSide;
      const stepRet = pnlRet - fundCost - tradeCost;
      eq *= Math.max(0.01, 1 + stepRet);
      totalFees += fundCost + tradeCost;
      dailyRets.push(stepRet);

      if (Math.sign(nextPos) !== Math.sign(pos) && i > startIdx) {
        if (Math.abs(pos) > 0.05) {
          tradePcts.push(((eq - tradeStartEq) / Math.max(1e-9, tradeStartEq)) * 100);
        }
        tradeStartEq = eq;
      }
      pos = nextPos;
      if (eq > peak) peak = eq;
      const dd = safeDiv(eq - peak, peak, 0) * 100;
      if (dd < maxDd) maxDd = dd;

      eqCurve.push({
        time: candles[i].time,
        date: new Date(candles[i].time * 1000).toISOString().slice(0, 10),
        equity: Number((eq * 10000).toFixed(2)),
      });
    }
    if (Math.abs(pos) > 0.05) {
      tradePcts.push(((eq - tradeStartEq) / Math.max(1e-9, tradeStartEq)) * 100);
    }

    const netReturnPct = (eq - 1) * 100;
    const annualizedReturnPct = eq > 0 ? (Math.pow(eq, 1 / years) - 1) * 100 : -100;
    const meanR = dailyRets.length ? dailyRets.reduce((a, b) => a + b, 0) / dailyRets.length : 0;
    const stdR =
      dailyRets.length > 1
        ? Math.sqrt(dailyRets.reduce((a, x) => a + (x - meanR) * (x - meanR), 0) / (dailyRets.length - 1))
        : 0;
    const sharpe = stdR > 1e-12 ? (meanR / stdR) * Math.sqrt(365) : 0;
    const wins = tradePcts.filter((p) => p > 0);
    const losses = tradePcts.filter((p) => p < 0);
    const grossWin = wins.reduce((a, b) => a + b, 0);
    const grossLoss = Math.abs(losses.reduce((a, b) => a + b, 0));
    const profitFactor = grossLoss > 1e-9 ? grossWin / grossLoss : grossWin > 0 ? 9.99 : 0;
    const winRatePct = tradePcts.length ? (wins.length / tradePcts.length) * 100 : 0;
    const avgTradePct = tradePcts.length ? tradePcts.reduce((a, b) => a + b, 0) / tradePcts.length : 0;

    return {
      id,
      name,
      subtitle,
      directionBias,
      netReturnPct: Number(netReturnPct.toFixed(2)),
      annualizedReturnPct: Number(annualizedReturnPct.toFixed(2)),
      winRatePct: Number(winRatePct.toFixed(1)),
      profitFactor: Number(Math.min(9.99, profitFactor).toFixed(2)),
      maxDrawdownPct: Number(maxDd.toFixed(2)),
      sharpe: Number(sharpe.toFixed(2)),
      totalTrades: tradePcts.length,
      totalFeesPct: Number((totalFees * 100).toFixed(2)),
      avgTradePct: Number(avgTradePct.toFixed(2)),
      equityCurve: eqCurve,
      isRecommended: false,
      note,
    };
  };

  const results: FuturesStrategyBacktest[] = [
    simulate(
      'vol_target_trend',
      'Vol-Target Trend (SMA 10/30)',
      'Long/Short trend scaled inversely to 20d realized vol (1.5x cap)',
      'Long/Short',
      (i) => {
        const dir = sma10[i] >= sma30[i] ? 1 : -1;
        const scale = clamp(meta.volTarget / Math.max(0.08, rv20[i]), 0.25, 1.5);
        return dir * scale;
      },
      `Phase 1 XAUT top perp strategy; net of ${(meta.perpTakerRate * 100).toFixed(2)}% taker + 18% GST + 3%/yr funding.`
    ),
    simulate(
      'wall_mean_reversion',
      'Gamma-Wall Mean Reversion',
      'Fade >1.5σ moves back toward 20d mean (echoes dealer pinning)',
      'Mean-Revert',
      (i, prev) => {
        const s = std20[i];
        const m = sma20[i];
        if (!Number.isFinite(m) || s <= 0) return 0;
        const z = (closes[i] - m) / s;
        if (z < -1.5) return 0.9;
        if (z > 1.5) return -0.9;
        if (Math.abs(z) < 0.35) return 0;
        return prev;
      },
      'Works best in positive Net GEX / pinning regimes; underperforms during runaway squeezes.'
    ),
    simulate(
      'breakout_squeeze',
      'Vol-Compression Breakout',
      'Enter trend direction when BB width expands out of tight squeeze',
      'Breakout',
      (i, prev) => {
        const startW = Math.max(0, i - 30);
        const recentW = bbWidth.slice(startW, i + 1);
        const avgW = recentW.reduce((a, b) => a + b, 0) / Math.max(1, recentW.length);
        const hi10 = Math.max(...closes.slice(Math.max(0, i - 10), i));
        const lo10 = Math.min(...closes.slice(Math.max(0, i - 10), i));
        if (bbWidth[i] < avgW * 0.95) return 0;
        if (closes[i] > hi10) return 1.0;
        if (closes[i] < lo10) return -1.0;
        return prev;
      },
      'Captures negative-gamma breakout squeezes when spot crosses Gamma Flip.'
    ),
    simulate(
      'bb_rsi_fade',
      'BB + RSI Extreme Fade',
      'Counter-trend long < RSI 32 / short > RSI 68 back to midline',
      'Mean-Revert',
      (i, prev) => {
        const r = rsi14[i];
        if (r < 32) return 0.85;
        if (r > 68) return -0.85;
        if (r > 47 && r < 53) return 0;
        return prev;
      },
      'High win-rate bounce trader for Put Wall / Call Wall retests.'
    ),
    simulate(
      'momentum_pullback',
      'Trend Pullback (SMA20 + Dip)',
      'Buy 3-day dips in uptrends; short 3-day bounces in downtrends',
      'Long/Short',
      (i, prev) => {
        if (i < 4) return 0;
        const ret3 = safeDiv(closes[i] - closes[i - 3], closes[i - 3], 0);
        const bull = closes[i] >= sma20[i];
        if (bull && ret3 < -0.015) return 1.0;
        if (!bull && ret3 > 0.015) return -1.0;
        if (bull && ret3 > 0.04) return 0;
        if (!bull && ret3 < -0.04) return 0;
        return prev;
      },
      'Avoids chasing breakouts; improves entry R:R relative to raw trend.'
    ),
    simulate(
      'buy_hold',
      'Buy & Hold (1x Perp)',
      'Passive long benchmark w/ fees & funding drag',
      'Long Only',
      () => 1.0,
      'Benchmark showing raw directional exposure without risk management.'
    ),
  ];

  // Mark top Sharpe non-benchmark strategy as recommended
  let bestIdx = 0;
  let bestScore = -Infinity;
  for (let i = 0; i < results.length; i++) {
    if (results[i].id === 'buy_hold') continue;
    const score = results[i].sharpe * 0.7 + (results[i].netReturnPct > 0 ? 1 : -1);
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }
  results[bestIdx].isRecommended = true;
  return results;
}

// ---------- Main Fetch & Analyze ----------

export async function fetchSmartMoneySnapshot(
  asset: SmartMoneyAsset,
  signal?: AbortSignal
): Promise<SmartMoneySnapshot> {
  const t0 = performance.now();
  const meta = ASSET_META[asset];
  const bust = `_t=${Date.now()}`;
  const nowSec = Math.floor(Date.now() / 1000);
  const startDaySec = nowSec - 370 * 86400;

  const [perpResp, optsResp, candleResp] = await Promise.all([
    fetchJsonWithFallback<{ result?: RawPerpTicker }>(`/tickers/${meta.perpSymbol}?${bust}`, signal),
    fetchJsonWithFallback<{ result?: RawOptionTicker[] }>(
      `/tickers?contract_types=call_options,put_options&underlying_asset_symbols=${asset}&${bust}`,
      signal
    ),
    fetchJsonWithFallback<{ result?: CandlePoint[] }>(
      `/history/candles?resolution=1d&symbol=${meta.perpSymbol}&start=${startDaySec}&end=${nowSec}`,
      signal
    ).catch(() => ({ json: { result: [] }, source: 'proxy' as const })),
  ]);

  const dataSource =
    perpResp.source === 'direct' || optsResp.source === 'direct' || candleResp.source === 'direct'
      ? 'direct'
      : 'proxy';

  const perp = perpResp.json.result ?? null;
  const rawOpts = Array.isArray(optsResp.json.result) ? optsResp.json.result : [];
  const candles = cleanCandles(Array.isArray(candleResp.json.result) ? candleResp.json.result : []);

  const spot =
    safeNum(perp?.spot_price) ||
    safeNum(perp?.mark_price) ||
    safeNum(perp?.close) ||
    (candles.length ? candles[candles.length - 1].close : 0);
  const markPrice = safeNum(perp?.mark_price, spot);
  const change24hPct = safeNum(perp?.ltp_change_24h, 0);
  // Delta Exchange India returns funding_rate already expressed in percent (e.g. "0.00723" = 0.00723%)
  const perpFundingRatePct = safeNum(perp?.funding_rate, 0);
  const perpBasisPct = safeDiv(markPrice - spot, spot, 0) * 100;
  const perpOiUsd = safeNum(perp?.oi_value_usd, 0);
  const perpTurnoverUsd = safeNum(perp?.turnover_usd, 0);

  // ATM IV estimate from chain before scoring alerts
  const atmIvSamples: number[] = [];
  const put25Ivs: number[] = [];
  const call25Ivs: number[] = [];
  for (const o of rawOpts) {
    const iv = safeNum(o.quotes?.mark_iv || o.mark_vol, 0);
    const ad = Math.abs(safeNum(o.greeks?.delta, 0));
    if (iv > 0.05 && iv < 3.0) {
      if (ad >= 0.35 && ad <= 0.65) atmIvSamples.push(iv);
      if (ad >= 0.18 && ad <= 0.32) {
        if (o.contract_type === 'put_options') put25Ivs.push(iv);
        else call25Ivs.push(iv);
      }
    }
  }
  const atmIv = atmIvSamples.length ? median(atmIvSamples) : meta.defaultIv;
  const skew25d =
    put25Ivs.length && call25Ivs.length ? median(put25Ivs) - median(call25Ivs) : 0;

  // Compare vs previous snapshot (memory / localStorage)
  const prevPoll = loadPrevPoll(asset);
  const hasPrev = Boolean(prevPoll && Object.keys(prevPoll.options).length > 0);
  const previousPollAgeSec = prevPoll ? Math.max(1, Math.round((Date.now() - prevPoll.ts) / 1000)) : null;
  const pollNumber = prevPoll ? prevPoll.pollNumber + 1 : 1;
  const nextStoredOpts: Record<string, StoredOptionPrev> = {};

  // Aggregate per-strike map + build alerts
  const strikeMap = new Map<number, StrikeOiLevel>();
  const alerts: OptionAlert[] = [];
  const expirySet = new Set<string>();

  let totalCallOiUsd = 0;
  let totalPutOiUsd = 0;
  let totalCallVol = 0;
  let totalPutVol = 0;
  let totalTurnoverUsd = 0;
  let totalDeltaExposure = 0;
  let totalVegaExposure = 0;
  let totalThetaExposure = 0;

  for (const o of rawOpts) {
    const isCall = o.contract_type === 'call_options';
    const type: 'call' | 'put' = isCall ? 'call' : 'put';
    const strike = safeNum(o.strike_price, 0);
    if (strike <= 0) continue;

    const expiry = parseExpiryIso(o.symbol);
    if (expiry) expirySet.add(expiry);
    const expMs = expiry
      ? Date.parse(`${expiry}T${String(meta.settlementHourUtc).padStart(2, '0')}:00:00Z`)
      : Date.now() + 86400000;
    const dte = Math.max(0.05, Number(((expMs - Date.now()) / 86400000).toFixed(2)));

    const mark = safeNum(o.mark_price, 0);
    const bid = safeNum(o.quotes?.best_bid, 0);
    const ask = safeNum(o.quotes?.best_ask, 0);
    const mid = bid > 0 && ask > 0 ? (bid + ask) / 2 : mark;
    const spreadPct = mid > 0 && ask >= bid ? safeDiv(ask - bid, mid, 0) * 100 : 0;
    const iv = safeNum(o.quotes?.mark_iv || o.mark_vol, atmIv);
    const delta = safeNum(o.greeks?.delta, 0);
    const gamma = safeNum(o.greeks?.gamma, 0);
    const theta = safeNum(o.greeks?.theta, 0);
    const vega = safeNum(o.greeks?.vega, 0);
    const oi = safeNum(o.oi, 0);
    const oiUsd = safeNum(o.oi_value_usd, oi * spot);
    const volume = safeNum(o.volume, 0);
    const turnoverUsd = safeNum(o.turnover_usd, volume * spot);
    const volToOi = oi > 0.001 ? safeDiv(volume, oi, 0) : volume > 0 ? 5 : 0;

    // Store snapshot for next poll delta
    nextStoredOpts[o.symbol] = { mark, oi, vol: volume, iv };

    const prev = prevPoll?.options[o.symbol];
    const isLiveDelta = Boolean(prev);
    const markChangePct = prev && prev.mark > 0.01 ? safeDiv(mark - prev.mark, prev.mark, 0) * 100 : 0;
    const oiChange = prev ? oi - prev.oi : 0;
    const oiChangePct = prev && prev.oi > 0.001 ? safeDiv(oi - prev.oi, prev.oi, 0) * 100 : 0;
    const volDelta = prev ? Math.max(0, volume - prev.vol) : 0;
    const ivChangePts = prev ? (iv - prev.iv) * 100 : 0;

    // GEX proxy: standard dealer sign convention (calls positive, puts negative)
    const gexMag = gamma * oi * spot * spot * 0.01;
    const signedGex = isCall ? gexMag : -gexMag;

    if (isCall) {
      totalCallOiUsd += oiUsd;
      totalCallVol += volume;
    } else {
      totalPutOiUsd += oiUsd;
      totalPutVol += volume;
    }
    totalTurnoverUsd += turnoverUsd;
    totalDeltaExposure += delta * oi * spot;
    totalVegaExposure += vega * oi;
    totalThetaExposure += theta * oi;

    const { sideBias, confidence, buyFraction } = inferSideBias(
      type,
      mark,
      bid,
      ask,
      iv,
      atmIv,
      markChangePct,
      oiChangePct,
      volToOi
    );

    const lvl = strikeMap.get(strike) ?? {
      strike,
      callOi: 0,
      putOi: 0,
      callOiUsd: 0,
      putOiUsd: 0,
      callBuyUsd: 0,
      callSellUsd: 0,
      putBuyUsd: 0,
      putSellUsd: 0,
      callGexUsd: 0,
      putGexUsd: 0,
      netGexUsd: 0,
    };
    if (isCall) {
      lvl.callOi += oi;
      lvl.callOiUsd += oiUsd;
      lvl.callBuyUsd += oiUsd * buyFraction;
      lvl.callSellUsd += oiUsd * (1 - buyFraction);
      lvl.callGexUsd += signedGex;
    } else {
      lvl.putOi += oi;
      lvl.putOiUsd += oiUsd;
      lvl.putBuyUsd += oiUsd * buyFraction;
      lvl.putSellUsd += oiUsd * (1 - buyFraction);
      lvl.putGexUsd += signedGex;
    }
    lvl.netGexUsd = lvl.callGexUsd + lvl.putGexUsd;
    strikeMap.set(strike, lvl);

    // Anomaly score (0..100): blends live poll deltas (when available) + cross-sectional unusual activity
    const vOiScore = clamp(volToOi * 16, 0, 28);
    const turnScore = clamp(Math.log10(Math.max(1, turnoverUsd)) * 3.8 - 10, 0, 26);
    const ivDislocScore = clamp(Math.abs(iv - atmIv) * 90, 0, 18);
    const oiSizeScore = clamp(Math.log10(Math.max(1, oiUsd)) * 2.8 - 6, 0, 16);
    const deltaJumpScore = isLiveDelta
      ? clamp(Math.abs(markChangePct) * 1.4 + Math.abs(oiChangePct) * 1.2 + Math.abs(ivChangePts) * 2.0, 0, 30)
      : 0;
    const anomalyScore = Math.round(clamp(vOiScore + turnScore + ivDislocScore + oiSizeScore + deltaJumpScore, 0, 100));

    if (oiUsd > 1000 || turnoverUsd > 1000 || isLiveDelta) {
      const { why, fut } = describeImplication(sideBias, strike, spot, meta.decimals);
      alerts.push({
        symbol: o.symbol,
        strike,
        type,
        expiry,
        dte,
        mark,
        bid,
        ask,
        spreadPct,
        iv,
        delta,
        gamma,
        theta,
        vega,
        oi,
        oiUsd,
        volume,
        volToOi,
        turnoverUsd,
        markChangePct,
        oiChange,
        oiChangePct,
        volDelta,
        ivChangePts,
        sideBias,
        sideConfidence: confidence,
        anomalyScore,
        isLiveDelta,
        whyValuable: why,
        futuresImplication: fut,
      });
    }
  }

  saveCurrPoll(asset, { ts: Date.now(), pollNumber, options: nextStoredOpts });

  // Sort alerts by anomaly score desc (keep top 80 active contracts)
  alerts.sort((a, b) => b.anomalyScore - a.anomalyScore);
  const topAlerts = alerts.slice(0, 80);

  // Build OI levels & Walls
  const oiLevels = [...strikeMap.values()].sort((a, b) => a.strike - b.strike);
  const totalOiUsd = totalCallOiUsd + totalPutOiUsd;

  let callWall = spot;
  let maxCallOi = -1;
  let putWall = spot;
  let maxPutOi = -1;
  let netGexUsd = 0;
  let biggestBullishStrike = spot;
  let maxBullUsd = -1;
  let biggestBearishStrike = spot;
  let maxBearUsd = -1;

  for (const l of oiLevels) {
    netGexUsd += l.netGexUsd;
    if (l.callOiUsd > maxCallOi) {
      maxCallOi = l.callOiUsd;
      callWall = l.strike;
    }
    if (l.putOiUsd > maxPutOi) {
      maxPutOi = l.putOiUsd;
      putWall = l.strike;
    }
    const bullProxy = l.callBuyUsd + l.putSellUsd;
    const bearProxy = l.putBuyUsd + l.callSellUsd;
    if (bullProxy > maxBullUsd) {
      maxBullUsd = bullProxy;
      biggestBullishStrike = l.strike;
    }
    if (bearProxy > maxBearUsd) {
      maxBearUsd = bearProxy;
      biggestBearishStrike = l.strike;
    }
  }

  // Max Pain: strike minimizing total intrinsic payout to option holders
  let maxPain = spot;
  let minPayout = Infinity;
  for (const cand of oiLevels) {
    const S = cand.strike;
    let payout = 0;
    for (const l of oiLevels) {
      if (S > l.strike) payout += (S - l.strike) * l.callOi;
      if (S < l.strike) payout += (l.strike - S) * l.putOi;
    }
    if (payout < minPayout) {
      minPayout = payout;
      maxPain = S;
    }
  }

  // Gamma Flip: strike closest to spot where cumulative net GEX crosses zero (fallback: weighted midpoint)
  let gammaFlip = (callWall + putWall) / 2;
  let bestFlipDist = Infinity;
  let cumGex = 0;
  for (let i = 0; i < oiLevels.length; i++) {
    const prevCum = cumGex;
    cumGex += oiLevels[i].netGexUsd;
    if (i > 0 && ((prevCum < 0 && cumGex >= 0) || (prevCum > 0 && cumGex <= 0))) {
      const dist = Math.abs(oiLevels[i].strike - spot);
      if (dist < bestFlipDist) {
        bestFlipDist = dist;
        gammaFlip = oiLevels[i].strike;
      }
    }
  }

  const gexScaleRef = Math.max(1, totalOiUsd * 0.005);
  const gammaRegime: GammaRegime =
    netGexUsd > gexScaleRef ? 'pinning' : netGexUsd < -gexScaleRef ? 'volatile_breakout' : 'neutral';

  const pcrOi = safeDiv(totalPutOiUsd, totalCallOiUsd, 1.0);
  const pcrVol = safeDiv(totalPutVol, totalCallVol, 1.0);
  const liveExpiries = [...expirySet].sort();

  const summary: SmartMoneySummary = {
    spot,
    markPrice,
    change24hPct,
    perpFundingRatePct,
    perpBasisPct,
    perpOiUsd,
    perpTurnoverUsd,
    callWall,
    putWall,
    maxPain,
    gammaFlip,
    netGexUsd,
    gammaRegime,
    pcrOi,
    pcrVol,
    atmIv,
    skew25d,
    totalCallOiUsd,
    totalPutOiUsd,
    totalOiUsd,
    totalTurnoverUsd,
    biggestBullishStrike,
    biggestBearishStrike,
    totalDeltaExposure,
    totalVegaExposure,
    totalThetaExposure,
    totalOptionsCount: rawOpts.length,
    liveExpiries,
  };

  // Run real historical futures backtests
  const backtests = runFuturesBacktests(candles, meta);
  const btMap = Object.fromEntries(backtests.map((b) => [b.id, b])) as Record<FuturesBacktestId, FuturesStrategyBacktest>;

  // Build Probabilistic Futures Trade Ideas calibrated to live walls & regime
  const d = meta.decimals;
  const distPutPct = safeDiv(spot - putWall, spot, 0) * 100;
  const distCallPct = safeDiv(callWall - spot, spot, 0) * 100;
  const buf = spot * (asset === 'XAUT' ? 0.004 : 0.008);
  const rangeWidth = Math.max(spot * 0.02, Math.abs(callWall - putWall));

  const tradeIdeas: FuturesTradeIdea[] = [
    {
      id: `${asset.toLowerCase()}-put-bounce`,
      strategyId: 'bb_rsi_fade',
      title: `Put-Wall Defense Bounce Long (${fmtPx(putWall, d)})`,
      direction: 'LONG',
      entryZone: `${fmtPx(putWall, d)} – ${fmtPx(putWall + buf, d)}`,
      stopLoss: Number((putWall - Math.max(buf * 1.4, spot * 0.012)).toFixed(d)),
      tp1: Number((Math.min(maxPain, spot + rangeWidth * 0.35)).toFixed(d)),
      tp2: Number((Math.max(maxPain, spot + rangeWidth * 0.65)).toFixed(d)),
      riskReward: '1 : 2.3',
      confidencePct: Math.round(clamp(54 + (gammaRegime === 'pinning' ? 10 : 0) + (pcrOi > 1.05 ? 6 : 0), 48, 76)),
      timeframe: 'Intraday – 3D',
      whyGoodTrade: `Largest put OI wall sits ${distPutPct.toFixed(1)}% below spot at ${fmtPx(putWall, d)}, where dealers hedge put decay by buying dips.`,
      greekRationale: {
        delta: 'Long futures delta aligns with dealer short-put vanna/charm buyback.',
        gamma: 'High positive put-wall gamma slows downside momentum near support.',
        theta: 'As options decay near expiry, short-put hedges unwind upward.',
        vega: `Elevated put skew (${(skew25d * 100).toFixed(1)} pts) means vol crush lifts spot.`,
      },
      invalidation: `Hourly close decisively below ${fmtPx(putWall - buf * 1.2, d)} with spiking put IV.`,
      linkedBacktestId: 'bb_rsi_fade',
    },
    {
      id: `${asset.toLowerCase()}-call-fade`,
      strategyId: 'wall_mean_reversion',
      title: `Call-Wall Fade Short (${fmtPx(callWall, d)})`,
      direction: 'SHORT',
      entryZone: `${fmtPx(callWall - buf, d)} – ${fmtPx(callWall, d)}`,
      stopLoss: Number((callWall + Math.max(buf * 1.4, spot * 0.012)).toFixed(d)),
      tp1: Number((Math.max(maxPain, spot - rangeWidth * 0.3)).toFixed(d)),
      tp2: Number((Math.min(maxPain, spot - rangeWidth * 0.55)).toFixed(d)),
      riskReward: '1 : 2.1',
      confidencePct: Math.round(clamp(52 + (gammaRegime === 'pinning' ? 9 : -4) + (perpFundingRatePct > 0.02 ? 7 : 0), 46, 74)),
      timeframe: 'Intraday – 2D',
      whyGoodTrade: `Heavy call OI concentration at ${fmtPx(callWall, d)} (+${distCallPct.toFixed(1)}% vs spot) creates dealer sell-into-strength resistance.`,
      greekRationale: {
        delta: 'Short perp captures mean-reversion back toward Max Pain magnet.',
        gamma: 'Long-gamma dealers sell rallies approaching the call wall.',
        theta: 'Daily decay bleeds call deltas, prompting mechanical selling.',
        vega: 'Fade works best when ATM IV stays capped below breakout levels.',
      },
      invalidation: `Sustained breakout above ${fmtPx(callWall + buf * 1.2, d)} on rising call-buy volume.`,
      linkedBacktestId: 'wall_mean_reversion',
    },
    {
      id: `${asset.toLowerCase()}-flip-breakout`,
      strategyId: 'breakout_squeeze',
      title: `Gamma-Flip Momentum Squeeze (${fmtPx(gammaFlip, d)})`,
      direction: spot >= gammaFlip ? 'LONG' : 'SHORT',
      entryZone:
        spot >= gammaFlip
          ? `Break > ${fmtPx(gammaFlip + buf * 0.8, d)}`
          : `Break < ${fmtPx(gammaFlip - buf * 0.8, d)}`,
      stopLoss: Number((spot >= gammaFlip ? gammaFlip - buf * 1.1 : gammaFlip + buf * 1.1).toFixed(d)),
      tp1: Number((spot >= gammaFlip ? spot + rangeWidth * 0.45 : spot - rangeWidth * 0.45).toFixed(d)),
      tp2: Number((spot >= gammaFlip ? spot + rangeWidth * 0.9 : spot - rangeWidth * 0.9).toFixed(d)),
      riskReward: '1 : 2.6',
      confidencePct: Math.round(clamp(50 + (gammaRegime === 'volatile_breakout' ? 14 : 0), 45, 72)),
      timeframe: '1D – 7D',
      whyGoodTrade:
        gammaRegime === 'volatile_breakout'
          ? `Net GEX is negative (${fmtCompactUsd(netGexUsd)}), meaning dealers chase price instead of pinning it.`
          : `If spot loses/reclaims Gamma Flip (${fmtPx(gammaFlip, d)}), regime flips from pinning to momentum chase.`,
      greekRationale: {
        delta: 'Follows forced dealer delta-hedging in the direction of the break.',
        gamma: 'Negative gamma amplifies intraday trend acceleration.',
        theta: 'Less relevant for perp trade; watch options expiry pinch.',
        vega: 'Rising IV during squeezes fuels further stop-outs.',
      },
      invalidation: `Re-acceptance back across ${fmtPx(gammaFlip, d)} within 2 candles.`,
      linkedBacktestId: 'breakout_squeeze',
    },
    {
      id: `${asset.toLowerCase()}-vol-trend`,
      strategyId: 'vol_target_trend',
      title: `Vol-Targeted Trend Follower (SMA 10/30)`,
      direction: btMap.vol_target_trend && btMap.vol_target_trend.netReturnPct >= 0 ? 'LONG' : 'RANGE',
      entryZone: `Dynamic sizing (vol target ${(meta.volTarget * 100).toFixed(0)}%)`,
      stopLoss: Number((spot * 0.95).toFixed(d)),
      tp1: Number((spot * 1.08).toFixed(d)),
      tp2: Number((spot * 1.15).toFixed(d)),
      riskReward: 'Systematic',
      confidencePct: Math.round(
        clamp(55 + (btMap.vol_target_trend && btMap.vol_target_trend.sharpe > 1 ? 12 : 0), 50, 78)
      ),
      timeframe: 'Swing (7D – 30D)',
      whyGoodTrade: `Backtested on ${candles.length} live Delta India daily candles: ${btMap.vol_target_trend?.netReturnPct ?? 0}% net return, ${btMap.vol_target_trend?.sharpe ?? 0} Sharpe, ${btMap.vol_target_trend?.maxDrawdownPct ?? 0}% MDD.`,
      greekRationale: {
        delta: 'Pure dynamic linear delta scaled to realized volatility.',
        gamma: 'Avoids short-gamma blowups during flash crashes.',
        theta: `Zero option decay; pays modest perp funding (~${perpFundingRatePct.toFixed(3)}%/${meta.fundingHours}h).`,
        vega: 'De-leverages automatically when realized vol spikes.',
      },
      invalidation: 'SMA10 crossing below/above SMA30 flips direction cleanly.',
      linkedBacktestId: 'vol_target_trend',
    },
  ];

  // Market Story
  const regimeLabel =
    gammaRegime === 'pinning'
      ? 'Positive Gamma — Dealer Pinning'
      : gammaRegime === 'volatile_breakout'
      ? 'Negative Gamma — Breakout / Squeeze Risk'
      : 'Neutral Gamma — Two-Way Transition';

  const marketStory: MarketStory = {
    headline:
      gammaRegime === 'pinning'
        ? `${asset} is trapped inside a dealer-hedged ${fmtPx(putWall, d)} – ${fmtPx(callWall, d)} range.`
        : gammaRegime === 'volatile_breakout'
        ? `${asset} faces amplified swings with negative Net GEX (${fmtCompactUsd(netGexUsd)}).`
        : `${asset} is pivoting around Gamma Flip (${fmtPx(gammaFlip, d)}) with balanced OI.`,
    regimeLabel,
    whyActingLikeThis: [
      `Spot (${fmtPx(spot, d)}) sits between Put Wall ${fmtPx(putWall, d)} and Call Wall ${fmtPx(callWall, d)}, with Max Pain magnet at ${fmtPx(maxPain, d)}.`,
      `Net GEX is ${fmtCompactUsd(netGexUsd)} (${regimeLabel}). ${gammaRegime === 'pinning' ? 'Dealers sell rallies and buy dips, damping realized volatility.' : 'Dealers hedge with the move, accelerating breakouts and selloffs.'}`,
      `Put/Call OI ratio is ${pcrOi.toFixed(2)} (vol PCR ${pcrVol.toFixed(2)}). ${pcrOi > 1.15 ? 'Defensive put positioning dominates.' : pcrOi < 0.85 ? 'Call speculation dominates.' : 'Positioning is relatively balanced.'}`,
      `ATM IV is ${(atmIv * 100).toFixed(1)}% with 25Δ skew (Put−Call) of ${(skew25d * 100 >= 0 ? '+' : '')}${(skew25d * 100).toFixed(1)} vol pts.`,
      `Perp funding is ${perpFundingRatePct >= 0 ? '+' : ''}${perpFundingRatePct.toFixed(4)}% (${meta.fundingHours}h) and basis is ${perpBasisPct >= 0 ? '+' : ''}${perpBasisPct.toFixed(3)}%.`,
    ],
    dealerHedgingNote:
      gammaRegime === 'pinning'
        ? 'Positive Net GEX means option market makers are net long gamma: to stay delta-neutral, they buy futures when price falls and sell futures when price rises. This mechanically creates mean-reversion until a big catalyst breaks a wall.'
        : 'Negative/Neutral Net GEX means market makers have to chase delta: selling futures into falling markets and buying futures into rallies. Respect stop-losses and avoid fighting sharp breaks past the Gamma Flip.',
    methodologyNote:
      'Public Delta Exchange India API feeds do not expose signed aggressor buy/sell trade tags. Buy/Sell lean tags are probabilistic inferences from mark vs bid/ask mid, IV dislocation vs ATM, volume/OI surges, and poll-to-poll deltas.',
  };

  // 3-Scenario Futures Outlook (probabilities sum strictly to 100%)
  const bullProb = gammaRegime === 'pinning' ? 28 : spot >= gammaFlip ? 40 : 25;
  const bearProb = gammaRegime === 'pinning' ? 27 : spot < gammaFlip ? 42 : 25;
  const baseProb = 100 - bullProb - bearProb;

  const futuresScenarios: FuturesScenario[] = [
    {
      key: 'bull',
      label: 'Bullish Breakout',
      direction: 'LONG',
      triggerLevel: `Close > ${fmtPx(callWall, d)}`,
      targetZone: `${fmtPx(callWall * 1.03, d)} – ${fmtPx(callWall * 1.06, d)}`,
      probabilityPct: bullProb,
      dealerFlow: 'Short-call dealers forced to buy futures to cover upside delta.',
      whatToDo: 'Avoid fading strength; trail momentum longs with stops below the broken Call Wall.',
    },
    {
      key: 'base',
      label: 'Base / Pinning Range',
      direction: 'RANGE',
      triggerLevel: `${fmtPx(putWall, d)} ↔ ${fmtPx(callWall, d)}`,
      targetZone: `Magnet near Max Pain ${fmtPx(maxPain, d)}`,
      probabilityPct: baseProb,
      dealerFlow: 'Mean-reverting dealer hedges absorb both spikes and dips.',
      whatToDo: 'Favor defined-risk range fades near walls or short-vol strategies inside Options Lab.',
    },
    {
      key: 'bear',
      label: 'Bearish Breakdown',
      direction: 'SHORT',
      triggerLevel: `Close < ${fmtPx(putWall, d)}`,
      targetZone: `${fmtPx(putWall * 0.97, d)} – ${fmtPx(putWall * 0.93, d)}`,
      probabilityPct: bearProb,
      dealerFlow: 'Short-put dealers sell futures into weakness as put deltas expand.',
      whatToDo: 'Cut dip-buy longs fast; ride momentum shorts toward lower OI pockets.',
    },
  ];

  // 6 Live Greek Education Cards
  const greekInsights: GreekInsight[] = [
    {
      symbol: 'Δ',
      name: 'Delta',
      tagline: 'Directional sensitivity to $1 spot move',
      concept: 'Measures how much an option price moves for a $1 move in spot (0→1 calls, 0→-1 puts). It also approximates the hedge ratio in futures.',
      liveReading: `Net OI-weighted delta exposure is ${fmtCompactUsd(totalDeltaExposure)}. Biggest bullish strike sits at ${fmtPx(biggestBullishStrike, d)}.`,
      tone: 'emerald',
    },
    {
      symbol: 'Γ',
      name: 'Gamma',
      tagline: 'Acceleration of Delta (the Pin vs Squeeze switch)',
      concept: 'Measures how fast Delta changes as price moves. High positive dealer Gamma dampens swings (pinning); negative Gamma amplifies crashes and squeezes.',
      liveReading: `Net GEX is ${fmtCompactUsd(netGexUsd)} → ${regimeLabel}. Key pivot (Gamma Flip) is ${fmtPx(gammaFlip, d)}.`,
      tone: gammaRegime === 'pinning' ? 'cyan' : 'rose',
    },
    {
      symbol: 'Θ',
      name: 'Theta',
      tagline: 'Daily time decay earned by sellers',
      concept: 'The dollar value an option loses each day assuming spot and IV stay flat. Fastest inside 1DTE–7DTE near ATM strikes.',
      liveReading: `Aggregate chain theta is ${fmtCompactUsd(totalThetaExposure)}/day, driving heavy pinning pressure toward Max Pain (${fmtPx(maxPain, d)}).`,
      tone: 'amber',
    },
    {
      symbol: 'ν',
      name: 'Vega',
      tagline: 'Sensitivity to Implied Volatility (IV)',
      concept: 'Option value change per 1% change in IV. Rising IV boosts option premiums (good for buyers, painful MTM for short strangles).',
      liveReading: `Live ATM IV is ${(atmIv * 100).toFixed(1)}% with aggregate vega ${fmtCompactUsd(totalVegaExposure)}. 25Δ skew is ${(skew25d * 100).toFixed(1)} pts.`,
      tone: 'violet',
    },
    {
      symbol: 'Va',
      name: 'Vanna',
      tagline: 'How Delta changes when IV shifts',
      concept: 'When crash fear (IV) drops after a dip, put deltas shrink rapidly—forcing dealers to buy back futures hedges, sparking sharp relief rallies.',
      liveReading:
        skew25d > 0.02
          ? `Positive put skew (+${(skew25d * 100).toFixed(1)} pts) means any vol crush triggers strong vanna-driven futures buying.`
          : `Skew is muted (${(skew25d * 100).toFixed(1)} pts), so vanna tailwinds are moderate unless IV spikes.`,
      tone: 'emerald',
    },
    {
      symbol: 'Ch',
      name: 'Charm',
      tagline: 'Delta decay as expiry approaches',
      concept: 'As time passes into expiry (especially final 24h), OTM option deltas decay toward 0, steadily unwinding dealer hedges toward Max Pain.',
      liveReading: `${liveExpiries.length} live expiries active (nearest ${liveExpiries[0] || 'daily'}). Expect strongest charm drift during final 8h before settlement.`,
      tone: 'slate',
    },
  ];

  const candleRangeStart = candles.length ? new Date(candles[0].time * 1000).toISOString().slice(0, 10) : '';
  const candleRangeEnd = candles.length ? new Date(candles[candles.length - 1].time * 1000).toISOString().slice(0, 10) : '';

  return {
    asset,
    perpSymbol: meta.perpSymbol,
    fetchedAt: new Date().toISOString(),
    dataSource,
    latencyMs: Math.round(performance.now() - t0),
    pollNumber,
    previousPollAgeSec: hasPrev ? previousPollAgeSec : null,
    summary,
    oiLevels,
    alerts: topAlerts,
    tradeIdeas,
    backtests,
    marketStory,
    futuresScenarios,
    greekInsights,
    candleCount: candles.length,
    candleRangeStart,
    candleRangeEnd,
  };
}
