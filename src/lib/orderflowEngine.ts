import { AssetSymbol, CandlePoint } from '../types';
import { ASSETS, fmtPrice } from './format';
import { LiveTradePrint, OiCandle } from './orderflowApi';

export interface VolumeSpikeBar {
  time: number;
  dateLabel: string;
  price: number;
  open: number;
  high: number;
  low: number;
  volume: number;
  avgVolume: number;
  ratio: number; // e.g. 2.8x
  side: 'BUY_SPIKE' | 'SELL_SPIKE';
  distancePct: number;
}

export interface BigTradeLiveSetup {
  id: string;
  asset: AssetSymbol;
  time: number;
  dateLabel: string;
  mode: 'FOLLOW' | 'FADE';
  direction: 'LONG' | 'SHORT';
  side: 'BUY_SPIKE' | 'SELL_SPIKE';
  volRatio: number;
  title: string;
  entryLow: number;
  entryHigh: number;
  stopLoss: number;
  target1: number;
  target2: number;
  rr: number;
  trigger: string;
  rationale: string;
}

export type BigTradesStrategyMode = 'FOLLOW' | 'FADE';

export interface BigTradesBacktestTrade {
  id: number;
  asset: AssetSymbol;
  entryDate: string;
  exitDate: string;
  entryTime: number;
  spikeSide: 'BUY_SPIKE' | 'SELL_SPIKE';
  mode: BigTradesStrategyMode;
  direction: 'LONG' | 'SHORT';
  volRatio: number;
  entryPrice: number;
  stopLoss: number;
  target1: number;
  target2: number;
  exitPrice: number;
  outcome: 'WIN_T2' | 'WIN_T1' | 'LOSS_SL' | 'TIMEOUT';
  grossPnlUsd: number;
  feesUsd: number;
  netPnlUsd: number;
  returnPct: number;
  rMultiple: number;
  equityAfter: number;
  barsHeld: number;
}

export interface BigTradesBacktestSummary {
  asset: AssetSymbol;
  mode: BigTradesStrategyMode;
  startDate: string;
  endDate: string;
  daysCovered: number;
  totalBars: number;
  initialCapital: number;
  finalEquity: number;
  totalTrades: number;
  wins: number;
  losses: number;
  winRatePct: number;
  netPnlUsd: number;
  netReturnPct: number;
  totalFeesUsd: number;
  profitFactor: number;
  maxDrawdownPct: number;
  avgRMultiple: number;
  bestTradeUsd: number;
  worstTradeUsd: number;
  trades: BigTradesBacktestTrade[];
  equityCurve: Array<{ date: string; equity: number }>;
  monthly: Array<{ month: string; netPnlUsd: number; trades: number; wins: number }>;
}

export interface AbsorptionZone {
  id: string;
  asset: AssetSymbol;
  time: number;
  dateLabel: string;
  type: 'BULLISH' | 'BEARISH'; // Bullish = bids absorbed heavy sells; Bearish = asks absorbed heavy buys
  zoneLow: number;
  zoneHigh: number;
  midPrice: number;
  wickExtreme: number;
  volume: number;
  volRatio: number; // relative to 20-bar avg
  bodyRatio: number; // 0..1
  wickPct: number; // rejection wick share of bar range
  deltaProxy: number; // signed volume proxy
  status: 'ACTIVE' | 'RETESTED' | 'BROKEN';
  strengthScore: number; // 50-98
  distancePct: number;
}

export interface AbsorptionTradeSetup {
  id: string;
  zoneId: string;
  asset: AssetSymbol;
  direction: 'LONG' | 'SHORT';
  title: string;
  zoneStatus: AbsorptionZone['status'];
  entryLow: number;
  entryHigh: number;
  stopLoss: number;
  target1: number;
  target2: number;
  rr: number;
  confidence: number;
  volRatio: number;
  trigger: string;
  rationale: string;
}

export interface OrderflowBarMetric {
  time: number;
  dateShort: string;
  close: number;
  volume: number;
  barDelta: number; // signed volume delta proxy
  cvd: number; // cumulative volume delta proxy
  oi: number | null;
  oiChangePct: number | null;
  priceChangePct: number;
  isVolSpike: boolean;
  absorptionType: 'BULLISH' | 'BEARISH' | null;
}

export interface SuddenFlowEvent {
  id: string;
  time: number;
  timeLabel: string;
  kind: 'OI_SURGE' | 'OI_DROP' | 'CVD_BURST' | 'ABSORPTION_DIV';
  classification:
    | 'LONG BUILDUP'
    | 'SHORT BUILDUP'
    | 'SHORT COVERING'
    | 'LONG LIQUIDATION'
    | 'BID ABSORPTION'
    | 'ASK ABSORPTION';
  severity: 'EXTREME' | 'HIGH' | 'MEDIUM';
  price: number;
  priceChangePct: number;
  oiChangePct: number | null;
  cvdRatio: number; // bar |delta| / avg |delta|
  detail: string;
}

export interface AbsorptionBacktestTrade {
  id: number;
  asset: AssetSymbol;
  entryDate: string;
  exitDate: string;
  entryTime: number;
  type: 'BULLISH' | 'BEARISH';
  direction: 'LONG' | 'SHORT';
  entryPrice: number;
  stopLoss: number;
  target1: number;
  target2: number;
  exitPrice: number;
  outcome: 'WIN_T2' | 'WIN_T1' | 'LOSS_SL' | 'TIMEOUT';
  volRatio: number;
  grossPnlUsd: number;
  feesUsd: number;
  netPnlUsd: number;
  returnPct: number;
  rMultiple: number;
  equityAfter: number;
  barsHeld: number;
}

export interface AbsorptionBacktestSummary {
  asset: AssetSymbol;
  startDate: string;
  endDate: string;
  daysCovered: number;
  totalBars: number;
  initialCapital: number;
  finalEquity: number;
  totalTrades: number;
  wins: number;
  losses: number;
  winRatePct: number;
  netPnlUsd: number;
  netReturnPct: number;
  totalFeesUsd: number;
  profitFactor: number;
  maxDrawdownPct: number;
  avgRMultiple: number;
  bestTradeUsd: number;
  worstTradeUsd: number;
  trades: AbsorptionBacktestTrade[];
  equityCurve: Array<{ date: string; equity: number }>;
  monthly: Array<{ month: string; netPnlUsd: number; trades: number; wins: number }>;
}

