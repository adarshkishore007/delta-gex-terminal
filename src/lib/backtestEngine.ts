import {
  AssetSymbol,
  BacktestConfig,
  BacktestEquityPoint,
  BacktestMonthlyRow,
  BacktestSummary,
  BacktestTrade,
  CandlePoint,
  GammaRegime,
  SessionWindowStat,
} from '../types';
import { ASSETS } from './format';

export const DEFAULT_BACKTEST_CONFIG: BacktestConfig = {
  initialCapital: 10_000,
  riskPerTradePct: 1.5,
  feePctPerSide: 0.05, // Delta Exchange taker fee proxy (5 bps per side)
  strategyFilter: 'ALL',
};

function roundStrike(price: number, asset: AssetSymbol): number {
  const step = asset === 'BTC' ? 1000 : asset === 'ETH' ? 50 : 25;
  return Math.round(price / step) * step;
}

function calcAtrArray(candles: CandlePoint[], period = 14): number[] {
  const out = new Array<number>(candles.length).fill(0);
  if (candles.length <= period) return out;
  const trs: number[] = [0];
  for (let i = 1; i < candles.length; i++) {
    const c = candles[i];
    const p = candles[i - 1];
    trs.push(Math.max(c.high - c.low, Math.abs(c.high - p.close), Math.abs(c.low - p.close)));
  }
  let sum = 0;
  for (let i = 1; i <= period; i++) sum += trs[i];
  out[period] = sum / period;
  for (let i = period + 1; i < candles.length; i++) {
    out[i] = (out[i - 1] * (period - 1) + trs[i]) / period;
  }
  return out;
}

function calcEmaArray(values: number[], period: number): number[] {
  const out = new Array<number>(values.length).fill(0);
  if (values.length < period) return out;
  const k = 2 / (period + 1);
  let ema = values.slice(0, period).reduce((a, b) => a + b, 0) / period;
  out[period - 1] = ema;
  for (let i = period; i < values.length; i++) {
    ema = values[i] * k + ema * (1 - k);
    out[i] = ema;
  }
  return out;
}

function calcRsiArray(closes: number[], period = 14): number[] {
  const out = new Array<number>(closes.length).fill(50);
  if (closes.length <= period) return out;
  let gains = 0;
  let losses = 0;
  for (let i = 1; i <= period; i++) {
    const d = closes[i] - closes[i - 1];
    if (d >= 0) gains += d;
    else losses -= d;
  }
  let avgG = gains / period;
  let avgL = losses / period;
  out[period] = avgL === 0 ? 100 : 100 - 100 / (1 + avgG / avgL);
  for (let i = period + 1; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1];
    avgG = (avgG * (period - 1) + Math.max(d, 0)) / period;
    avgL = (avgL * (period - 1) + Math.max(-d, 0)) / period;
    out[i] = avgL === 0 ? 100 : 100 - 100 / (1 + avgG / avgL);
  }
  return out;
}

