/**
 * Fast, zero-look-ahead TypeScript options backtest engine for Delta Exchange India.
 * Implements ALL 27 strategies from `optionsStrategyCatalog.ts` with:
 * - Exact Delta India fee & 3.5% premium cap + optional 18% GST
 * - Live option chain spread calibration & toggleable slippage multiplier
 * - Linear `qtyContracts` scaling (integer contract lots * contract_value)
 * - Date/day filtering, expiry DTE selection, IV/RV regime filter, weekday filter, stop-loss multiple
 * - Full intracycle mark-to-market drawdown accounting
 */

import type { CandlePoint } from '../types';
import {
  ALL_STRATEGY_IDS,
  STRATEGY_BY_ID,
  type StrategyId,
} from './optionsStrategyCatalog';
import type { LiveOptionsSnapshot } from './optionsLabData';

export type FeeTier = 0.0001 | 0.0003; // 0.01% live API or 0.03% standard published tier
export type ExpiryDte = 1 | 2 | 3 | 7 | 14 | 30;
export type DaysFilter = 7 | 14 | 30 | 60 | 90 | 180 | 365 | 'all';

export interface BacktestParams {
  strategyId: StrategyId;
  expiryDte: ExpiryDte;
  qtyContracts: number; // integer lots >= 1
  initialCapitalUsd: number;
  feeTier: FeeTier; // 0.0001 or 0.0003
  includeGst: boolean; // 18% GST on fees
  slippageMultiplier: number; // 0..3
  daysFilter: DaysFilter;
  startDate?: string; // optional YYYY-MM-DD override
  endDate?: string; // optional YYYY-MM-DD override
  vrpMultiplier?: number; // default calibrated by asset (BTC 1.12, ETH 1.12, XAUT 1.08)
  minIvRvFilter?: number; // optional gate: only enter if iv/rv >= minIvRvFilter
  weekdayFilter?: number[]; // optional allowed JS UTC weekdays (0=Sun..6=Sat)
  maxLossStopMultiple?: number | null; // optional SL multiple of net credit (null = strategy default)
}

export interface EquityPoint {
  time: number; // unix seconds
  date: string; // YYYY-MM-DD HH:mm
  spot: number;
  netEquity: number;
  grossEquity: number;
  drawdownPct: number; // negative % from peak net equity
}

export interface TradeRecord {
  id: number;
  entryTime: number;
  exitTime: number;
  entryDate: string;
  exitDate: string;
  entrySpot: number;
  exitSpot: number;
  strikesSummary: string;
  qtyContracts: number;
  grossPnl: number;
  fees: number;
  feeCapSavings: number;
  slippage: number;
  netPnl: number;
  returnOnCapitalPct: number;
  exitReason: 'expiry' | 'stop_loss' | 'take_profit' | 'delta_hedge_expiry' | 'end_of_data';
}

export interface BacktestResult {
  strategyId: StrategyId;
  strategyName: string;
  asset: string;
  expiryDte: ExpiryDte;
  qtyContracts: number;
  contractValue: number;
  notionalPerUnitUsd: number;
  initialCapitalUsd: number;
  dateRangeStart: string;
  dateRangeEnd: string;
  grossPnl: number;
  totalFees: number;
  feeCapSavings: number;
  totalSlippage: number;
  netPnl: number;
  netReturnPct: number;
  annualizedReturnPct: number;
  maxDrawdownPct: number; // negative %
  intracycleMaxDrawdownPct: number; // negative % including intrabar adverse wicks proxy
  sharpe: number;
  sortino: number;
  calmar: number;
  profitFactor: number;
  winRatePct: number;
  totalTrades: number;
  avgTradePnl: number;
  worstTradePnl: number;
  bestTradePnl: number;
  estimatedMarginUsd: number;
  equityCurve: EquityPoint[];
  trades: TradeRecord[];
  cyclesSkippedByFilter: number;
  runtimeMs: number;
}

export interface LeaderboardRow {
  strategyId: StrategyId;
  strategyName: string;
  category: string;
  riskProfile: string;
  grossPnl: number;
  totalFees: number;
  feeCapSavings: number;
  totalSlippage: number;
  netPnl: number;
  netReturnPct: number;
  annualizedReturnPct: number;
  maxDrawdownPct: number;
  intracycleMaxDrawdownPct: number;
  sharpe: number;
  sortino: number;
  calmar: number;
  profitFactor: number;
  winRatePct: number;
  totalTrades: number;
  avgTradePnl: number;
  worstTradePnl: number;
  estimatedMarginUsd: number;
}

// ---------- Fast Pure-Math Black-Scholes ----------

const SQRT2 = Math.SQRT2;
const SQRT2PI = Math.sqrt(2 * Math.PI);

function erf(x: number): number {
  // Abramowitz & Stegun 7.1.26 (max error 1.5e-7)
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
  return 0.5 * (1 + erf(x / SQRT2));
}