export interface OrderflowAnalysis {
  asset: AssetSymbol;
  spot: number;
  bars: OrderflowBarMetric[];
  spikes: VolumeSpikeBar[];
  absorptionZones: AbsorptionZone[];
  activeBullishZone: AbsorptionZone | null;
  activeBearishZone: AbsorptionZone | null;
  setups: AbsorptionTradeSetup[];
  bigTradeSetups: BigTradeLiveSetup[];
  suddenEvents: SuddenFlowEvent[];
  latestOi: number | null;
  oi24hChangePct: number | null;
  cvd24hNet: number;
  tickBuyUsd: number;
  tickSellUsd: number;
  tickDeltaUsd: number;
  tickBuySharePct: number;
  whaleCount: number;
  avgAtr: number;
}

function calcAtr(candles: CandlePoint[], period = 14): number {
  if (candles.length <= period) return candles[candles.length - 1]?.close * 0.005 || 1;
  let sum = 0;
  for (let i = candles.length - period; i < candles.length; i++) {
    const c = candles[i];
    const p = candles[i - 1];
    sum += Math.max(c.high - c.low, Math.abs(c.high - p.close), Math.abs(c.low - p.close));
  }
  return sum / period;
}

function fmtShortDate(unixSec: number): string {
  const d = new Date(unixSec * 1000);
  return d.toISOString().slice(5, 16).replace('T', ' ');
}