export function computeSessionStatsFromCandles(candles: CandlePoint[]): SessionWindowStat[] {
  const buckets = [
    { id: '00', label: 'Asia Open', utcWindow: '00:00–04:00 UTC', istWindow: '05:30–09:30 IST', hour: 0 },
    { id: '04', label: 'Asia Late', utcWindow: '04:00–08:00 UTC', istWindow: '09:30–13:30 IST', hour: 4 },
    { id: '08', label: 'London / Pre-Expiry', utcWindow: '08:00–12:00 UTC', istWindow: '13:30–17:30 IST', hour: 8 },
    { id: '12', label: 'EU/US Overlap', utcWindow: '12:00–16:00 UTC', istWindow: '17:30–21:30 IST', hour: 12 },
    { id: '16', label: 'US Afternoon', utcWindow: '16:00–20:00 UTC', istWindow: '21:30–01:30 IST', hour: 16 },
    { id: '20', label: 'Late US / Roll', utcWindow: '20:00–00:00 UTC', istWindow: '01:30–05:30 IST', hour: 20 },
  ];

  const statsMap = new Map<number, { ranges: number[]; rets: number[] }>();
  for (const b of buckets) statsMap.set(b.hour, { ranges: [], rets: [] });

  for (const c of candles) {
    const h = Math.floor(new Date(c.time * 1000).getUTCHours() / 4) * 4;
    const slot = statsMap.get(h);
    if (!slot || c.open <= 0) continue;
    slot.ranges.push(((c.high - c.low) / c.open) * 100);
    slot.rets.push(((c.close - c.open) / c.open) * 100);
  }

  const nowSlot = Math.floor(new Date().getUTCHours() / 4) * 4;
  const raw = buckets.map((b) => {
    const s = statsMap.get(b.hour)!;
    const avgRange = s.ranges.length ? s.ranges.reduce((a, x) => a + x, 0) / s.ranges.length : 0;
    const avgRet = s.rets.length ? s.rets.reduce((a, x) => a + x, 0) / s.rets.length : 0;
    return { ...b, avgRange, avgRet, count: s.ranges.length };
  });

  const sortedRanges = [...raw].map((x) => x.avgRange).sort((a, b) => a - b);
  const lowThresh = sortedRanges[1] ?? 0;
  const highThresh = sortedRanges[sortedRanges.length - 2] ?? 0;

  return raw.map((r) => {
    const rank: 'HIGH' | 'MEDIUM' | 'LOW' =
      r.avgRange >= highThresh ? 'HIGH' : r.avgRange <= lowThresh ? 'LOW' : 'MEDIUM';
    return {
      id: r.id,
      label: r.label,
      utcWindow: r.utcWindow,
      istWindow: r.istWindow,
      avgRangePct: Number(r.avgRange.toFixed(2)),
      avgReturnPct: Number(r.avgRet.toFixed(3)),
      volatilityRank: rank,
      recommendedStyle:
        rank === 'HIGH'
          ? 'Breakouts / Long Options / Momentum'
          : rank === 'LOW'
          ? 'Range Fade / Sell Call & Put Walls'
          : 'Balanced Support Bounce / Pullbacks',
      sampleBars: r.count,
      isActiveNow: r.hour === nowSlot,
    };
  });
}