function nppf(p: number): number {
  const clamped = Math.min(1 - 1e-9, Math.max(1e-9, p));
  const a = [
    -3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2,
    1.38357751867269e2, -3.066479806614716e1, 2.506628277459239,
  ];
  const b = [
    -5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2,
    6.680131188771972e1, -1.328068155288572e1,
  ];
  const c = [
    -7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838,
    -2.549732539343734, 4.374664141464968, 2.938163982698783,
  ];
  const d = [
    7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416,
  ];
  const plow = 0.02425;
  const phigh = 1 - plow;
  if (clamped < plow) {
    const q = Math.sqrt(-2 * Math.log(clamped));
    return (
      (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
    );
  }
  if (clamped > phigh) {
    const q = Math.sqrt(-2 * Math.log(1 - clamped));
    return -(
      (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
    );
  }
  const q = clamped - 0.5;
  const r = q * q;
  return (
    ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) /
    (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
  );
}

function bsPrice(S: number, K: number, T: number, sigma: number, type: 'call' | 'put'): number {
  if (T <= 0 || sigma <= 0 || S <= 0 || K <= 0) {
    return type === 'call' ? Math.max(0, S - K) : Math.max(0, K - S);
  }
  const sqrtT = Math.sqrt(T);
  const d1 = (Math.log(S / K) + 0.5 * sigma * sigma * T) / (sigma * sqrtT);
  const d2 = d1 - sigma * sqrtT;
  return type === 'call' ? S * ncdf(d1) - K * ncdf(d2) : K * ncdf(-d2) - S * ncdf(-d1);
}

function bsDelta(S: number, K: number, T: number, sigma: number, type: 'call' | 'put'): number {
  if (T <= 0 || sigma <= 0 || S <= 0 || K <= 0) {
    if (type === 'call') return S > K ? 1 : S === K ? 0.5 : 0;
    return S < K ? -1 : S === K ? -0.5 : 0;
  }
  const sqrtT = Math.sqrt(T);
  const d1 = (Math.log(S / K) + 0.5 * sigma * sigma * T) / (sigma * sqrtT);
  return type === 'call' ? ncdf(d1) : ncdf(d1) - 1;
}

function strikeForDelta(
  S: number,
  T: number,
  sigma: number,
  targetAbsDelta: number,
  type: 'call' | 'put',
  strikeStep: number
): number {
  let rawK: number;
  if (targetAbsDelta >= 0.499 && targetAbsDelta <= 0.501) {
    rawK = S;
  } else {
    const targetD = type === 'call' ? targetAbsDelta : 1 - targetAbsDelta;
    const d1 = nppf(targetD);
    rawK = S * Math.exp(0.5 * sigma * sigma * T - d1 * sigma * Math.sqrt(T));
  }
  if (strikeStep > 0) {
    return Math.max(strikeStep, Math.round(rawK / strikeStep) * strikeStep);
  }
  return Math.max(1e-4, rawK);
}

function skewAdjustedIv(baseIv: number, S: number, K: number, T: number): number {
  if (S <= 0 || K <= 0) return baseIv;
  const m = Math.log(K / S);
  const denom = Math.max(baseIv * Math.sqrt(Math.max(T, 1 / 365)), 1e-3);
  const z = Math.max(-4, Math.min(4, m / denom));
  const adj =
    z < 0 ? -0.16 * z + 0.025 * z * z : 0.06 * z + 0.02 * z * z;
  const iv = baseIv * Math.max(0.75, Math.min(1.85, 1 + adj));
  return Math.max(0.10, Math.min(2.5, iv));
}

// ---------- Delta Exchange India Fee & Slippage ----------

function calcOptionFee(
  spot: number,
  premiumPerCoin: number,
  qtyCoins: number,
  feeRate: number,
  feeCapPct: number,
  includeGst: boolean,
  isSettlement: boolean
): { fee: number; capSavings: number } {
  if (qtyCoins <= 0 || spot <= 0) return { fee: 0, capSavings: 0 };
  if (isSettlement && premiumPerCoin <= 0) return { fee: 0, capSavings: 0 };

  const rawNotionalFee = feeRate * spot * qtyCoins;
  const premCap = feeCapPct > 0 ? feeCapPct * Math.max(0, premiumPerCoin) * qtyCoins : rawNotionalFee;
  const capped = Math.min(rawNotionalFee, premCap);
  const gstMult = includeGst ? 1.18 : 1.0;
  return {
    fee: capped * gstMult,
    capSavings: Math.max(0, rawNotionalFee - capped) * gstMult,
  };
}

function calcPerpFee(notionalUsd: number, perpRate: number, includeGst: boolean): number {
  return Math.abs(notionalUsd) * perpRate * (includeGst ? 1.18 : 1.0);
}

function calcHalfSpread(
  mid: number,
  spot: number,
  absDelta: number,
  dteDays: number,
  liveAtmSpreadPct: number,
  slippageMultiplier: number
): number {
  if (mid <= 0 || slippageMultiplier <= 0) return 0;
  // Convert live ATM full spread % into base half-spread fraction (bounded sensibly)
  const baseHalf = Math.max(0.004, Math.min(0.05, (liveAtmSpreadPct / 100) * 0.5));
  const otmMult = 1 + 1.8 * Math.max(0, 0.28 - absDelta);
  const dteMult = dteDays <= 1.5 ? 1.1 : dteDays <= 14 ? 1.0 : 1.25;
  const rel = mid * baseHalf * otmMult * dteMult * slippageMultiplier;
  const absFloor = spot * 0.00004 * slippageMultiplier; // ~0.4 bps floor
  return Math.min(Math.max(rel, absFloor), Math.max(mid * 0.45, absFloor));
}

// ---------- Causal Feature Precomputation ----------

interface CausalFeatures {
  rv7: number[];
  rv14: number[];
  rv30: number[];
  rv60: number[];
  sma10: number[];
  sma20: number[];
  sma30: number[];
  er7: number[];
  barsPerDay: number;
}

function rollingStd(arr: number[], win: number): number[] {
  const n = arr.length;
  const out = new Array<number>(n).fill(NaN);
  let sum = 0;
  let sumSq = 0;
  for (let i = 0; i < n; i++) {
    const v = Number.isFinite(arr[i]) ? arr[i] : 0;
    sum += v;
    sumSq += v * v;
    if (i >= win) {
      const old = Number.isFinite(arr[i - win]) ? arr[i - win] : 0;
      sum -= old;
      sumSq -= old * old;
    }
    if (i >= win - 1 && win > 1) {
      const mean = sum / win;
      const variance = Math.max(0, (sumSq - sum * mean) / (win - 1));
      out[i] = Math.sqrt(variance);
    }
  }
  return out;
}

function rollingMean(arr: number[], win: number): number[] {
  const n = arr.length;
  const out = new Array<number>(n).fill(NaN);
  let sum = 0;
  for (let i = 0; i < n; i++) {
    sum += arr[i];
    if (i >= win) sum -= arr[i - win];
    if (i >= win - 1) out[i] = sum / win;
  }
  return out;
}

function buildCausalFeatures(candles: CandlePoint[], isHourly: boolean, defaultVol: number): CausalFeatures {
  const n = candles.length;
  const barsPerDay = isHourly ? 24 : 1;
  const ann = Math.sqrt(365 * barsPerDay);
  const closes = candles.map((c) => c.close);
  const logRets = new Array<number>(n).fill(0);
  const absDiffs = new Array<number>(n).fill(0);
  for (let i = 1; i < n; i++) {
    logRets[i] = Math.log(closes[i] / closes[i - 1]);
    absDiffs[i] = Math.abs(closes[i] - closes[i - 1]);
  }

  const rv7Raw = rollingStd(logRets, 7 * barsPerDay);
  const rv14Raw = rollingStd(logRets, 14 * barsPerDay);
  const rv30Raw = rollingStd(logRets, 30 * barsPerDay);
  const rv60Raw = rollingStd(logRets, 60 * barsPerDay);

  const rv7 = rv7Raw.map((v) => (Number.isFinite(v) && v > 0 ? v * ann : defaultVol));
  const rv14 = rv14Raw.map((v) => (Number.isFinite(v) && v > 0 ? v * ann : defaultVol));
  const rv30 = rv30Raw.map((v) => (Number.isFinite(v) && v > 0 ? v * ann : defaultVol));
  const rv60 = rv60Raw.map((v) => (Number.isFinite(v) && v > 0 ? v * ann : defaultVol));

  const sma10 = rollingMean(closes, 10 * barsPerDay);
  const sma20 = rollingMean(closes, 20 * barsPerDay);
  const sma30 = rollingMean(closes, 30 * barsPerDay);

  // Causal Kaufman Efficiency Ratio over 7 days
  const erWin = 7 * barsPerDay;
  const sumAbs = rollingMean(absDiffs, erWin).map((m) => m * erWin);
  const er7 = new Array<number>(n).fill(0.4);
  for (let i = erWin; i < n; i++) {
    const netChg = Math.abs(closes[i] - closes[i - erWin]);
    const denom = sumAbs[i];
    er7[i] = Number.isFinite(denom) && denom > 1e-8 ? netChg / denom : 0.4;
  }

  return { rv7, rv14, rv30, rv60, sma10, sma20, sma30, er7, barsPerDay };
}

function estimateAtmIv(
  feat: CausalFeatures,
  idx: number,
  dteDays: number,
  vrpMult: number,
  longRunVol: number
): number {
  const r7 = feat.rv7[idx];
  const r14 = feat.rv14[idx];
  const r30 = feat.rv30[idx];
  const r60 = feat.rv60[idx];
  let baseRv: number;
  let termMult: number;
  if (dteDays <= 3) {
    baseRv = 0.5 * r7 + 0.3 * r14 + 0.2 * r30;
    termMult = vrpMult * 0.97;
  } else if (dteDays <= 14) {
    baseRv = 0.25 * r7 + 0.35 * r14 + 0.4 * r30;
    termMult = vrpMult * 1.0;
  } else {
    baseRv = 0.1 * r7 + 0.25 * r14 + 0.35 * r30 + 0.3 * r60;
    termMult = vrpMult * 1.03;
  }
  const smoothed = 0.78 * baseRv + 0.22 * longRunVol;
  return Math.max(0.10, Math.min(1.80, smoothed * termMult));
}

function fmtDate(unixSec: number, includeTime = false): string {
  const iso = new Date(unixSec * 1000).toISOString();
  return includeTime ? `${iso.slice(0, 10)} ${iso.slice(11, 16)}` : iso.slice(0, 10);
}

interface SimLeg {
  type: 'call' | 'put';
  strike: number;
  qtyCoinsSigned: number; // + long, - short (already multiplied by qtyContracts * contractValue)
  extraDteDays: number;
  entryMid: number;
  entryFill: number;
}

function filterCandleIndices(candles: CandlePoint[], params: BacktestParams): { startIdx: number; endIdx: number } {
  const n = candles.length;
  if (n < 2) return { startIdx: 0, endIdx: n - 1 };

  let startSec = candles[0].time;
  let endSec = candles[n - 1].time;

  if (params.startDate) {
    const parsed = Date.parse(`${params.startDate}T00:00:00Z`) / 1000;
    if (Number.isFinite(parsed)) startSec = Math.max(startSec, parsed);
  } else if (params.daysFilter !== 'all') {
    startSec = Math.max(startSec, endSec - params.daysFilter * 86400);
  }

  if (params.endDate) {
    const parsed = Date.parse(`${params.endDate}T23:59:59Z`) / 1000;
    if (Number.isFinite(parsed)) endSec = Math.min(endSec, parsed);
  }

  let startIdx = 0;
  while (startIdx < n - 2 && candles[startIdx].time < startSec) startIdx++;
  let endIdx = n - 1;
  while (endIdx > startIdx + 1 && candles[endIdx].time > endSec) endIdx--;
  return { startIdx, endIdx };
}

function computeRiskStats(
  equity: number[],
  intraEquity: number[],
  trades: TradeRecord[],
  initialCapital: number,
  yearsSpan: number,
  periodsPerYear: number
) {
  const n = equity.length;
  const finalEq = n ? equity[n - 1] : initialCapital;
  const netRetPct = initialCapital > 0 ? ((finalEq - initialCapital) / initialCapital) * 100 : 0;
  const yrs = Math.max(yearsSpan, 1 / 365);
  const annRetPct =
    initialCapital > 0 && finalEq > 0
      ? (Math.pow(finalEq / initialCapital, 1 / yrs) - 1) * 100
      : finalEq <= 0
      ? -100
      : netRetPct / yrs;

  let peak = initialCapital;
  let maxDd = 0;
  let iPeak = initialCapital;
  let intraMaxDd = 0;
  for (let i = 0; i < n; i++) {
    if (equity[i] > peak) peak = equity[i];
    const dd = peak > 0 ? ((equity[i] - peak) / peak) * 100 : 0;
    if (dd < maxDd) maxDd = dd;

    const ie = intraEquity[i];
    if (ie > iPeak) iPeak = ie;
    const idd = iPeak > 0 ? ((ie - iPeak) / iPeak) * 100 : 0;
    if (idd < intraMaxDd) intraMaxDd = idd;
  }

  const rets: number[] = [];
  for (let i = 1; i < n; i++) {
    const prev = equity[i - 1];
    rets.push(prev > 0 ? (equity[i] - prev) / prev : 0);
  }
  const meanR = rets.length ? rets.reduce((a, b) => a + b, 0) / rets.length : 0;
  const varR =
    rets.length > 1
      ? rets.reduce((a, r) => a + (r - meanR) * (r - meanR), 0) / (rets.length - 1)
      : 0;
  const stdR = Math.sqrt(varR);
  const sharpe = stdR > 1e-12 ? (meanR / stdR) * Math.sqrt(periodsPerYear) : 0;

  const downVar = rets.length
    ? rets.reduce((a, r) => (r < 0 ? a + r * r : a), 0) / rets.length
    : 0;
  const downDev = Math.sqrt(downVar);
  const sortino = downDev > 1e-12 ? (meanR / downDev) * Math.sqrt(periodsPerYear) : 0;
  const calmar = Math.abs(maxDd) > 1e-9 ? annRetPct / Math.abs(maxDd) : 0;

  let grossWin = 0;
  let grossLoss = 0;
  let wins = 0;
  let worst = 0;
  let best = 0;
  for (let i = 0; i < trades.length; i++) {
    const p = trades[i].netPnl;
    if (p > 0) {
      grossWin += p;
      wins++;
    } else if (p < 0) {
      grossLoss += Math.abs(p);
    }
    if (i === 0 || p < worst) worst = p;
    if (i === 0 || p > best) best = p;
  }

  const profitFactor = grossLoss > 1e-9 ? grossWin / grossLoss : grossWin > 0 ? 99.9 : 0;
  const winRatePct = trades.length ? (wins / trades.length) * 100 : 0;
  const avgTradePnl = trades.length ? trades.reduce((a, t) => a + t.netPnl, 0) / trades.length : 0;

  return {
    netRetPct,
    annRetPct,
    maxDd,
    intraMaxDd: Math.min(maxDd, intraMaxDd),
    sharpe,
    sortino,
    calmar,
    profitFactor,
    winRatePct,
    avgTradePnl,
    worst,
    best,
  };
}

// ---------- Main Simulation Function ----------

export function runOptionsBacktest(
  snapshot: LiveOptionsSnapshot,
  params: BacktestParams
): BacktestResult {
  const t0 = performance.now();
  const candles = snapshot.candles;
  const isHourly = snapshot.resolution === '1h';
  const defaultVol = snapshot.asset === 'XAUT' ? 0.20 : snapshot.asset === 'ETH' ? 0.55 : 0.45;
  const vrpMult = params.vrpMultiplier ?? (snapshot.asset === 'XAUT' ? 1.08 : 1.12);
  const feat = buildCausalFeatures(candles, isHourly, defaultVol);
  const barsPerDay = feat.barsPerDay;

  const { startIdx, endIdx } = filterCandleIndices(candles, params);
  const qtyContracts = Math.max(1, Math.round(params.qtyContracts));
  const unitCoins = qtyContracts * snapshot.contractValue;
  const strikeStep = snapshot.strikeStep;
  const feeRate = params.feeTier;
  const feeCapPct = snapshot.optionFeeCapPct || 0.035;
  const includeGst = params.includeGst;
  const slipMult = Math.max(0, params.slippageMultiplier);
  const liveAtmSpd = snapshot.liveAtmSpreadPct || (snapshot.asset === 'XAUT' ? 2.5 : 1.0);
  const initialCapital = Math.max(100, params.initialCapitalUsd);
  const catalogMeta = STRATEGY_BY_ID[params.strategyId];

  const equityCurve: EquityPoint[] = [];
  const netEqArr: number[] = [];
  const intraEqArr: number[] = [];
  const trades: TradeRecord[] = [];

  let netCash = initialCapital;
  let grossCash = initialCapital;
  let totalFees = 0;
  let totalFeeCapSavings = 0;
  let totalSlippage = 0;
  let cyclesSkipped = 0;
  let peakNetEq = initialCapital;
  let tradeId = 0;
  let maxEstimatedMargin = 0;

  const pushPoint = (idx: number, netEq: number, grossEq: number, intraEq: number) => {
    if (netEq > peakNetEq) peakNetEq = netEq;
    const ddPct = peakNetEq > 0 ? ((netEq - peakNetEq) / peakNetEq) * 100 : 0;
    equityCurve.push({
      time: candles[idx].time,
      date: fmtDate(candles[idx].time, isHourly),
      spot: candles[idx].close,
      netEquity: netEq,
      grossEquity: grossEq,
      drawdownPct: ddPct,
    });
    netEqArr.push(netEq);
    intraEqArr.push(intraEq);
  };

  // --- Special Perp / Spot Benchmarks (bar-by-bar continuous) ---
  if (params.strategyId === 'buy_and_hold' || params.strategyId === 'vol_target_trend_perp') {
    const isVolTrend = params.strategyId === 'vol_target_trend_perp';
    const perpRate = snapshot.perpTakerRate;
    const perpHalfSpdBps = snapshot.asset === 'XAUT' ? 0.0001 : 0.00015;
    let posCoins = 0;
    let avgPx = candles[startIdx].close;
    let realizedGross = 0;
    let lastFlipSpot = avgPx;
    let lastFlipIdx = startIdx;
    let fundingAccum = 0;

    for (let i = startIdx; i <= endIdx; i++) {
      const St = candles[i].close;
      const Lo = candles[i].low;
      const Hi = candles[i].high;
      let targetCoins = unitCoins;

      if (isVolTrend) {
        const s10 = feat.sma10[i];
        const s30 = feat.sma30[i];
        const rv = Math.max(0.08, feat.rv30[i]);
        const dir = Number.isFinite(s10) && Number.isFinite(s30) ? (s10 >= s30 ? 1 : -1) : 1;
        // Vol-target scaling capped at 1.5x of base qtyContracts notional
        const volScale = Math.min(1.5, Math.max(0.25, (snapshot.asset === 'XAUT' ? 0.15 : 0.35) / rv));
        targetCoins = dir * unitCoins * volScale;
      }

      const deltaCoins = targetCoins - posCoins;
      if (i === startIdx || (isVolTrend && Math.abs(deltaCoins) > 0.15 * unitCoins)) {
        // Realize prior slice if flipping/resizing
        if (Math.abs(posCoins) > 1e-12) {
          const sliceGross = posCoins * (St - avgPx);
          realizedGross += sliceGross;
          grossCash += sliceGross;
          netCash += sliceGross;
          if (isVolTrend && Math.sign(targetCoins) !== Math.sign(posCoins)) {
            tradeId++;
            const fFee = calcPerpFee(Math.abs(posCoins) * St, perpRate, includeGst);
            const fSlip = Math.abs(posCoins) * St * perpHalfSpdBps * slipMult;
            trades.push({
              id: tradeId,
              entryTime: candles[lastFlipIdx].time,
              exitTime: candles[i].time,
              entryDate: fmtDate(candles[lastFlipIdx].time, isHourly),
              exitDate: fmtDate(candles[i].time, isHourly),
              entrySpot: lastFlipSpot,
              exitSpot: St,
              strikesSummary: posCoins > 0 ? 'LONG PERP' : 'SHORT PERP',
              qtyContracts,
              grossPnl: sliceGross,
              fees: fFee,
              feeCapSavings: 0,
              slippage: fSlip,
              netPnl: sliceGross - fFee - fSlip,
              returnOnCapitalPct: ((sliceGross - fFee - fSlip) / initialCapital) * 100,
              exitReason: 'expiry',
            });
            lastFlipIdx = i;
            lastFlipSpot = St;
          }
        }
        const entryFee = calcPerpFee(Math.abs(deltaCoins) * St, perpRate, includeGst);
        const entrySlip = Math.abs(deltaCoins) * St * perpHalfSpdBps * slipMult;
        totalFees += entryFee;
        totalSlippage += entrySlip;
        netCash -= entryFee + entrySlip;
        posCoins = targetCoins;
        avgPx = St;
        maxEstimatedMargin = Math.max(maxEstimatedMargin, Math.abs(posCoins) * St * 0.1);
      }

      // Annualized 3% funding drag proxy on perp trend
      if (isVolTrend && i > startIdx) {
        const dtYears = (candles[i].time - candles[i - 1].time) / (365 * 86400);
        const fund = Math.abs(posCoins) * St * 0.03 * dtYears;
        fundingAccum += fund;
        totalFees += fund;
        netCash -= fund;
      }

      const unreal = posCoins * (St - avgPx);
      const worstPx = posCoins >= 0 ? Lo : Hi;
      const unrealWorst = posCoins * (worstPx - avgPx);
      pushPoint(i, netCash + unreal, grossCash + unreal, netCash + Math.min(unreal, unrealWorst));
    }

    // Close final position summary
    const lastS = candles[endIdx].close;
    const finalUnreal = posCoins * (lastS - avgPx);
    const closeFee = calcPerpFee(Math.abs(posCoins) * lastS, perpRate, includeGst);
    const closeSlip = Math.abs(posCoins) * lastS * perpHalfSpdBps * slipMult;
    totalFees += closeFee;
    totalSlippage += closeSlip;
    const netFinal = netCash + finalUnreal - closeFee - closeSlip;
    const grossFinal = grossCash + finalUnreal;
    equityCurve[equityCurve.length - 1].netEquity = netFinal;
    equityCurve[equityCurve.length - 1].grossEquity = grossFinal;
    netEqArr[netEqArr.length - 1] = netFinal;
    intraEqArr[intraEqArr.length - 1] = Math.min(intraEqArr[intraEqArr.length - 1], netFinal);

    if (trades.length === 0 || Math.abs(finalUnreal) > 0) {
      tradeId++;
      const g = trades.length === 0 ? realizedGross + finalUnreal : finalUnreal;
      const f = closeFee + (trades.length === 0 ? totalFees - closeFee : fundingAccum);
      const sl = closeSlip + (trades.length === 0 ? totalSlippage - closeSlip : 0);
      trades.push({
        id: tradeId,
        entryTime: candles[lastFlipIdx].time,
        exitTime: candles[endIdx].time,
        entryDate: fmtDate(candles[lastFlipIdx].time, isHourly),
        exitDate: fmtDate(candles[endIdx].time, isHourly),
        entrySpot: lastFlipSpot,
        exitSpot: lastS,
        strikesSummary: posCoins >= 0 ? 'LONG PERP' : 'SHORT PERP',
        qtyContracts,
        grossPnl: g,
        fees: f,
        feeCapSavings: 0,
        slippage: sl,
        netPnl: g - f - sl,
        returnOnCapitalPct: ((g - f - sl) / initialCapital) * 100,
        exitReason: 'end_of_data',
      });
    }

    const yearsSpan = Math.max((candles[endIdx].time - candles[startIdx].time) / (365 * 86400), 1 / 365);
    const stats = computeRiskStats(netEqArr, intraEqArr, trades, initialCapital, yearsSpan, 365 * barsPerDay);
    return {
      strategyId: params.strategyId,
      strategyName: catalogMeta.name,
      asset: snapshot.asset,
      expiryDte: params.expiryDte,
      qtyContracts,
      contractValue: snapshot.contractValue,
      notionalPerUnitUsd: unitCoins * candles[endIdx].close,
      initialCapitalUsd: initialCapital,
      dateRangeStart: fmtDate(candles[startIdx].time),
      dateRangeEnd: fmtDate(candles[endIdx].time),
      grossPnl: grossFinal - initialCapital,
      totalFees,
      feeCapSavings: 0,
      totalSlippage,
      netPnl: netFinal - initialCapital,
      netReturnPct: stats.netRetPct,
      annualizedReturnPct: stats.annRetPct,
      maxDrawdownPct: stats.maxDd,
      intracycleMaxDrawdownPct: stats.intraMaxDd,
      sharpe: stats.sharpe,
      sortino: stats.sortino,
      calmar: stats.calmar,
      profitFactor: stats.profitFactor,
      winRatePct: stats.winRatePct,
      totalTrades: trades.length,
      avgTradePnl: stats.avgTradePnl,
      worstTradePnl: stats.worst,
      bestTradePnl: stats.best,
      estimatedMarginUsd: maxEstimatedMargin,
      equityCurve,
      trades,
      cyclesSkippedByFilter: 0,
      runtimeMs: Math.round(performance.now() - t0),
    };
  }

  // --- Option Cycle Engine (All 25 option strategies) ---
  const stepBars = Math.max(1, params.expiryDte * barsPerDay);
  let wheelHolding = false;
  let wheelBasis = 0;

  for (let iStart = startIdx; iStart < endIdx; iStart += stepBars) {
    const iEnd = Math.min(iStart + stepBars, endIdx);
    const actualDte = (candles[iEnd].time - candles[iStart].time) / 86400;
    if (actualDte < Math.max(0.4, params.expiryDte * 0.45)) {
      for (let t = iStart; t <= iEnd; t++) {
        const wVal = wheelHolding ? unitCoins * (candles[t].close - wheelBasis) : 0;
        pushPoint(t, netCash + wVal, grossCash + wVal, netCash + wVal);
      }
      continue;
    }

    const S0 = candles[iStart].close;
    const T0 = actualDte / 365;
    const ivAtm = estimateAtmIv(feat, iStart, actualDte, vrpMult, defaultVol);
    const ivBack = estimateAtmIv(feat, iStart, actualDte * 2, vrpMult, defaultVol);
    const rvRef = Math.max(0.05, feat.rv30[iStart]);
    const ivRvRatio = ivAtm / rvRef;
    const weekday = new Date(candles[iStart].time * 1000).getUTCDay();

    // Optional user regime/weekday filters
    let skip = false;
    if (params.minIvRvFilter && ivRvRatio < params.minIvRvFilter) skip = true;
    if (params.weekdayFilter && params.weekdayFilter.length > 0 && !params.weekdayFilter.includes(weekday)) {
      skip = true;
    }

    // Strategy-specific regime filters
    const rvRatio7_30 = feat.rv7[iStart] / Math.max(0.05, feat.rv30[iStart]);
    const erNow = feat.er7[iStart];
    if (params.strategyId === 'regime_iron_condor' && (rvRatio7_30 > 1.25 || erNow >= 0.45)) {
      skip = true;
    }
    if (params.strategyId === 'regime_credit_spread' && rvRatio7_30 > 1.35) {
      skip = true;
    }

    if (skip) {
      cyclesSkipped++;
      for (let t = iStart; t < iEnd; t++) {
        const wVal = wheelHolding ? unitCoins * (candles[t].close - wheelBasis) : 0;
        pushPoint(t, netCash + wVal, grossCash + wVal, netCash + wVal);
      }
      continue;
    }

    const legs: SimLeg[] = [];
    const labels: string[] = [];
    let cycleGrossCf = 0; // received (+) / paid (-) at MID
    let cycleNetCf = 0; // received (+) / paid (-) at FILL (incl. slippage)
    let cycleFee = 0;
    let cycleCapSavings = 0;
    let cycleSlip = 0;
    let perpCoins = 0;
    let perpAvgPx = S0;
    let perpRealizedGross = 0;
    let stopLossMult: number | null = params.maxLossStopMultiple ?? null;
    let takeProfitFrac: number | null = null;
    let deltaHedgeBand: number | null = null;
    let isWheelPut = false;
    let isWheelCall = false;
    let estMarginCycle = 0;

    const addLeg = (
      type: 'call' | 'put',
      targetAbsDelta: number,
      multSigned: number, // e.g. -1 short 1x, +2 long 2x
      extraDteDays = 0,
      fixedStrike?: number
    ): number => {
      const Tleg = (actualDte + extraDteDays) / 365;
      const baseIv = extraDteDays > 0 ? ivBack : ivAtm;
      const K =
        fixedStrike !== undefined
          ? fixedStrike
          : strikeForDelta(S0, Tleg, baseIv, targetAbsDelta, type, strikeStep);
      const ivLeg = skewAdjustedIv(baseIv, S0, K, Tleg);
      const mid = bsPrice(S0, K, Tleg, ivLeg, type);
      const absD = Math.abs(bsDelta(S0, K, Tleg, ivLeg, type));
      const hs = calcHalfSpread(mid, S0, absD, actualDte + extraDteDays, liveAtmSpd, slipMult);
      const qtySigned = multSigned * unitCoins;
      const qtyAbs = Math.abs(qtySigned);
      const isSell = qtySigned < 0;
      const fill = isSell ? Math.max(0, mid - hs) : mid + hs;
      const slipCost = hs * qtyAbs;
      const { fee, capSavings } = calcOptionFee(S0, fill, qtyAbs, feeRate, feeCapPct, includeGst, false);

      cycleGrossCf += -qtySigned * mid;
      cycleNetCf += -qtySigned * fill;
      cycleSlip += slipCost;
      cycleFee += fee;
      cycleCapSavings += capSavings;
      legs.push({ type, strike: K, qtyCoinsSigned: qtySigned, extraDteDays, entryMid: mid, entryFill: fill });
      labels.push(`${multSigned > 0 ? '+' : ''}${multSigned}${type === 'call' ? 'C' : 'P'} ${Math.round(K)}`);
      return K;
    };

    const addPerpLeg = (multSigned: number) => {
      const qty = multSigned * unitCoins;
      perpCoins = qty;
      perpAvgPx = S0;
      const fee = calcPerpFee(Math.abs(qty) * S0, snapshot.perpTakerRate, includeGst);
      const slip = Math.abs(qty) * S0 * (snapshot.asset === 'XAUT' ? 0.0001 : 0.00015) * slipMult;
      cycleFee += fee;
      cycleSlip += slip;
      labels.push(`${multSigned > 0 ? '+' : ''}${multSigned} PERP`);
    };

    const atmK = strikeForDelta(S0, T0, ivAtm, 0.5, 'call', strikeStep);

    switch (params.strategyId) {
      case 'short_strangle_dh':
        addLeg('put', 0.20, -1);
        addLeg('call', 0.20, -1);
        deltaHedgeBand = 0.15 * unitCoins;
        estMarginCycle = 0.15 * unitCoins * S0;
        break;

      case 'short_strangle_sl2x':
        addLeg('put', 0.15, -1);
        addLeg('call', 0.15, -1);
        if (stopLossMult === null) stopLossMult = 2.0;
        estMarginCycle = 0.15 * unitCoins * S0;
        break;

      case 'iron_condor':
      case 'regime_iron_condor': {
        const kpS = addLeg('put', 0.15, -1);
        let kpL = strikeForDelta(S0, T0, ivAtm, 0.05, 'put', strikeStep);
        if (kpL >= kpS) kpL = Math.max(strikeStep, kpS - strikeStep);
        addLeg('put', 0.05, +1, 0, kpL);
        const kcS = addLeg('call', 0.15, -1);
        let kcL = strikeForDelta(S0, T0, ivAtm, 0.05, 'call', strikeStep);
        if (kcL <= kcS) kcL = kcS + strikeStep;
        addLeg('call', 0.05, +1, 0, kcL);
        if (params.strategyId === 'regime_iron_condor') {
          takeProfitFrac = 0.50;
          if (stopLossMult === null) stopLossMult = 2.0;
        }
        estMarginCycle = Math.max(kpS - kpL, kcL - kcS) * unitCoins;
        break;
      }

      case 'iron_butterfly': {
        addLeg('put', 0.50, -1, 0, atmK);
        addLeg('call', 0.50, -1, 0, atmK);
        const kpL = Math.min(atmK - strikeStep, strikeForDelta(S0, T0, ivAtm, 0.15, 'put', strikeStep));
        const kcL = Math.max(atmK + strikeStep, strikeForDelta(S0, T0, ivAtm, 0.15, 'call', strikeStep));
        addLeg('put', 0.15, +1, 0, Math.max(strikeStep, kpL));
        addLeg('call', 0.15, +1, 0, kcL);
        takeProfitFrac = 0.50;
        if (stopLossMult === null) stopLossMult = 1.75;
        estMarginCycle = Math.max(atmK - kpL, kcL - atmK) * unitCoins;
        break;
      }

      case 'bull_put_spread': {
        const kpS = addLeg('put', 0.25, -1);
        let kpL = strikeForDelta(S0, T0, ivAtm, 0.10, 'put', strikeStep);
        if (kpL >= kpS) kpL = Math.max(strikeStep, kpS - strikeStep);
        addLeg('put', 0.10, +1, 0, kpL);
        estMarginCycle = (kpS - kpL) * unitCoins;
        break;
      }

      case 'bear_call_spread': {
        const kcS = addLeg('call', 0.25, -1);
        let kcL = strikeForDelta(S0, T0, ivAtm, 0.10, 'call', strikeStep);
        if (kcL <= kcS) kcL = kcS + strikeStep;
        addLeg('call', 0.10, +1, 0, kcL);
        estMarginCycle = (kcL - kcS) * unitCoins;
        break;
      }

      case 'regime_credit_spread': {
        const ma = feat.sma20[iStart];
        if (!Number.isFinite(ma) || S0 >= ma) {
          const kpS = addLeg('put', 0.25, -1);
          let kpL = strikeForDelta(S0, T0, ivAtm, 0.10, 'put', strikeStep);
          if (kpL >= kpS) kpL = Math.max(strikeStep, kpS - strikeStep);
          addLeg('put', 0.10, +1, 0, kpL);
          estMarginCycle = (kpS - kpL) * unitCoins;
        } else {
          const kcS = addLeg('call', 0.25, -1);
          let kcL = strikeForDelta(S0, T0, ivAtm, 0.10, 'call', strikeStep);
          if (kcL <= kcS) kcL = kcS + strikeStep;
          addLeg('call', 0.10, +1, 0, kcL);
          estMarginCycle = (kcL - kcS) * unitCoins;
        }
        takeProfitFrac = 0.55;
        if (stopLossMult === null) stopLossMult = 2.0;
        break;
      }

      case 'jade_lizard': {
        addLeg('put', 0.20, -1);
        const kcS = addLeg('call', 0.25, -1);
        let kcL = strikeForDelta(S0, T0, ivAtm, 0.12, 'call', strikeStep);
        if (kcL <= kcS) kcL = kcS + strikeStep;
        addLeg('call', 0.12, +1, 0, kcL);
        estMarginCycle = 0.15 * unitCoins * S0;
        break;
      }

      case 'big_lizard': {
        addLeg('put', 0.50, -1, 0, atmK);
        addLeg('call', 0.50, -1, 0, atmK);
        const kcL = Math.max(atmK + strikeStep, strikeForDelta(S0, T0, ivAtm, 0.15, 'call', strikeStep));
        addLeg('call', 0.15, +1, 0, kcL);
        if (stopLossMult === null) stopLossMult = 2.0;
        estMarginCycle = 0.20 * unitCoins * S0;
        break;
      }

      case 'broken_wing_butterfly': {
        const kpH = addLeg('put', 0.35, +1);
        let kpM = strikeForDelta(S0, T0, ivAtm, 0.20, 'put', strikeStep);
        if (kpM >= kpH) kpM = Math.max(strikeStep, kpH - strikeStep);
        addLeg('put', 0.20, -2, 0, kpM);
        let kpL = strikeForDelta(S0, T0, ivAtm, 0.05, 'put', strikeStep);
        if (kpL >= kpM) kpL = Math.max(strikeStep, kpM - strikeStep);
        addLeg('put', 0.05, +1, 0, kpL);
        estMarginCycle = Math.max(kpM - kpL - (kpH - kpM), strikeStep) * unitCoins;
        break;
      }

      case 'batman_double_ratio': {
        const kpL = addLeg('put', 0.30, +1);
        let kpS = strikeForDelta(S0, T0, ivAtm, 0.15, 'put', strikeStep);
        if (kpS >= kpL) kpS = Math.max(strikeStep, kpL - strikeStep);
        addLeg('put', 0.15, -2, 0, kpS);
        const kcL = addLeg('call', 0.30, +1);
        let kcS = strikeForDelta(S0, T0, ivAtm, 0.15, 'call', strikeStep);
        if (kcS <= kcL) kcS = kcL + strikeStep;
        addLeg('call', 0.15, -2, 0, kcS);
        estMarginCycle = 0.20 * unitCoins * S0;
        break;
      }

      case 'zebra': {
        addLeg('call', 0.70, +2);
        addLeg('call', 0.50, -1, 0, atmK);
        estMarginCycle = Math.max(0, -cycleNetCf);
        break;
      }

      case 'risk_reversal':
        addLeg('call', 0.25, +1);
        addLeg('put', 0.25, -1);
        estMarginCycle = 0.15 * unitCoins * S0;
        break;

      case 'long_straddle':
        addLeg('call', 0.50, +1, 0, atmK);
        addLeg('put', 0.50, +1, 0, atmK);
        takeProfitFrac = 0.75;
        estMarginCycle = Math.max(0, -cycleNetCf);
        break;

      case 'long_strangle':
        addLeg('call', 0.25, +1);
        addLeg('put', 0.25, +1);
        takeProfitFrac = 0.75;
        estMarginCycle = Math.max(0, -cycleNetCf);
        break;

      case 'reverse_iron_condor': {
        const kpL = addLeg('put', 0.25, +1);
        let kpS = strikeForDelta(S0, T0, ivAtm, 0.10, 'put', strikeStep);
        if (kpS >= kpL) kpS = Math.max(strikeStep, kpL - strikeStep);
        addLeg('put', 0.10, -1, 0, kpS);
        const kcL = addLeg('call', 0.25, +1);
        let kcS = strikeForDelta(S0, T0, ivAtm, 0.10, 'call', strikeStep);
        if (kcS <= kcL) kcS = kcL + strikeStep;
        addLeg('call', 0.10, -1, 0, kcS);
        estMarginCycle = Math.max(0, -cycleNetCf);
        break;
      }

      case 'gamma_scalping':
        addLeg('call', 0.50, +1, 0, atmK);
        addLeg('put', 0.50, +1, 0, atmK);
        deltaHedgeBand = 0.12 * unitCoins;
        estMarginCycle = Math.max(0, -cycleNetCf) + 0.05 * unitCoins * S0;
        break;

      case 'ratio_call_backspread': {
        const kcS = addLeg('call', 0.40, -1);
        let kcL = strikeForDelta(S0, T0, ivAtm, 0.20, 'call', strikeStep);
        if (kcL <= kcS) kcL = kcS + strikeStep;
        addLeg('call', 0.20, +2, 0, kcL);
        estMarginCycle = (kcL - kcS) * unitCoins;
        break;
      }

      case 'ratio_put_backspread': {
        const kpS = addLeg('put', 0.40, -1);
        let kpL = strikeForDelta(S0, T0, ivAtm, 0.20, 'put', strikeStep);
        if (kpL >= kpS) kpL = Math.max(strikeStep, kpS - strikeStep);
        addLeg('put', 0.20, +2, 0, kpL);
        estMarginCycle = (kpS - kpL) * unitCoins;
        break;
      }

      case 'calendar_spread':
        addLeg('call', 0.50, -1, 0, atmK);
        addLeg('put', 0.50, -1, 0, atmK);
        addLeg('call', 0.50, +1, actualDte, atmK);
        addLeg('put', 0.50, +1, actualDte, atmK);
        estMarginCycle = Math.max(0, -cycleNetCf);
        break;

      case 'double_diagonal':
        addLeg('put', 0.25, -1, 0);
        addLeg('call', 0.25, -1, 0);
        addLeg('put', 0.20, +1, actualDte);
        addLeg('call', 0.20, +1, actualDte);
        estMarginCycle = Math.max(0, -cycleNetCf) + strikeStep * unitCoins;
        break;

      case 'pmcc':
        addLeg('call', 0.75, +1, actualDte);
        addLeg('call', 0.25, -1, 0);
        estMarginCycle = Math.max(0, -cycleNetCf);
        break;

      case 'wheel':
        if (!wheelHolding) {
          addLeg('put', 0.25, -1);
          isWheelPut = true;
          estMarginCycle = unitCoins * S0 * 0.25;
        } else {
          addLeg('call', 0.25, -1);
          isWheelCall = true;
          estMarginCycle = unitCoins * S0 * 0.25;
        }
        break;

      case 'protective_collar':
        addPerpLeg(+1);
        addLeg('put', 0.20, +1);
        addLeg('call', 0.25, -1);
        estMarginCycle = 0.20 * unitCoins * S0;
        break;

      case 'long_call_butterfly': {
        const wingStep = Math.max(strikeStep, Math.round((S0 * 0.03) / strikeStep) * strikeStep);
        const kLo = Math.max(strikeStep, atmK - wingStep);
        const kHi = atmK + wingStep;
        addLeg('call', 0.65, +1, 0, kLo);
        addLeg('call', 0.50, -2, 0, atmK);
        addLeg('call', 0.30, +1, 0, kHi);
        takeProfitFrac = 0.65;
        estMarginCycle = Math.max(0, -cycleNetCf);
        break;
      }

      case 'long_put_butterfly': {
        const wingStep = Math.max(strikeStep, Math.round((S0 * 0.03) / strikeStep) * strikeStep);
        const kLo = Math.max(strikeStep, atmK - wingStep);
        const kHi = atmK + wingStep;
        addLeg('put', 0.65, +1, 0, kHi);
        addLeg('put', 0.50, -2, 0, atmK);
        addLeg('put', 0.30, +1, 0, kLo);
        takeProfitFrac = 0.65;
        estMarginCycle = Math.max(0, -cycleNetCf);
        break;
      }

      case 'call_christmas_tree': {
        const kMid = atmK + Math.max(strikeStep, Math.round((S0 * 0.02) / strikeStep) * strikeStep);
        const kHi = atmK + Math.max(strikeStep * 2, Math.round((S0 * 0.05) / strikeStep) * strikeStep);
        addLeg('call', 0.50, +1, 0, atmK);
        addLeg('call', 0.35, -3, 0, kMid);
        addLeg('call', 0.20, +2, 0, kHi);
        takeProfitFrac = 0.60;
        estMarginCycle = Math.max(0, -cycleNetCf) + (kMid - atmK) * unitCoins * 0.5;
        break;
      }

      case 'put_christmas_tree': {
        const kMid = Math.max(strikeStep, atmK - Math.max(strikeStep, Math.round((S0 * 0.02) / strikeStep) * strikeStep));
        const kLo = Math.max(strikeStep, atmK - Math.max(strikeStep * 2, Math.round((S0 * 0.05) / strikeStep) * strikeStep));
        addLeg('put', 0.50, +1, 0, atmK);
        addLeg('put', 0.35, -3, 0, kMid);
        addLeg('put', 0.20, +2, 0, kLo);
        takeProfitFrac = 0.60;
        estMarginCycle = Math.max(0, -cycleNetCf) + (atmK - kMid) * unitCoins * 0.5;
        break;
      }

      case 'strap_vol_bull':
        addLeg('call', 0.50, +2, 0, atmK);
        addLeg('put', 0.50, +1, 0, atmK);
        takeProfitFrac = 0.75;
        estMarginCycle = Math.max(0, -cycleNetCf);
        break;

      case 'strip_vol_bear':
        addLeg('call', 0.50, +1, 0, atmK);
        addLeg('put', 0.50, +2, 0, atmK);
        takeProfitFrac = 0.75;
        estMarginCycle = Math.max(0, -cycleNetCf);
        break;

      case 'short_guts': {
        // ITM Short Strangle: short ITM call below spot & short ITM put above spot
        const step = Math.max(strikeStep, Math.round((S0 * 0.02) / strikeStep) * strikeStep);
        const kcItm = Math.max(strikeStep, atmK - step);
        const kpItm = atmK + step;
        addLeg('call', 0.65, -1, 0, kcItm);
        addLeg('put', 0.65, -1, 0, kpItm);
        if (stopLossMult === null) stopLossMult = 1.5;
        estMarginCycle = 0.25 * unitCoins * S0;
        break;
      }

      case 'synthetic_long':
        addLeg('call', 0.50, +1, 0, atmK);
        addLeg('put', 0.50, -1, 0, atmK);
        estMarginCycle = 0.20 * unitCoins * S0;
        break;

      default:
        addLeg('put', 0.20, -1);
        addLeg('call', 0.20, -1);
        break;
    }

    maxEstimatedMargin = Math.max(maxEstimatedMargin, estMarginCycle);
    const netCreditInit = cycleNetCf;
    let closedEarly = false;

    for (let t = iStart; t <= iEnd; t++) {
      const St = candles[t].close;
      const remDays = Math.max(0, (candles[iEnd].time - candles[t].time) / 86400);
      const ivNow = estimateAtmIv(feat, t, Math.max(remDays, 0.25), vrpMult, defaultVol);

      if (t === iEnd && !closedEarly) {
        let settleGross = 0;
        let settleNet = 0;
        for (const leg of legs) {
          if (leg.extraDteDays > 0) {
            const Tleg = leg.extraDteDays / 365;
            const ivLeg = skewAdjustedIv(ivNow, St, leg.strike, Tleg);
            const mid = bsPrice(St, leg.strike, Tleg, ivLeg, leg.type);
            const absD = Math.abs(bsDelta(St, leg.strike, Tleg, ivLeg, leg.type));
            const hs = calcHalfSpread(mid, St, absD, leg.extraDteDays, liveAtmSpd, slipMult);
            const isCloseBuy = leg.qtyCoinsSigned < 0;
            const fill = isCloseBuy ? mid + hs : Math.max(0, mid - hs);
            settleGross += leg.qtyCoinsSigned * mid;
            settleNet += leg.qtyCoinsSigned * fill;
            cycleSlip += hs * Math.abs(leg.qtyCoinsSigned);
            const { fee, capSavings } = calcOptionFee(St, fill, Math.abs(leg.qtyCoinsSigned), feeRate, feeCapPct, includeGst, false);
            cycleFee += fee;
            cycleCapSavings += capSavings;
          } else {
            const intrinsic = leg.type === 'call' ? Math.max(0, St - leg.strike) : Math.max(0, leg.strike - St);
            settleGross += leg.qtyCoinsSigned * intrinsic;
            settleNet += leg.qtyCoinsSigned * intrinsic;
            if (intrinsic > 0) {
              const { fee, capSavings } = calcOptionFee(St, intrinsic, Math.abs(leg.qtyCoinsSigned), feeRate, feeCapPct, includeGst, true);
              cycleFee += fee;
              cycleCapSavings += capSavings;
            }
          }
        }

        if (Math.abs(perpCoins) > 1e-12) {
          perpRealizedGross += perpCoins * (St - perpAvgPx);
          cycleFee += calcPerpFee(Math.abs(perpCoins) * St, snapshot.perpTakerRate, includeGst);
          perpCoins = 0;
        }

        // Wheel assignment state update
        if (isWheelPut && legs.length === 1 && St < legs[0].strike) {
          wheelHolding = true;
          wheelBasis = St;
        } else if (isWheelCall && legs.length === 1) {
          const wPnl = unitCoins * (St - wheelBasis);
          grossCash += wPnl;
          netCash += wPnl;
          if (St >= legs[0].strike) {
            wheelHolding = false;
          } else {
            wheelBasis = St;
          }
        }

        const cGross = cycleGrossCf + settleGross + perpRealizedGross;
        const cNet = cycleNetCf + settleNet + perpRealizedGross - cycleFee;
        grossCash += cGross;
        netCash += cNet;
        totalFees += cycleFee;
        totalFeeCapSavings += cycleCapSavings;
        totalSlippage += cycleSlip;
        tradeId++;
        trades.push({
          id: tradeId,
          entryTime: candles[iStart].time,
          exitTime: candles[iEnd].time,
          entryDate: fmtDate(candles[iStart].time, isHourly),
          exitDate: fmtDate(candles[iEnd].time, isHourly),
          entrySpot: S0,
          exitSpot: St,
          strikesSummary: labels.join(' / '),
          qtyContracts,
          grossPnl: cGross,
          fees: cycleFee,
          feeCapSavings: cycleCapSavings,
          slippage: cycleSlip,
          netPnl: cNet,
          returnOnCapitalPct: (cNet / initialCapital) * 100,
          exitReason: deltaHedgeBand !== null ? 'delta_hedge_expiry' : 'expiry',
        });
        const wValEnd = wheelHolding ? unitCoins * (St - wheelBasis) : 0;
        pushPoint(t, netCash + wValEnd, grossCash + wValEnd, netCash + wValEnd);
        break;
      }

      // Mark-to-market using MID (plus intrabar wick proxy for intracycle DD)
      let mtmMid = 0;
      let mtmWorst = 0;
      let netOptDelta = 0;
      const Lo = candles[t].low;
      const Hi = candles[t].high;
      for (const leg of legs) {
        const Tleg = Math.max(0, remDays + leg.extraDteDays) / 365;
        const ivLeg = skewAdjustedIv(ivNow, St, leg.strike, Math.max(Tleg, 1 / 365));
        const m = bsPrice(St, leg.strike, Tleg, ivLeg, leg.type);
        mtmMid += leg.qtyCoinsSigned * m;
        const mLo = bsPrice(Lo, leg.strike, Tleg, ivLeg, leg.type);
        const mHi = bsPrice(Hi, leg.strike, Tleg, ivLeg, leg.type);
        mtmWorst += leg.qtyCoinsSigned < 0 ? leg.qtyCoinsSigned * Math.max(mLo, mHi) : leg.qtyCoinsSigned * Math.min(mLo, mHi);
        if (deltaHedgeBand !== null) {
          netOptDelta += leg.qtyCoinsSigned * bsDelta(St, leg.strike, Tleg, ivLeg, leg.type);
        }
      }

      // Delta Hedge rebalance (on non-entry bars)
      if (deltaHedgeBand !== null && t > iStart && t < iEnd) {
        const netD = netOptDelta + perpCoins;
        if (Math.abs(netD) > deltaHedgeBand) {
          const targetP = -netOptDelta;
          const tradeQ = targetP - perpCoins;
          if (Math.abs(perpCoins) > 1e-12) perpRealizedGross += perpCoins * (St - perpAvgPx);
          perpCoins = targetP;
          perpAvgPx = St;
          cycleFee += calcPerpFee(Math.abs(tradeQ) * St, snapshot.perpTakerRate, includeGst);
        }
      }

      const unrealPerp = Math.abs(perpCoins) > 1e-12 ? perpCoins * (St - perpAvgPx) : 0;
      const wVal = wheelHolding ? unitCoins * (St - wheelBasis) : 0;
      const netEq = netCash + wVal + cycleNetCf + mtmMid + perpRealizedGross + unrealPerp - cycleFee;
      const grossEq = grossCash + wVal + cycleGrossCf + mtmMid + perpRealizedGross + unrealPerp;
      const intraEq = netCash + wVal + cycleNetCf + Math.min(mtmMid, mtmWorst) + perpRealizedGross + unrealPerp - cycleFee;
      pushPoint(t, netEq, grossEq, intraEq);

      // Stop-Loss / Take-Profit check
      if (t > iStart && t < iEnd && (stopLossMult !== null || takeProfitFrac !== null)) {
        let exitReason: 'stop_loss' | 'take_profit' | null = null;
        if (netCreditInit > 0) {
          if (stopLossMult !== null && -mtmMid >= stopLossMult * netCreditInit) exitReason = 'stop_loss';
          else if (takeProfitFrac !== null && netCreditInit + mtmMid >= takeProfitFrac * netCreditInit)
            exitReason = 'take_profit';
        } else if (netCreditInit < 0 && takeProfitFrac !== null) {
          const debit = Math.abs(netCreditInit);
          if (mtmMid - debit >= takeProfitFrac * debit) exitReason = 'take_profit';
        }

        if (exitReason !== null) {
          let closeGross = 0;
          let closeNet = 0;
          for (const leg of legs) {
            const Tleg = Math.max(0, remDays + leg.extraDteDays) / 365;
            const ivLeg = skewAdjustedIv(ivNow, St, leg.strike, Math.max(Tleg, 1 / 365));
            const mid = bsPrice(St, leg.strike, Tleg, ivLeg, leg.type);
            const absD = Math.abs(bsDelta(St, leg.strike, Tleg, ivLeg, leg.type));
            const hs = calcHalfSpread(mid, St, absD, remDays + leg.extraDteDays, liveAtmSpd, slipMult);
            const isCloseBuy = leg.qtyCoinsSigned < 0;
            const fill = isCloseBuy ? mid + hs : Math.max(0, mid - hs);
            closeGross += leg.qtyCoinsSigned * mid;
            closeNet += leg.qtyCoinsSigned * fill;
            cycleSlip += hs * Math.abs(leg.qtyCoinsSigned);
            const { fee, capSavings } = calcOptionFee(St, fill, Math.abs(leg.qtyCoinsSigned), feeRate, feeCapPct, includeGst, false);
            cycleFee += fee;
            cycleCapSavings += capSavings;
          }
          if (Math.abs(perpCoins) > 1e-12) {
            perpRealizedGross += perpCoins * (St - perpAvgPx);
            cycleFee += calcPerpFee(Math.abs(perpCoins) * St, snapshot.perpTakerRate, includeGst);
            perpCoins = 0;
          }
          const cGross = cycleGrossCf + closeGross + perpRealizedGross;
          const cNet = cycleNetCf + closeNet + perpRealizedGross - cycleFee;
          grossCash += cGross;
          netCash += cNet;
          totalFees += cycleFee;
          totalFeeCapSavings += cycleCapSavings;
          totalSlippage += cycleSlip;
          closedEarly = true;
          tradeId++;
          trades.push({
            id: tradeId,
            entryTime: candles[iStart].time,
            exitTime: candles[t].time,
            entryDate: fmtDate(candles[iStart].time, isHourly),
            exitDate: fmtDate(candles[t].time, isHourly),
            entrySpot: S0,
            exitSpot: St,
            strikesSummary: labels.join(' / '),
            qtyContracts,
            grossPnl: cGross,
            fees: cycleFee,
            feeCapSavings: cycleCapSavings,
            slippage: cycleSlip,
            netPnl: cNet,
            returnOnCapitalPct: (cNet / initialCapital) * 100,
            exitReason,
          });
          // Hold flat for remainder of cycle
          for (let k = t + 1; k <= iEnd; k++) {
            const wFlat = wheelHolding ? unitCoins * (candles[k].close - wheelBasis) : 0;
            pushPoint(k, netCash + wFlat, grossCash + wFlat, netCash + wFlat);
          }
          break;
        }
      }
    }
  }

  const yearsSpan = Math.max((candles[endIdx].time - candles[startIdx].time) / (365 * 86400), 1 / 365);
  const stats = computeRiskStats(netEqArr, intraEqArr, trades, initialCapital, yearsSpan, 365 * barsPerDay);
  const finalNet = netEqArr.length ? netEqArr[netEqArr.length - 1] : initialCapital;
  const finalGross = equityCurve.length ? equityCurve[equityCurve.length - 1].grossEquity : initialCapital;

  return {
    strategyId: params.strategyId,
    strategyName: catalogMeta.name,
    asset: snapshot.asset,
    expiryDte: params.expiryDte,
    qtyContracts,
    contractValue: snapshot.contractValue,
    notionalPerUnitUsd: unitCoins * candles[endIdx].close,
    initialCapitalUsd: initialCapital,
    dateRangeStart: fmtDate(candles[startIdx].time),
    dateRangeEnd: fmtDate(candles[endIdx].time),
    grossPnl: finalGross - initialCapital,
    totalFees,
    feeCapSavings: totalFeeCapSavings,
    totalSlippage,
    netPnl: finalNet - initialCapital,
    netReturnPct: stats.netRetPct,
    annualizedReturnPct: stats.annRetPct,
    maxDrawdownPct: stats.maxDd,
    intracycleMaxDrawdownPct: stats.intraMaxDd,
    sharpe: stats.sharpe,
    sortino: stats.sortino,
    calmar: stats.calmar,
    profitFactor: stats.profitFactor,
    winRatePct: stats.winRatePct,
    totalTrades: trades.length,
    avgTradePnl: stats.avgTradePnl,
    worstTradePnl: stats.worst,
    bestTradePnl: stats.best,
    estimatedMarginUsd: maxEstimatedMargin,
    equityCurve,
    trades,
    cyclesSkippedByFilter: cyclesSkipped,
    runtimeMs: Math.round(performance.now() - t0),
  };
}

export function runLeaderboard(
  snapshot: LiveOptionsSnapshot,
  baseParams: Omit<BacktestParams, 'strategyId'>
): LeaderboardRow[] {
  const rows: LeaderboardRow[] = [];
  for (const id of ALL_STRATEGY_IDS) {
    const meta = STRATEGY_BY_ID[id];
    const r = runOptionsBacktest(snapshot, { ...baseParams, strategyId: id });
    rows.push({
      strategyId: id,
      strategyName: meta.name,
      category: meta.category,
      riskProfile: meta.riskProfile,
      grossPnl: r.grossPnl,
      totalFees: r.totalFees,
      feeCapSavings: r.feeCapSavings,
      totalSlippage: r.totalSlippage,
      netPnl: r.netPnl,
      netReturnPct: r.netReturnPct,
      annualizedReturnPct: r.annualizedReturnPct,
      maxDrawdownPct: r.maxDrawdownPct,
      intracycleMaxDrawdownPct: r.intracycleMaxDrawdownPct,
      sharpe: r.sharpe,
      sortino: r.sortino,
      calmar: r.calmar,
      profitFactor: r.profitFactor,
      winRatePct: r.winRatePct,
      totalTrades: r.totalTrades,
      avgTradePnl: r.avgTradePnl,
      worstTradePnl: r.worstTradePnl,
      estimatedMarginUsd: r.estimatedMarginUsd,
    });
  }
  return rows.sort((a, b) => b.netPnl - a.netPnl);
}