export function analyzeOrderflow(
  asset: AssetSymbol,
  candles: CandlePoint[],
  oiCandles: OiCandle[],
  trades: LiveTradePrint[],
  volThreshold = 2.2
): OrderflowAnalysis {
  const spot = candles[candles.length - 1]?.close || trades[0]?.price || 0;
  const avgAtr = calcAtr(candles, 14);

  // Index OI candles by timestamp (nearest match)
  const oiMap = new Map<number, OiCandle>();
  for (const o of oiCandles) oiMap.set(o.time, o);

  const spikes: VolumeSpikeBar[] = [];
  const rawZones: AbsorptionZone[] = [];
  const bars: OrderflowBarMetric[] = [];
  const suddenEvents: SuddenFlowEvent[] = [];

  let runningCvd = 0;
  let lastOi: number | null = null;
  const absDeltas: number[] = [];

  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    const range = Math.max(c.high - c.low, 1e-9);
    const body = Math.abs(c.close - c.open);
    const bodyRatio = body / range;
    const upperWick = c.high - Math.max(c.open, c.close);
    const lowerWick = Math.min(c.open, c.close) - c.low;
    const upperWickPct = (upperWick / range) * 100;
    const lowerWickPct = (lowerWick / range) * 100;

    // Close Location Value (CLV) orderflow delta proxy (-1 to +1)
    const clv = (c.close - c.low - (c.high - c.close)) / range;
    const barDelta = clv * c.volume;
    runningCvd += barDelta;
    absDeltas.push(Math.abs(barDelta));

    // Rolling 20-bar volume average
    const winStart = Math.max(0, i - 20);
    const prevVols = candles.slice(winStart, i).map((x) => x.volume);
    const avgVol = prevVols.length ? prevVols.reduce((a, b) => a + b, 0) / prevVols.length : c.volume;
    const volRatio = avgVol > 0 ? c.volume / avgVol : 1;
    const isVolSpike = i >= 10 && volRatio >= volThreshold;

    const prevClose = i > 0 ? candles[i - 1].close : c.open;
    const priceChangePct = prevClose > 0 ? ((c.close - prevClose) / prevClose) * 100 : 0;

    // OI alignment
    const oiBar = oiMap.get(c.time);
    const oiVal: number | null = oiBar ? oiBar.close : lastOi;
    const oiChangePct =
      oiBar && oiBar.open > 0
        ? ((oiBar.close - oiBar.open) / oiBar.open) * 100
        : oiVal != null && lastOi != null && lastOi > 0
        ? ((oiVal - lastOi) / lastOi) * 100
        : null;
    if (oiVal != null) lastOi = oiVal;

    // Big volume spike tracking
    if (isVolSpike) {
      spikes.push({
        time: c.time,
        dateLabel: fmtShortDate(c.time),
        price: c.close,
        open: c.open,
        high: c.high,
        low: c.low,
        volume: c.volume,
        avgVolume: avgVol,
        ratio: Number(volRatio.toFixed(2)),
        side: c.close >= c.open ? 'BUY_SPIKE' : 'SELL_SPIKE',
        distancePct: spot > 0 ? ((c.close - spot) / spot) * 100 : 0,
      });
    }

    // Absorption Detection: High Volume + Tight Body OR Strong Rejection Wick
    let absorptionType: 'BULLISH' | 'BEARISH' | null = null;
    if (i >= 15 && volRatio >= Math.max(1.6, volThreshold * 0.85)) {
      const bullAbsorb =
        (lowerWickPct >= 38 || (bodyRatio <= 0.36 && clv > -0.15)) &&
        (c.close - c.low) / range >= 0.48;
      const bearAbsorb =
        (upperWickPct >= 38 || (bodyRatio <= 0.36 && clv < 0.15)) &&
        (c.high - c.close) / range >= 0.48;

      if (bullAbsorb && (!bearAbsorb || lowerWickPct >= upperWickPct)) {
        absorptionType = 'BULLISH';
        const zoneLow = c.low;
        const zoneHigh = Math.min(c.high, Math.max(c.open, c.close, c.low + range * 0.45));
        const score = Math.round(
          Math.min(98, 55 + Math.min(25, (volRatio - 1.4) * 12) + Math.min(18, lowerWickPct * 0.32))
        );
        rawZones.push({
          id: `abs-bull-${c.time}`,
          asset,
          time: c.time,
          dateLabel: fmtShortDate(c.time),
          type: 'BULLISH',
          zoneLow,
          zoneHigh,
          midPrice: (zoneLow + zoneHigh) / 2,
          wickExtreme: c.low,
          volume: c.volume,
          volRatio: Number(volRatio.toFixed(2)),
          bodyRatio: Number(bodyRatio.toFixed(2)),
          wickPct: Math.round(lowerWickPct),
          deltaProxy: barDelta,
          status: 'ACTIVE',
          strengthScore: score,
          distancePct: spot > 0 ? (((zoneLow + zoneHigh) / 2 - spot) / spot) * 100 : 0,
        });
      } else if (bearAbsorb) {
        absorptionType = 'BEARISH';
        const zoneHigh = c.high;
        const zoneLow = Math.max(c.low, Math.min(c.open, c.close, c.high - range * 0.45));
        const score = Math.round(
          Math.min(98, 55 + Math.min(25, (volRatio - 1.4) * 12) + Math.min(18, upperWickPct * 0.32))
        );
        rawZones.push({
          id: `abs-bear-${c.time}`,
          asset,
          time: c.time,
          dateLabel: fmtShortDate(c.time),
          type: 'BEARISH',
          zoneLow,
          zoneHigh,
          midPrice: (zoneLow + zoneHigh) / 2,
          wickExtreme: c.high,
          volume: c.volume,
          volRatio: Number(volRatio.toFixed(2)),
          bodyRatio: Number(bodyRatio.toFixed(2)),
          wickPct: Math.round(upperWickPct),
          deltaProxy: barDelta,
          status: 'ACTIVE',
          strengthScore: score,
          distancePct: spot > 0 ? (((zoneLow + zoneHigh) / 2 - spot) / spot) * 100 : 0,
        });
      }
    }

    // Sudden OI & CVD Event Scanner (last 4 days of bars)
    const prevDeltas = absDeltas.slice(Math.max(0, i - 20), i);
    const avgAbsDelta = prevDeltas.length ? prevDeltas.reduce((a, b) => a + b, 0) / prevDeltas.length : 1;
    const cvdRatio = avgAbsDelta > 0 ? Math.abs(barDelta) / avgAbsDelta : 1;

    if (i >= candles.length - 280) {
      const oiTrig = oiChangePct != null && Math.abs(oiChangePct) >= 0.75;
      const cvdTrig = cvdRatio >= Math.max(2.3, volThreshold * 1.05);

      if (oiTrig && oiChangePct != null) {
        const upPx = priceChangePct >= 0;
        const upOi = oiChangePct > 0;
        const classification: SuddenFlowEvent['classification'] =
          upPx && upOi
            ? 'LONG BUILDUP'
            : !upPx && upOi
            ? 'SHORT BUILDUP'
            : upPx && !upOi
            ? 'SHORT COVERING'
            : 'LONG LIQUIDATION';
        const severity: SuddenFlowEvent['severity'] =
          Math.abs(oiChangePct) >= 2.2 ? 'EXTREME' : Math.abs(oiChangePct) >= 1.3 ? 'HIGH' : 'MEDIUM';

        suddenEvents.push({
          id: `oi-${c.time}`,
          time: c.time,
          timeLabel: fmtShortDate(c.time),
          kind: upOi ? 'OI_SURGE' : 'OI_DROP',
          classification,
          severity,
          price: c.close,
          priceChangePct,
          oiChangePct,
          cvdRatio: Number(cvdRatio.toFixed(2)),
          detail: `OI ${upOi ? '+' : ''}${oiChangePct.toFixed(2)}% while price moved ${priceChangePct >= 0 ? '+' : ''}${priceChangePct.toFixed(2)}% (${volRatio.toFixed(1)}× vol)`,
        });
      } else if (absorptionType) {
        suddenEvents.push({
          id: `abs-ev-${c.time}`,
          time: c.time,
          timeLabel: fmtShortDate(c.time),
          kind: 'ABSORPTION_DIV',
          classification: absorptionType === 'BULLISH' ? 'BID ABSORPTION' : 'ASK ABSORPTION',
          severity: volRatio >= 3.2 ? 'EXTREME' : volRatio >= 2.4 ? 'HIGH' : 'MEDIUM',
          price: c.close,
          priceChangePct,
          oiChangePct,
          cvdRatio: Number(cvdRatio.toFixed(2)),
          detail: `${volRatio.toFixed(2)}× volume absorbed with ${absorptionType === 'BULLISH' ? Math.round(lowerWickPct) + '% lower' : Math.round(upperWickPct) + '% upper'} wick rejection`,
        });
      } else if (cvdTrig) {
        suddenEvents.push({
          id: `cvd-${c.time}`,
          time: c.time,
          timeLabel: fmtShortDate(c.time),
          kind: 'CVD_BURST',
          classification: barDelta >= 0 ? 'LONG BUILDUP' : 'SHORT BUILDUP',
          severity: cvdRatio >= 4.0 ? 'EXTREME' : cvdRatio >= 3.0 ? 'HIGH' : 'MEDIUM',
          price: c.close,
          priceChangePct,
          oiChangePct,
          cvdRatio: Number(cvdRatio.toFixed(2)),
          detail: `CVD surge ${cvdRatio.toFixed(2)}× avg (${barDelta >= 0 ? 'Buy' : 'Sell'} aggression, price ${priceChangePct >= 0 ? '+' : ''}${priceChangePct.toFixed(2)}%)`,
        });
      }
    }

    bars.push({
      time: c.time,
      dateShort: fmtShortDate(c.time),
      close: c.close,
      volume: c.volume,
      barDelta,
      cvd: runningCvd,
      oi: oiVal,
      oiChangePct,
      priceChangePct,
      isVolSpike,
      absorptionType,
    });
  }

  // Evaluate status (ACTIVE / RETESTED / BROKEN) of each absorption zone using subsequent candles
  for (const z of rawZones) {
    const startIdx = candles.findIndex((c) => c.time === z.time);
    let retested = false;
    let broken = false;
    for (let j = startIdx + 1; j < candles.length; j++) {
      const bar = candles[j];
      if (z.type === 'BULLISH') {
        if (bar.close < z.zoneLow) {
          broken = true;
          break;
        }
        if (bar.low <= z.zoneHigh && bar.low >= z.zoneLow) retested = true;
      } else {
        if (bar.close > z.zoneHigh) {
          broken = true;
          break;
        }
        if (bar.high >= z.zoneLow && bar.high <= z.zoneHigh) retested = true;
      }
    }
    z.status = broken ? 'BROKEN' : retested ? 'RETESTED' : 'ACTIVE';
  }

  // Sort zones newest & strongest first, keep unmitigated active/retested prominent
  const sortedZones = [...rawZones].sort((a, b) => {
    const aRank = a.status === 'ACTIVE' ? 2 : a.status === 'RETESTED' ? 1 : 0;
    const bRank = b.status === 'ACTIVE' ? 2 : b.status === 'RETESTED' ? 1 : 0;
    if (aRank !== bRank) return bRank - aRank;
    return b.time - a.time;
  });

  const activeBullishZone =
    sortedZones.find((z) => z.type === 'BULLISH' && z.status !== 'BROKEN' && z.zoneLow <= spot * 1.015) ||
    sortedZones.find((z) => z.type === 'BULLISH' && z.status !== 'BROKEN') ||
    null;

  const activeBearishZone =
    sortedZones.find((z) => z.type === 'BEARISH' && z.status !== 'BROKEN' && z.zoneHigh >= spot * 0.985) ||
    sortedZones.find((z) => z.type === 'BEARISH' && z.status !== 'BROKEN') ||
    null;

  // Build trade suggestions directly from active absorption zones
  const setups: AbsorptionTradeSetup[] = [];
  const calcRR = (entry: number, stop: number, target: number) => {
    const r = Math.abs(entry - stop);
    return r > 0 ? Number((Math.abs(target - entry) / r).toFixed(2)) : 0;
  };

  if (activeBullishZone) {
    const z = activeBullishZone;
    const entryMid = (z.zoneLow + z.zoneHigh) / 2;
    const stop = z.zoneLow - Math.max(avgAtr * 0.65, spot * 0.0025);
    const t1 = activeBearishZone && activeBearishZone.zoneLow > entryMid * 1.004
      ? activeBearishZone.zoneLow
      : entryMid + Math.max(avgAtr * 2.2, (entryMid - stop) * 1.6);
    const t2 = activeBearishZone && activeBearishZone.zoneHigh > t1
      ? activeBearishZone.zoneHigh
      : entryMid + Math.max(avgAtr * 3.6, (entryMid - stop) * 2.6);
    setups.push({
      id: `setup-${z.id}`,
      zoneId: z.id,
      asset,
      direction: 'LONG',
      title: `Bid Absorption Demand Retest (${fmtPrice(z.midPrice, asset)})`,
      zoneStatus: z.status,
      entryLow: z.zoneLow,
      entryHigh: z.zoneHigh,
      stopLoss: stop,
      target1: t1,
      target2: t2,
      rr: calcRR(entryMid, stop, t2),
      confidence: z.strengthScore,
      volRatio: z.volRatio,
      trigger: `Price dips into ${fmtPrice(z.zoneLow, asset)}–${fmtPrice(z.zoneHigh, asset)} and closes bullish with lower-wick rejection`,
      rationale: `${z.volRatio}× average volume was absorbed by passive bids (${z.wickPct}% lower wick) on ${z.dateLabel}. Defense of this pocket favors rotation toward opposing supply.`,
    });
  }

  if (activeBearishZone) {
    const z = activeBearishZone;
    const entryMid = (z.zoneLow + z.zoneHigh) / 2;
    const stop = z.zoneHigh + Math.max(avgAtr * 0.65, spot * 0.0025);
    const t1 = activeBullishZone && activeBullishZone.zoneHigh < entryMid * 0.996
      ? activeBullishZone.zoneHigh
      : entryMid - Math.max(avgAtr * 2.2, (stop - entryMid) * 1.6);
    const t2 = activeBullishZone && activeBullishZone.zoneLow < t1
      ? activeBullishZone.zoneLow
      : entryMid - Math.max(avgAtr * 3.6, (stop - entryMid) * 2.6);
    setups.push({
      id: `setup-${z.id}`,
      zoneId: z.id,
      asset,
      direction: 'SHORT',
      title: `Ask Absorption Supply Fade (${fmtPrice(z.midPrice, asset)})`,
      zoneStatus: z.status,
      entryLow: z.zoneLow,
      entryHigh: z.zoneHigh,
      stopLoss: stop,
      target1: t1,
      target2: t2,
      rr: calcRR(entryMid, stop, t2),
      confidence: z.strengthScore,
      volRatio: z.volRatio,
      trigger: `Price spikes into ${fmtPrice(z.zoneLow, asset)}–${fmtPrice(z.zoneHigh, asset)} and rejects below ${fmtPrice(z.zoneLow, asset)}`,
      rationale: `${z.volRatio}× average volume was absorbed by passive asks (${z.wickPct}% upper wick) on ${z.dateLabel}. Trapped breakout buyers fuel mean-reversion downside.`,
    });
  }

  // Secondary unmitigated zones
  const extraZones = sortedZones
    .filter((z) => z.status !== 'BROKEN' && z.id !== activeBullishZone?.id && z.id !== activeBearishZone?.id)
    .slice(0, 1);
  for (const z of extraZones) {
    const isLong = z.type === 'BULLISH';
    const entryMid = z.midPrice;
    const stop = isLong
      ? z.zoneLow - Math.max(avgAtr * 0.65, spot * 0.0025)
      : z.zoneHigh + Math.max(avgAtr * 0.65, spot * 0.0025);
    const risk = Math.abs(entryMid - stop);
    setups.push({
      id: `setup-${z.id}`,
      zoneId: z.id,
      asset,
      direction: isLong ? 'LONG' : 'SHORT',
      title: isLong
        ? `Secondary Bid Absorption (${fmtPrice(z.midPrice, asset)})`
        : `Secondary Ask Absorption (${fmtPrice(z.midPrice, asset)})`,
      zoneStatus: z.status,
      entryLow: z.zoneLow,
      entryHigh: z.zoneHigh,
      stopLoss: stop,
      target1: isLong ? entryMid + risk * 1.5 : entryMid - risk * 1.5,
      target2: isLong ? entryMid + risk * 2.5 : entryMid - risk * 2.5,
      rr: 2.5,
      confidence: Math.max(52, z.strengthScore - 6),
      volRatio: z.volRatio,
      trigger: `Re-entry confirmation candle inside ${fmtPrice(z.zoneLow, asset)}–${fmtPrice(z.zoneHigh, asset)}`,
      rationale: `Historical ${z.volRatio}× volume absorption pocket formed on ${z.dateLabel} remains unmitigated.`,
    });
  }

  // Live OI 24h change & CVD 24h net
  const latestOi = oiCandles.length ? oiCandles[oiCandles.length - 1].close : null;
  const cutoff24h = (candles[candles.length - 1]?.time || 0) - 86400;
  const oi24Bar = oiCandles.find((o) => o.time >= cutoff24h);
  const oi24hChangePct =
    latestOi != null && oi24Bar && oi24Bar.open > 0
      ? ((latestOi - oi24Bar.open) / oi24Bar.open) * 100
      : null;

  const cvd24hNet = bars
    .filter((b) => b.time >= cutoff24h)
    .reduce((s, b) => s + b.barDelta, 0);

  // Live tick-level CVD from /v2/trades/{symbol}
  const tickBuyUsd = trades.filter((t) => t.side === 'BUY').reduce((s, t) => s + t.notionalUsd, 0);
  const tickSellUsd = trades.filter((t) => t.side === 'SELL').reduce((s, t) => s + t.notionalUsd, 0);
  const tickTotal = tickBuyUsd + tickSellUsd;
  const tickBuySharePct = tickTotal > 0 ? (tickBuyUsd / tickTotal) * 100 : 50;

  // Build Big Volume Trade live setups from the 3 latest volume spike bars
  const latestSpikes = [...spikes].reverse().slice(0, 3);
  const bigTradeSetups: BigTradeLiveSetup[] = latestSpikes.map((sp, idx) => {
    const isBuy = sp.side === 'BUY_SPIKE';
    const isExtreme = sp.ratio >= Math.max(3.2, volThreshold * 1.4);
    const mode: 'FOLLOW' | 'FADE' = isExtreme ? 'FADE' : 'FOLLOW';
    const direction: 'LONG' | 'SHORT' =
      mode === 'FOLLOW' ? (isBuy ? 'LONG' : 'SHORT') : isBuy ? 'SHORT' : 'LONG';
    const entryMid = sp.price;
    const band = Math.max(avgAtr * 0.25, spot * 0.0012);
    const stopDist = Math.max(Math.abs(sp.high - sp.low) * 0.9, avgAtr * 1.15);
    const stopLoss = direction === 'LONG' ? entryMid - stopDist : entryMid + stopDist;
    const target1 = direction === 'LONG' ? entryMid + stopDist * 1.4 : entryMid - stopDist * 1.4;
    const target2 = direction === 'LONG' ? entryMid + stopDist * 2.2 : entryMid - stopDist * 2.2;
    return {
      id: `bt-live-${sp.time}-${idx}`,
      asset,
      time: sp.time,
      dateLabel: sp.dateLabel,
      mode,
      direction,
      side: sp.side,
      volRatio: sp.ratio,
      title:
        mode === 'FOLLOW'
          ? `Big ${isBuy ? 'Buy' : 'Sell'} Impulse Follow (${sp.ratio}×)`
          : `Extreme ${isBuy ? 'Buy' : 'Sell'} Climax Fade (${sp.ratio}×)`,
      entryLow: entryMid - band,
      entryHigh: entryMid + band,
      stopLoss,
      target1,
      target2,
      rr: 2.2,
      trigger:
        mode === 'FOLLOW'
          ? `Hold ${direction === 'LONG' ? 'above' : 'below'} ${fmtPrice(entryMid, asset)} on follow-through candle`
          : `Failure close back inside spike range ${fmtPrice(sp.low, asset)}–${fmtPrice(sp.high, asset)}`,
      rationale:
        mode === 'FOLLOW'
          ? `${sp.ratio}× average volume burst with directional close (${sp.dateLabel}). Momentum continuation setups favor trading with institutional flow.`
          : `Exhaustion climax (${sp.ratio}× avg volume) on ${sp.dateLabel}. Extreme volume spikes frequently mark short-term capitulation reversals.`,
    };
  });

  return {
    asset,
    spot,
    bars,
    spikes: [...spikes].reverse().slice(0, 60),
    absorptionZones: sortedZones.slice(0, 18),
    activeBullishZone,
    activeBearishZone,
    setups,
    bigTradeSetups,
    suddenEvents: [...suddenEvents].reverse().slice(0, 45),
    latestOi,
    oi24hChangePct,
    cvd24hNet,
    tickBuyUsd,
    tickSellUsd,
    tickDeltaUsd: tickBuyUsd - tickSellUsd,
    tickBuySharePct,
    whaleCount: trades.filter((t) => t.isWhale).length,
    avgAtr,
  };
}