// Run transparent 1-Year GEX Strategy Historical Candle Proxy Backtest
export function runGexBacktest(
  asset: AssetSymbol,
  candles: CandlePoint[],
  config: BacktestConfig = DEFAULT_BACKTEST_CONFIG
): BacktestSummary {
  const sessionStats = computeSessionStatsFromCandles(candles);
  const bestTradingWindow = [...sessionStats].sort((a, b) => b.avgRangePct - a.avgRangePct)[0] ?? null;

  if (candles.length < 60) {
    return {
      asset,
      startDate: '—',
      endDate: '—',
      daysCovered: 0,
      totalBars: candles.length,
      config,
      totalTrades: 0,
      primaryTradesCount: 0,
      wins: 0,
      losses: 0,
      winRatePct: 0,
      grossPnlUsd: 0,
      totalFeesUsd: 0,
      netPnlUsd: 0,
      netReturnPct: 0,
      profitFactor: 0,
      maxDrawdownPct: 0,
      maxDrawdownUsd: 0,
      avgRMultiple: 0,
      sharpeProxy: 0,
      bestTradeUsd: 0,
      worstTradeUsd: 0,
      avgHoldHours: 0,
      finalEquity: config.initialCapital,
      trades: [],
      primaryTrades: [],
      equityCurve: [],
      monthly: [],
      sessionStats,
      bestTradingWindow,
    };
  }

  const closes = candles.map((c) => c.close);
  const atrs = calcAtrArray(candles, 14);
  const ema20 = calcEmaArray(closes, 20);
  const ema50 = calcEmaArray(closes, 50);
  const rsi14 = calcRsiArray(closes, 14);

  let equity = config.initialCapital;
  let peakEquity = equity;
  let maxDdPct = 0;
  let maxDdUsd = 0;

  const trades: BacktestTrade[] = [];
  const equityCurve: BacktestEquityPoint[] = [];
  let tradeId = 1;

  // Track active position
  let active: {
    entryIdx: number;
    entryTime: number;
    entryPrice: number;
    direction: 'LONG' | 'SHORT';
    regime: GammaRegime;
    tag: string;
    title: string;
    isPrimary: boolean;
    stopLoss: number;
    target1: number;
    target2: number;
    qtyCoins: number;
    notionalUsd: number;
    proxyWallLevel: number;
    proxyFlipLevel: number;
    confidence: number;
  } | null = null;

  const warmup = 50;
  let cooldownUntil = warmup;

  for (let i = warmup; i < candles.length; i++) {
    const bar = candles[i];
    const dateStr = new Date(bar.time * 1000).toISOString().slice(0, 10);

    // 1. Check exit on active position
    if (active) {
      let exitPrice: number | null = null;
      let outcome: BacktestTrade['outcome'] | null = null;
      const barsHeld = i - active.entryIdx;

      if (active.direction === 'LONG') {
        // Conservative: stop checked first on ambiguous bar
        if (bar.low <= active.stopLoss) {
          exitPrice = active.stopLoss;
          outcome = 'LOSS_SL';
        } else if (bar.high >= active.target2) {
          exitPrice = active.target2;
          outcome = 'WIN_T2';
        } else if (barsHeld >= 24) {
          exitPrice = bar.close;
          outcome = bar.close >= active.entryPrice ? 'WIN_T1' : 'TIMEOUT';
        }
      } else {
        if (bar.high >= active.stopLoss) {
          exitPrice = active.stopLoss;
          outcome = 'LOSS_SL';
        } else if (bar.low <= active.target2) {
          exitPrice = active.target2;
          outcome = 'WIN_T2';
        } else if (barsHeld >= 24) {
          exitPrice = bar.close;
          outcome = bar.close <= active.entryPrice ? 'WIN_T1' : 'TIMEOUT';
        }
      }

      if (exitPrice != null && outcome != null) {
        const dirSign = active.direction === 'LONG' ? 1 : -1;
        const grossPnl = (exitPrice - active.entryPrice) * dirSign * active.qtyCoins;
        const feesUsd =
          (active.entryPrice + exitPrice) * active.qtyCoins * (config.feePctPerSide / 100);
        const netPnl = grossPnl - feesUsd;
        const riskPerUnit = Math.abs(active.entryPrice - active.stopLoss);
        const rMult = riskPerUnit > 0 ? ((exitPrice - active.entryPrice) * dirSign) / riskPerUnit : 0;

        equity += netPnl;
        peakEquity = Math.max(peakEquity, equity);
        const ddUsd = peakEquity - equity;
        const ddPct = peakEquity > 0 ? (ddUsd / peakEquity) * 100 : 0;
        if (ddPct > maxDdPct) maxDdPct = ddPct;
        if (ddUsd > maxDdUsd) maxDdUsd = ddUsd;

        trades.push({
          id: tradeId++,
          asset,
          entryTime: active.entryTime,
          exitTime: bar.time,
          entryDate: new Date(active.entryTime * 1000).toISOString().slice(0, 16).replace('T', ' '),
          exitDate: new Date(bar.time * 1000).toISOString().slice(0, 16).replace('T', ' '),
          direction: active.direction,
          regime: active.regime,
          tag: active.tag,
          title: active.title,
          isPrimary: active.isPrimary,
          entryPrice: active.entryPrice,
          stopLoss: active.stopLoss,
          target1: active.target1,
          target2: active.target2,
          exitPrice,
          outcome,
          qtyCoins: active.qtyCoins,
          notionalUsd: active.notionalUsd,
          grossPnlUsd: grossPnl,
          feesUsd,
          netPnlUsd: netPnl,
          returnPct: (netPnl / config.initialCapital) * 100,
          rMultiple: rMult,
          equityAfter: equity,
          barsHeld,
          proxyWallLevel: active.proxyWallLevel,
          proxyFlipLevel: active.proxyFlipLevel,
          confidence: active.confidence,
        });

        active = null;
        cooldownUntil = i + 2; // 8h cooldown between entries
      }
    }

    // Record equity snapshot daily or on every 6th 4h bar
    if (i % 6 === 0 || i === candles.length - 1) {
      const ddPct = peakEquity > 0 ? ((peakEquity - equity) / peakEquity) * 100 : 0;
      equityCurve.push({ time: bar.time, date: dateStr, equity: Number(equity.toFixed(2)), drawdownPct: Number(ddPct.toFixed(2)) });
    }

    if (active || i < cooldownUntil || i >= candles.length - 2) continue;

    // 2. Compute rolling GEX Proxy Levels from strictly PAST data (no lookahead!)
    const window48 = candles.slice(i - 48, i);
    const atr = atrs[i];
    if (atr <= 0) continue;

    const recentHigh = Math.max(...window48.map((c) => c.high));
    const recentLow = Math.min(...window48.map((c) => c.low));
    const callWallProxy = roundStrike(recentHigh, asset);
    const putWallProxy = roundStrike(recentLow, asset);

    // Proxy Gamma Flip: blend of EMA20 & EMA50 equilibrium
    const flipProxy = ema20[i] * 0.65 + ema50[i] * 0.35;
    const distToFlipPct = ((bar.close - flipProxy) / flipProxy) * 100;

    // Proxy realized volatility vs 48-bar median
    const atrPct = (atr / bar.close) * 100;
    const pastAtrPcts = window48.map((_, idx) => {
      const k = i - 48 + idx;
      return candles[k].close > 0 ? (atrs[k] / candles[k].close) * 100 : 0;
    });
    const avgAtrPct = pastAtrPcts.reduce((a, b) => a + b, 0) / pastAtrPcts.length;

    let regime: GammaRegime = 'POSITIVE_GAMMA';
    if (Math.abs(distToFlipPct) <= 0.65) {
      regime = 'FLIP_TRANSITION';
    } else if (bar.close < flipProxy && atrPct >= avgAtrPct * 0.95) {
      regime = 'NEGATIVE_GAMMA';
    } else if (bar.close > flipProxy && atrPct <= avgAtrPct * 1.18) {
      regime = 'POSITIVE_GAMMA';
    } else {
      regime = bar.close >= flipProxy ? 'POSITIVE_GAMMA' : 'NEGATIVE_GAMMA';
    }

    // Strategy signal generation
    const prev = candles[i - 1];
    const rsi = rsi14[i];
    let candidate: {
      direction: 'LONG' | 'SHORT';
      tag: string;
      title: string;
      isPrimary: boolean;
      stop: number;
      t1: number;
      t2: number;
      wall: number;
      confidence: number;
    } | null = null;

    if (regime === 'POSITIVE_GAMMA') {
      // Primary: Support bounce long near Flip / Put Wall on bullish close
      if (
        (bar.low <= flipProxy * 1.004 || bar.low <= putWallProxy + atr * 0.9) &&
        bar.close > bar.open &&
        rsi < 60
      ) {
        candidate = {
          direction: 'LONG',
          tag: 'GEX Bounce',
          title: 'Mean-Reversion Dip Buy (+γ Support)',
          isPrimary: true,
          stop: bar.close - atr * 1.5,
          t1: Math.min(callWallProxy, bar.close + atr * 1.6),
          t2: bar.close + atr * 2.8,
          wall: putWallProxy,
          confidence: Math.min(90, 66 + (rsi < 45 ? 10 : 0) + (bar.close > ema50[i] ? 6 : 0)),
        };
      }
      // Secondary: Call wall fade short
      else if (bar.high >= callWallProxy - atr * 0.7 && bar.close < bar.open && rsi > 62) {
        candidate = {
          direction: 'SHORT',
          tag: 'Wall Fade',
          title: 'Call Wall Fade (Overhead Supply)',
          isPrimary: false,
          stop: bar.close + atr * 1.4,
          t1: flipProxy,
          t2: bar.close - atr * 2.5,
          wall: callWallProxy,
          confidence: Math.min(86, 62 + (rsi > 68 ? 10 : 0)),
        };
      }
    } else if (regime === 'NEGATIVE_GAMMA') {
      // Primary: Momentum breakdown short
      if (bar.close < prev.low && bar.close < ema20[i] && rsi < 52 && rsi > 24) {
        candidate = {
          direction: 'SHORT',
          tag: 'Momentum',
          title: 'Negative Gamma Breakdown Short',
          isPrimary: true,
          stop: bar.close + atr * 1.5,
          t1: bar.close - atr * 1.8,
          t2: bar.close - atr * 3.0,
          wall: putWallProxy,
          confidence: Math.min(88, 65 + (bar.close < ema50[i] ? 9 : 0)),
        };
      }
      // Secondary: Oversold reflex bounce near deep put wall
      else if (bar.low <= putWallProxy + atr * 0.5 && rsi < 31 && bar.close > bar.open) {
        candidate = {
          direction: 'LONG',
          tag: 'Counter-Trend',
          title: 'Put Wall Exhaustion Bounce',
          isPrimary: false,
          stop: bar.close - atr * 1.3,
          t1: flipProxy,
          t2: bar.close + atr * 2.6,
          wall: putWallProxy,
          confidence: 61,
        };
      }
    } else {
      // FLIP_TRANSITION: breakout above or breakdown below Flip
      if (prev.close <= flipProxy && bar.close > flipProxy + atr * 0.2 && bar.close > bar.open) {
        candidate = {
          direction: 'LONG',
          tag: 'Flip Trigger',
          title: 'Gamma Flip Reclaim Long',
          isPrimary: true,
          stop: flipProxy - atr * 1.1,
          t1: bar.close + atr * 1.7,
          t2: bar.close + atr * 2.9,
          wall: callWallProxy,
          confidence: 70,
        };
      } else if (prev.close >= flipProxy && bar.close < flipProxy - atr * 0.2 && bar.close < bar.open) {
        candidate = {
          direction: 'SHORT',
          tag: 'Flip Break',
          title: 'Gamma Flip Breakdown Short',
          isPrimary: true,
          stop: flipProxy + atr * 1.1,
          t1: bar.close - atr * 1.7,
          t2: bar.close - atr * 2.9,
          wall: putWallProxy,
          confidence: 70,
        };
      }
    }

    if (!candidate) continue;

    // Apply user strategy filter
    if (config.strategyFilter === 'PRIMARY_ONLY' && !candidate.isPrimary) continue;
    if (config.strategyFilter === 'POS_GAMMA' && regime !== 'POSITIVE_GAMMA') continue;
    if (config.strategyFilter === 'NEG_GAMMA' && regime !== 'NEGATIVE_GAMMA') continue;

    const nextOpen = candles[i + 1].open;
    const riskDist = Math.abs(nextOpen - candidate.stop);
    if (riskDist <= 0 || riskDist / nextOpen > 0.08) continue;

    const riskUsd = Math.max(equity, config.initialCapital * 0.2) * (config.riskPerTradePct / 100);
    const qtyCoins = riskUsd / riskDist;
    const notionalUsd = Math.min(qtyCoins * nextOpen, equity * 5); // cap leverage at 5x
    const cappedQty = notionalUsd / nextOpen;

    active = {
      entryIdx: i + 1,
      entryTime: candles[i + 1].time,
      entryPrice: nextOpen,
      direction: candidate.direction,
      regime,
      tag: candidate.tag,
      title: candidate.title,
      isPrimary: candidate.isPrimary,
      stopLoss: candidate.stop,
      target1: candidate.t1,
      target2: candidate.t2,
      qtyCoins: cappedQty,
      notionalUsd,
      proxyWallLevel: candidate.wall,
      proxyFlipLevel: flipProxy,
      confidence: candidate.confidence,
    };
  }

  const wins = trades.filter((t) => t.netPnlUsd > 0);
  const losses = trades.filter((t) => t.netPnlUsd <= 0);
  const grossWin = wins.reduce((s, t) => s + t.netPnlUsd, 0);
  const grossLoss = Math.abs(losses.reduce((s, t) => s + t.netPnlUsd, 0));
  const profitFactor = grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? 9.99 : 0;
  const grossPnlUsd = trades.reduce((s, t) => s + t.grossPnlUsd, 0);
  const totalFeesUsd = trades.reduce((s, t) => s + t.feesUsd, 0);
  const netPnlUsd = trades.reduce((s, t) => s + t.netPnlUsd, 0);
  const netReturnPct = (netPnlUsd / config.initialCapital) * 100;
  const avgR = trades.length ? trades.reduce((s, t) => s + t.rMultiple, 0) / trades.length : 0;
  const avgHoldHours = trades.length
    ? (trades.reduce((s, t) => s + t.barsHeld, 0) / trades.length) * 4
    : 0;

  // Sharpe-like approximation from trade returns
  const rets = trades.map((t) => t.returnPct);
  const meanRet = rets.length ? rets.reduce((a, b) => a + b, 0) / rets.length : 0;
  const stdRet = rets.length > 1
    ? Math.sqrt(rets.reduce((s, r) => s + (r - meanRet) ** 2, 0) / (rets.length - 1))
    : 0;
  const daysCovered = Math.round((candles[candles.length - 1].time - candles[0].time) / 86_400);
  const tradesPerYear = daysCovered > 0 ? (trades.length / daysCovered) * 365 : trades.length;
  const sharpeProxy = stdRet > 0 ? (meanRet / stdRet) * Math.sqrt(Math.max(tradesPerYear, 1)) : 0;

  // Monthly aggregation
  const monthMap = new Map<string, BacktestMonthlyRow>();
  for (const t of trades) {
    const m = t.exitDate.slice(0, 7);
    const cur = monthMap.get(m) || { month: m, trades: 0, wins: 0, netPnlUsd: 0, returnPct: 0 };
    cur.trades += 1;
    if (t.netPnlUsd > 0) cur.wins += 1;
    cur.netPnlUsd += t.netPnlUsd;
    cur.returnPct += t.returnPct;
    monthMap.set(m, cur);
  }
  const monthly = Array.from(monthMap.values()).sort((a, b) => a.month.localeCompare(b.month));

  const primaryTrades = trades.filter((t) => t.isPrimary);

  return {
    asset,
    startDate: new Date(candles[0].time * 1000).toISOString().slice(0, 10),
    endDate: new Date(candles[candles.length - 1].time * 1000).toISOString().slice(0, 10),
    daysCovered,
    totalBars: candles.length,
    config,
    totalTrades: trades.length,
    primaryTradesCount: primaryTrades.length,
    wins: wins.length,
    losses: losses.length,
    winRatePct: trades.length ? (wins.length / trades.length) * 100 : 0,
    grossPnlUsd,
    totalFeesUsd,
    netPnlUsd,
    netReturnPct,
    profitFactor,
    maxDrawdownPct: maxDdPct,
    maxDrawdownUsd: maxDdUsd,
    avgRMultiple: avgR,
    sharpeProxy,
    bestTradeUsd: trades.length ? Math.max(...trades.map((t) => t.netPnlUsd)) : 0,
    worstTradeUsd: trades.length ? Math.min(...trades.map((t) => t.netPnlUsd)) : 0,
    avgHoldHours,
    finalEquity: equity,
    trades,
    primaryTrades,
    equityCurve,
    monthly,
    sessionStats,
    bestTradingWindow,
  };
}