// 1-Year Historic Absorption Strategy Backtest on real Delta Exchange 4h candles
export function runAbsorptionBacktest(
  asset: AssetSymbol,
  candles: CandlePoint[],
  volThreshold = 1.9,
  initialCapital = 10_000,
  riskPct = 1.5,
  feePctPerSide = 0.05
): AbsorptionBacktestSummary {
  if (candles.length < 40) {
    return {
      asset,
      startDate: '—',
      endDate: '—',
      daysCovered: 0,
      totalBars: candles.length,
      initialCapital,
      finalEquity: initialCapital,
      totalTrades: 0,
      wins: 0,
      losses: 0,
      winRatePct: 0,
      netPnlUsd: 0,
      netReturnPct: 0,
      totalFeesUsd: 0,
      profitFactor: 0,
      maxDrawdownPct: 0,
      avgRMultiple: 0,
      bestTradeUsd: 0,
      worstTradeUsd: 0,
      trades: [],
      equityCurve: [],
      monthly: [],
    };
  }

  let equity = initialCapital;
  let peak = equity;
  let maxDdPct = 0;
  let id = 1;
  const trades: AbsorptionBacktestTrade[] = [];
  const equityCurve: Array<{ date: string; equity: number }> = [];

  let active: {
    entryIdx: number;
    entryTime: number;
    entryPrice: number;
    type: 'BULLISH' | 'BEARISH';
    direction: 'LONG' | 'SHORT';
    stopLoss: number;
    target1: number;
    target2: number;
    qtyCoins: number;
    volRatio: number;
  } | null = null;

  for (let i = 22; i < candles.length - 1; i++) {
    const c = candles[i];
    const dateStr = new Date(c.time * 1000).toISOString().slice(0, 10);

    // Manage active trade
    if (active) {
      let exitPrice: number | null = null;
      let outcome: AbsorptionBacktestTrade['outcome'] | null = null;
      const barsHeld = i - active.entryIdx;

      if (active.direction === 'LONG') {
        if (c.low <= active.stopLoss) {
          exitPrice = active.stopLoss;
          outcome = 'LOSS_SL';
        } else if (c.high >= active.target2) {
          exitPrice = active.target2;
          outcome = 'WIN_T2';
        } else if (barsHeld >= 20) {
          exitPrice = c.close;
          outcome = c.close >= active.entryPrice ? 'WIN_T1' : 'TIMEOUT';
        }
      } else {
        if (c.high >= active.stopLoss) {
          exitPrice = active.stopLoss;
          outcome = 'LOSS_SL';
        } else if (c.low <= active.target2) {
          exitPrice = active.target2;
          outcome = 'WIN_T2';
        } else if (barsHeld >= 20) {
          exitPrice = c.close;
          outcome = c.close <= active.entryPrice ? 'WIN_T1' : 'TIMEOUT';
        }
      }

      if (exitPrice != null && outcome != null) {
        const dirSign = active.direction === 'LONG' ? 1 : -1;
        const gross = (exitPrice - active.entryPrice) * dirSign * active.qtyCoins;
        const fees = (active.entryPrice + exitPrice) * active.qtyCoins * (feePctPerSide / 100);
        const net = gross - fees;
        const riskDist = Math.abs(active.entryPrice - active.stopLoss);
        const rMult = riskDist > 0 ? ((exitPrice - active.entryPrice) * dirSign) / riskDist : 0;

        equity += net;
        peak = Math.max(peak, equity);
        const ddPct = peak > 0 ? ((peak - equity) / peak) * 100 : 0;
        if (ddPct > maxDdPct) maxDdPct = ddPct;

        trades.push({
          id: id++,
          asset,
          entryDate: new Date(active.entryTime * 1000).toISOString().slice(0, 16).replace('T', ' '),
          exitDate: new Date(c.time * 1000).toISOString().slice(0, 16).replace('T', ' '),
          entryTime: active.entryTime,
          type: active.type,
          direction: active.direction,
          entryPrice: active.entryPrice,
          stopLoss: active.stopLoss,
          target1: active.target1,
          target2: active.target2,
          exitPrice,
          outcome,
          volRatio: active.volRatio,
          grossPnlUsd: gross,
          feesUsd: fees,
          netPnlUsd: net,
          returnPct: (net / initialCapital) * 100,
          rMultiple: rMult,
          equityAfter: equity,
          barsHeld,
        });
        active = null;
      }
    }

    if (i % 6 === 0 || i === candles.length - 2) {
      equityCurve.push({ date: dateStr, equity: Number(equity.toFixed(2)) });
    }

    if (active) continue;

    // Detect absorption bar strictly on past data
    const prev20 = candles.slice(i - 20, i);
    const avgVol = prev20.reduce((s, x) => s + x.volume, 0) / prev20.length;
    const volRatio = avgVol > 0 ? c.volume / avgVol : 1;
    if (volRatio < volThreshold) continue;

    const range = Math.max(c.high - c.low, 1e-9);
    const bodyRatio = Math.abs(c.close - c.open) / range;
    const upperWickPct = ((c.high - Math.max(c.open, c.close)) / range) * 100;
    const lowerWickPct = ((Math.min(c.open, c.close) - c.low) / range) * 100;
    const clv = (c.close - c.low - (c.high - c.close)) / range;

    const bullAbsorb =
      (lowerWickPct >= 38 || (bodyRatio <= 0.36 && clv > -0.15)) &&
      (c.close - c.low) / range >= 0.48;
    const bearAbsorb =
      (upperWickPct >= 38 || (bodyRatio <= 0.36 && clv < 0.15)) &&
      (c.high - c.close) / range >= 0.48;

    if (!bullAbsorb && !bearAbsorb) continue;

    const nextOpen = candles[i + 1].open;
    const atrLocal = prev20.slice(-14).reduce((s, x) => s + (x.high - x.low), 0) / 14;
    if (atrLocal <= 0) continue;

    const isBull = bullAbsorb && (!bearAbsorb || lowerWickPct >= upperWickPct);
    const stopLoss = isBull
      ? Math.min(c.low, nextOpen) - atrLocal * 0.55
      : Math.max(c.high, nextOpen) + atrLocal * 0.55;
    const riskDist = Math.abs(nextOpen - stopLoss);
    if (riskDist <= 0 || riskDist / nextOpen > 0.08) continue;

    const riskUsd = Math.max(equity, initialCapital * 0.2) * (riskPct / 100);
    const rawQty = riskUsd / riskDist;
    const cappedNotional = Math.min(rawQty * nextOpen, equity * 5);
    const qtyCoins = cappedNotional / nextOpen;

    active = {
      entryIdx: i + 1,
      entryTime: candles[i + 1].time,
      entryPrice: nextOpen,
      type: isBull ? 'BULLISH' : 'BEARISH',
      direction: isBull ? 'LONG' : 'SHORT',
      stopLoss,
      target1: isBull ? nextOpen + riskDist * 1.4 : nextOpen - riskDist * 1.4,
      target2: isBull ? nextOpen + riskDist * 2.2 : nextOpen - riskDist * 2.2,
      qtyCoins,
      volRatio: Number(volRatio.toFixed(2)),
    };
  }

  const wins = trades.filter((t) => t.netPnlUsd > 0);
  const losses = trades.filter((t) => t.netPnlUsd <= 0);
  const grossWin = wins.reduce((s, t) => s + t.netPnlUsd, 0);
  const grossLoss = Math.abs(losses.reduce((s, t) => s + t.netPnlUsd, 0));
  const netPnlUsd = trades.reduce((s, t) => s + t.netPnlUsd, 0);
  const totalFeesUsd = trades.reduce((s, t) => s + t.feesUsd, 0);
  const avgRMultiple = trades.length ? trades.reduce((s, t) => s + t.rMultiple, 0) / trades.length : 0;

  const monthMap = new Map<string, { month: string; netPnlUsd: number; trades: number; wins: number }>();
  for (const t of trades) {
    const m = t.exitDate.slice(0, 7);
    const cur = monthMap.get(m) || { month: m, netPnlUsd: 0, trades: 0, wins: 0 };
    cur.netPnlUsd += t.netPnlUsd;
    cur.trades += 1;
    if (t.netPnlUsd > 0) cur.wins += 1;
    monthMap.set(m, cur);
  }

  return {
    asset,
    startDate: new Date(candles[0].time * 1000).toISOString().slice(0, 10),
    endDate: new Date(candles[candles.length - 1].time * 1000).toISOString().slice(0, 10),
    daysCovered: Math.round((candles[candles.length - 1].time - candles[0].time) / 86_400),
    totalBars: candles.length,
    initialCapital,
    finalEquity: equity,
    totalTrades: trades.length,
    wins: wins.length,
    losses: losses.length,
    winRatePct: trades.length ? (wins.length / trades.length) * 100 : 0,
    netPnlUsd,
    netReturnPct: (netPnlUsd / initialCapital) * 100,
    totalFeesUsd,
    profitFactor: grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? 9.99 : 0,
    maxDrawdownPct: maxDdPct,
    avgRMultiple,
    bestTradeUsd: trades.length ? Math.max(...trades.map((t) => t.netPnlUsd)) : 0,
    worstTradeUsd: trades.length ? Math.min(...trades.map((t) => t.netPnlUsd)) : 0,
    trades,
    equityCurve,
    monthly: Array.from(monthMap.values()).sort((a, b) => a.month.localeCompare(b.month)),
  };
}