export function exportBacktestCsv(trades: BacktestTrade[], asset: AssetSymbol, label = 'all') {
  const headers = [
    'ID',
    'Asset',
    'Entry_UTC',
    'Exit_UTC',
    'Direction',
    'Regime',
    'Primary',
    'Tag',
    'Entry_Price',
    'Stop_Loss',
    'Target_2',
    'Exit_Price',
    'Outcome',
    'Gross_PnL_USD',
    'Fees_USD',
    'Net_PnL_USD',
    'Return_Pct',
    'R_Multiple',
    'Equity_After',
    'Hold_Hours',
  ];
  const dec = ASSETS[asset].priceDecimals;
  const rows = trades.map((t) => [
    t.id,
    t.asset,
    t.entryDate,
    t.exitDate,
    t.direction,
    t.regime,
    t.isPrimary ? 'YES' : 'NO',
    `"${t.tag}"`,
    t.entryPrice.toFixed(dec),
    t.stopLoss.toFixed(dec),
    t.target2.toFixed(dec),
    t.exitPrice.toFixed(dec),
    t.outcome,
    t.grossPnlUsd.toFixed(2),
    t.feesUsd.toFixed(2),
    t.netPnlUsd.toFixed(2),
    t.returnPct.toFixed(2),
    t.rMultiple.toFixed(2),
    t.equityAfter.toFixed(2),
    t.barsHeld * 4,
  ]);
  const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${asset}_GEX_1Y_Backtest_${label}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