export function exportAbsorptionBacktestCsv(trades: AbsorptionBacktestTrade[], asset: AssetSymbol) {
  const dec = ASSETS[asset].priceDecimals;
  const headers = [
    'ID',
    'Asset',
    'Entry_UTC',
    'Exit_UTC',
    'Type',
    'Direction',
    'Vol_Ratio',
    'Entry_Price',
    'Stop_Loss',
    'Target_2',
    'Exit_Price',
    'Outcome',
    'Fees_USD',
    'Net_PnL_USD',
    'R_Multiple',
    'Equity_After',
  ];
  const rows = trades.map((t) => [
    t.id,
    t.asset,
    t.entryDate,
    t.exitDate,
    t.type,
    t.direction,
    t.volRatio,
    t.entryPrice.toFixed(dec),
    t.stopLoss.toFixed(dec),
    t.target2.toFixed(dec),
    t.exitPrice.toFixed(dec),
    t.outcome,
    t.feesUsd.toFixed(2),
    t.netPnlUsd.toFixed(2),
    t.rMultiple.toFixed(2),
    t.equityAfter.toFixed(2),
  ]);
  const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${asset}_Absorption_1Y_Backtest.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// 1-Year Big Trades Volume Spike Indicator Backtest (FOLLOW momentum or FADE climax)
export function runBigTradesBacktest(
  asset: AssetSymbol,
  candles: CandlePoint[],
  volThreshold = 2.0,
  mode: BigTradesStrategyMode = 'FOLLOW',
  initialCapital = 10_000,
  riskPct = 1.5,
  feePctPerSide = 0.05
): BigTradesBacktestSummary {
  if (candles.length < 40) {
    return {
      asset,
      mode,
      startDate: '—',
      endDate: '—',
      daysCovered: 0,
      totalBars: candles.length,
      initialCapital,
      finalEquity: initialCapital,
      totalTrades: 0,
      wins: 0,
      losses: 0,
      winRatePct: 0,
      netPnlUsd: 0,
      netReturnPct: 0,
      totalFeesUsd: 0,
      profitFactor: 0,
      maxDrawdownPct: 0,
      avgRMultiple: 0,
      bestTradeUsd: 0,
      worstTradeUsd: 0,
      trades: [],
      equityCurve: [],
      monthly: [],
    };
  }

  let equity = initialCapital;
  let peak = equity;
  let maxDdPct = 0;
  let id = 1;
  const trades: BigTradesBacktestTrade[] = [];
  const equityCurve: Array<{ date: string; equity: number }> = [];

  let active: {
    entryIdx: number;
    entryTime: number;
    entryPrice: number;
    spikeSide: 'BUY_SPIKE' | 'SELL_SPIKE';
    direction: 'LONG' | 'SHORT';
    stopLoss: number;
    target1: number;
    target2: number;
    qtyCoins: number;
    volRatio: number;
  } | null = null;

  for (let i = 22; i < candles.length - 1; i++) {
    const c = candles[i];
    const dateStr = new Date(c.time * 1000).toISOString().slice(0, 10);

    if (active) {
      let exitPrice: number | null = null;
      let outcome: BigTradesBacktestTrade['outcome'] | null = null;
      const barsHeld = i - active.entryIdx;

      if (active.direction === 'LONG') {
        if (c.low <= active.stopLoss) {
          exitPrice = active.stopLoss;
          outcome = 'LOSS_SL';
        } else if (c.high >= active.target2) {
          exitPrice = active.target2;
          outcome = 'WIN_T2';
        } else if (barsHeld >= 20) {
          exitPrice = c.close;
          outcome = c.close >= active.entryPrice ? 'WIN_T1' : 'TIMEOUT';
        }
      } else {
        if (c.high >= active.stopLoss) {
          exitPrice = active.stopLoss;
          outcome = 'LOSS_SL';
        } else if (c.low <= active.target2) {
          exitPrice = active.target2;
          outcome = 'WIN_T2';
        } else if (barsHeld >= 20) {
          exitPrice = c.close;
          outcome = c.close <= active.entryPrice ? 'WIN_T1' : 'TIMEOUT';
        }
      }

      if (exitPrice != null && outcome != null) {
        const dirSign = active.direction === 'LONG' ? 1 : -1;
        const gross = (exitPrice - active.entryPrice) * dirSign * active.qtyCoins;
        const fees = (active.entryPrice + exitPrice) * active.qtyCoins * (feePctPerSide / 100);
        const net = gross - fees;
        const riskDist = Math.abs(active.entryPrice - active.stopLoss);
        const rMult = riskDist > 0 ? ((exitPrice - active.entryPrice) * dirSign) / riskDist : 0;

        equity += net;
        peak = Math.max(peak, equity);
        const ddPct = peak > 0 ? ((peak - equity) / peak) * 100 : 0;
        if (ddPct > maxDdPct) maxDdPct = ddPct;

        trades.push({
          id: id++,
          asset,
          entryDate: new Date(active.entryTime * 1000).toISOString().slice(0, 16).replace('T', ' '),
          exitDate: new Date(c.time * 1000).toISOString().slice(0, 16).replace('T', ' '),
          entryTime: active.entryTime,
          spikeSide: active.spikeSide,
          mode,
          direction: active.direction,
          volRatio: active.volRatio,
          entryPrice: active.entryPrice,
          stopLoss: active.stopLoss,
          target1: active.target1,
          target2: active.target2,
          exitPrice,
          outcome,
          grossPnlUsd: gross,
          feesUsd: fees,
          netPnlUsd: net,
          returnPct: (net / initialCapital) * 100,
          rMultiple: rMult,
          equityAfter: equity,
          barsHeld,
        });
        active = null;
      }
    }

    if (i % 6 === 0 || i === candles.length - 2) {
      equityCurve.push({ date: dateStr, equity: Number(equity.toFixed(2)) });
    }

    if (active) continue;

    // Big volume spike detection strictly on past 20 bars
    const prev20 = candles.slice(i - 20, i);
    const avgVol = prev20.reduce((s, x) => s + x.volume, 0) / prev20.length;
    const volRatio = avgVol > 0 ? c.volume / avgVol : 1;
    if (volRatio < volThreshold) continue;

    const isBuySpike = c.close >= c.open;
    const direction: 'LONG' | 'SHORT' =
      mode === 'FOLLOW' ? (isBuySpike ? 'LONG' : 'SHORT') : isBuySpike ? 'SHORT' : 'LONG';

    const nextOpen = candles[i + 1].open;
    const atrLocal = prev20.slice(-14).reduce((s, x) => s + (x.high - x.low), 0) / 14;
    if (atrLocal <= 0) continue;

    const stopDist = Math.max((c.high - c.low) * 0.85, atrLocal * 1.2);
    const stopLoss = direction === 'LONG' ? nextOpen - stopDist : nextOpen + stopDist;
    if (stopDist / nextOpen > 0.08) continue;

    const riskUsd = Math.max(equity, initialCapital * 0.2) * (riskPct / 100);
    const rawQty = riskUsd / stopDist;
    const cappedNotional = Math.min(rawQty * nextOpen, equity * 5);
    const qtyCoins = cappedNotional / nextOpen;

    active = {
      entryIdx: i + 1,
      entryTime: candles[i + 1].time,
      entryPrice: nextOpen,
      spikeSide: isBuySpike ? 'BUY_SPIKE' : 'SELL_SPIKE',
      direction,
      stopLoss,
      target1: direction === 'LONG' ? nextOpen + stopDist * 1.4 : nextOpen - stopDist * 1.4,
      target2: direction === 'LONG' ? nextOpen + stopDist * 2.2 : nextOpen - stopDist * 2.2,
      qtyCoins,
      volRatio: Number(volRatio.toFixed(2)),
    };
  }

  const wins = trades.filter((t) => t.netPnlUsd > 0);
  const losses = trades.filter((t) => t.netPnlUsd <= 0);
  const grossWin = wins.reduce((s, t) => s + t.netPnlUsd, 0);
  const grossLoss = Math.abs(losses.reduce((s, t) => s + t.netPnlUsd, 0));
  const netPnlUsd = trades.reduce((s, t) => s + t.netPnlUsd, 0);
  const totalFeesUsd = trades.reduce((s, t) => s + t.feesUsd, 0);
  const avgRMultiple = trades.length ? trades.reduce((s, t) => s + t.rMultiple, 0) / trades.length : 0;

  const monthMap = new Map<string, { month: string; netPnlUsd: number; trades: number; wins: number }>();
  for (const t of trades) {
    const m = t.exitDate.slice(0, 7);
    const cur = monthMap.get(m) || { month: m, netPnlUsd: 0, trades: 0, wins: 0 };
    cur.netPnlUsd += t.netPnlUsd;
    cur.trades += 1;
    if (t.netPnlUsd > 0) cur.wins += 1;
    monthMap.set(m, cur);
  }

  return {
    asset,
    mode,
    startDate: new Date(candles[0].time * 1000).toISOString().slice(0, 10),
    endDate: new Date(candles[candles.length - 1].time * 1000).toISOString().slice(0, 10),
    daysCovered: Math.round((candles[candles.length - 1].time - candles[0].time) / 86_400),
    totalBars: candles.length,
    initialCapital,
    finalEquity: equity,
    totalTrades: trades.length,
    wins: wins.length,
    losses: losses.length,
    winRatePct: trades.length ? (wins.length / trades.length) * 100 : 0,
    netPnlUsd,
    netReturnPct: (netPnlUsd / initialCapital) * 100,
    totalFeesUsd,
    profitFactor: grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? 9.99 : 0,
    maxDrawdownPct: maxDdPct,
    avgRMultiple,
    bestTradeUsd: trades.length ? Math.max(...trades.map((t) => t.netPnlUsd)) : 0,
    worstTradeUsd: trades.length ? Math.min(...trades.map((t) => t.netPnlUsd)) : 0,
    trades,
    equityCurve,
    monthly: Array.from(monthMap.values()).sort((a, b) => a.month.localeCompare(b.month)),
  };
}

export function exportBigTradesBacktestCsv(trades: BigTradesBacktestTrade[], asset: AssetSymbol, mode: BigTradesStrategyMode) {
  const dec = ASSETS[asset].priceDecimals;
  const headers = [
    'ID',
    'Asset',
    'Mode',
    'Entry_UTC',
    'Exit_UTC',
    'Spike_Side',
    'Direction',
    'Vol_Ratio',
    'Entry_Price',
    'Stop_Loss',
    'Target_2',
    'Exit_Price',
    'Outcome',
    'Fees_USD',
    'Net_PnL_USD',
    'R_Multiple',
    'Equity_After',
  ];
  const rows = trades.map((t) => [
    t.id,
    t.asset,
    t.mode,
    t.entryDate,
    t.exitDate,
    t.spikeSide,
    t.direction,
    t.volRatio,
    t.entryPrice.toFixed(dec),
    t.stopLoss.toFixed(dec),
    t.target2.toFixed(dec),
    t.exitPrice.toFixed(dec),
    t.outcome,
    t.feesUsd.toFixed(2),
    t.netPnlUsd.toFixed(2),
    t.rMultiple.toFixed(2),
    t.equityAfter.toFixed(2),
  ]);
  const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${asset}_BigTrades_${mode}_1Y_Backtest.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
