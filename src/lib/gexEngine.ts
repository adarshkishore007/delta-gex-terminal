import {
  AssetSymbol,
  CandlePoint,
  DealerMode,
  ExpiryGexRow,
  GammaRegime,
  GexAnalysis,
  GexWeightMode,
  HeatmapRow,
  KeyLevelItem,
  MarketBundle,
  ParsedOption,
  SpotShockPoint,
  StrikeGexRow,
  Technicals15m,
  TradeSetup,
} from '../types';
import { ASSETS, fmtPrice, fmtStrike } from './format';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function parseExpiryCode(code: string, settlementHourUtc: number) {
  if (!/^\d{6}$/.test(code)) {
    return null;
  }
  const dd = Number(code.slice(0, 2));
  const mm = Number(code.slice(2, 4));
  const yy = 2000 + Number(code.slice(4, 6));
  const expiryDate = `${yy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
  const expiryLabel = `${MONTHS[mm - 1] || mm} ${dd}`;
  const hh = String(settlementHourUtc).padStart(2, '0');
  const settlementIso = `${expiryDate}T${hh}:00:00Z`;
  return { expiryDate, expiryLabel, settlementIso };
}

function normPdf(x: number): number {
  return Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
}

function bsGamma(S: number, K: number, iv: number, T: number): number {
  if (S <= 0 || K <= 0 || iv <= 0 || T <= 0) return 0;
  const sqT = Math.sqrt(T);
  const d1 = (Math.log(S / K) + 0.5 * iv * iv * T) / (iv * sqT);
  return normPdf(d1) / (S * iv * sqT);
}

function computeEma(values: number[], period: number): number | null {
  if (values.length < period) return null;
  const k = 2 / (period + 1);
  let ema = values.slice(0, period).reduce((a, b) => a + b, 0) / period;
  for (let i = period; i < values.length; i++) {
    ema = values[i] * k + ema * (1 - k);
  }
  return ema;
}

function computeRsi(closes: number[], period = 14): number | null {
  if (closes.length <= period) return null;
  let gains = 0;
  let losses = 0;
  for (let i = 1; i <= period; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }
  let avgGain = gains / period;
  let avgLoss = losses / period;
  for (let i = period + 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    avgGain = (avgGain * (period - 1) + Math.max(diff, 0)) / period;
    avgLoss = (avgLoss * (period - 1) + Math.max(-diff, 0)) / period;
  }
  if (avgLoss === 0) return 100;
  const rs = avgGain / avgLoss;
  return 100 - 100 / (1 + rs);
}

function computeAtr(candles: CandlePoint[], period = 14): number | null {
  if (candles.length <= period) return null;
  const trs: number[] = [];
  for (let i = 1; i < candles.length; i++) {
    const c = candles[i];
    const prev = candles[i - 1];
    const tr = Math.max(c.high - c.low, Math.abs(c.high - prev.close), Math.abs(c.low - prev.close));
    trs.push(tr);
  }
  let atr = trs.slice(0, period).reduce((a, b) => a + b, 0) / period;
  for (let i = period; i < trs.length; i++) {
    atr = (atr * (period - 1) + trs[i]) / period;
  }
  return atr;
}

export function computeTechnicals(candles: CandlePoint[]): Technicals15m {
  if (!candles.length) {
    return {
      lastClose: 0,
      ema9: null,
      ema21: null,
      rsi14: null,
      atr14: null,
      atrPct: null,
      trend: 'SIDEWAYS',
      relVolume: null,
      swingHighs: [],
      swingLows: [],
      high12h: null,
      low12h: null,
      change1hPct: null,
      change4hPct: null,
    };
  }
  const closes = candles.map((c) => c.close);
  const lastClose = closes[closes.length - 1];
  const ema9 = computeEma(closes, 9);
  const ema21 = computeEma(closes, 21);
  const rsi14 = computeRsi(closes, 14);
  const atr14 = computeAtr(candles, 14);
  const atrPct = atr14 != null && lastClose > 0 ? (atr14 / lastClose) * 100 : null;

  let trend: 'BULLISH' | 'BEARISH' | 'SIDEWAYS' = 'SIDEWAYS';
  if (ema9 != null && ema21 != null) {
    const diffPct = ((ema9 - ema21) / ema21) * 100;
    if (diffPct > 0.08) trend = 'BULLISH';
    else if (diffPct < -0.08) trend = 'BEARISH';
  }

  const recentVols = candles.slice(-21, -1).map((c) => c.volume);
  const avgVol = recentVols.length ? recentVols.reduce((a, b) => a + b, 0) / recentVols.length : 0;
  const relVolume = avgVol > 0 ? candles[candles.length - 1].volume / avgVol : null;

  const recent48 = candles.slice(-48);
  const swingHighs: number[] = [];
  const swingLows: number[] = [];
  for (let i = 2; i < recent48.length - 2; i++) {
    const cur = recent48[i];
    if (
      cur.high >= recent48[i - 1].high &&
      cur.high >= recent48[i - 2].high &&
      cur.high >= recent48[i + 1].high &&
      cur.high >= recent48[i + 2].high
    ) {
      swingHighs.push(cur.high);
    }
    if (
      cur.low <= recent48[i - 1].low &&
      cur.low <= recent48[i - 2].low &&
      cur.low <= recent48[i + 1].low &&
      cur.low <= recent48[i + 2].low
    ) {
      swingLows.push(cur.low);
    }
  }

  const high12h = Math.max(...recent48.map((c) => c.high));
  const low12h = Math.min(...recent48.map((c) => c.low));
  const change1hPct = closes.length >= 5 ? ((lastClose - closes[closes.length - 5]) / closes[closes.length - 5]) * 100 : null;
  const change4hPct = closes.length >= 17 ? ((lastClose - closes[closes.length - 17]) / closes[closes.length - 17]) * 100 : null;

  return {
    lastClose,
    ema9,
    ema21,
    rsi14,
    atr14,
    atrPct,
    trend,
    relVolume,
    swingHighs,
    swingLows,
    high12h,
    low12h,
    change1hPct,
    change4hPct,
  };
}

function computeMaxPain(options: ParsedOption[]): number | null {
  const strikes = Array.from(new Set(options.map((o) => o.strike))).sort((a, b) => a - b);
  if (!strikes.length) return null;
  let bestStrike: number | null = null;
  let minPayout = Infinity;

  for (const settle of strikes) {
    let payout = 0;
    for (const o of options) {
      if (o.oiCoins <= 0) continue;
      if (o.contractType === 'call' && settle > o.strike) {
        payout += (settle - o.strike) * o.oiCoins;
      } else if (o.contractType === 'put' && settle < o.strike) {
        payout += (o.strike - settle) * o.oiCoins;
      }
    }
    if (payout < minPayout) {
      minPayout = payout;
      bestStrike = settle;
    }
  }
  return bestStrike;
}

function roundToStep(val: number, step: number): number {
  if (step <= 0) return val;
  return Math.round(val / step) * step;
}

export function analyzeGex(
  bundle: MarketBundle,
  selectedExpiry = 'ALL',
  weightMode: GexWeightMode = 'oi',
  dealerMode: DealerMode = 'standard'
): GexAnalysis {
  const cfg = ASSETS[bundle.asset];
  const dealerSign = dealerMode === 'standard' ? 1 : -1;
  const nowMs = Date.parse(bundle.asOf) || Date.now();

  const perpSpot = Number(bundle.perp?.spot_price || 0);
  const perpMark = Number(bundle.perp?.mark_price || bundle.perp?.close || 0);
  const fundingRatePct = Number(bundle.perp?.funding_rate || 0);
  const change24hPct = Number(bundle.perp?.ltp_change_24h || 0);
  const perpOiUsd = Number(bundle.perp?.oi_value_usd || 0);
  const perpVol24hUsd = Number(bundle.perp?.turnover_usd || 0);

  // Parse all unique options
  const seenSymbols = new Set<string>();
  const allParsed: ParsedOption[] = [];
  const spotSamples: number[] = [];

  for (const raw of bundle.options) {
    if (!raw.symbol || seenSymbols.has(raw.symbol)) continue;
    seenSymbols.add(raw.symbol);

    const parts = raw.symbol.split('-');
    const expiryCode = parts[parts.length - 1] || '';
    const parsedExp = parseExpiryCode(expiryCode, cfg.settlementHourUtc);
    if (!parsedExp) continue;

    const strike = Number(raw.strike_price || parts[2] || 0);
    if (!Number.isFinite(strike) || strike <= 0) continue;

    const gSpot = Number(raw.greeks?.spot || raw.spot_price || perpSpot || 0);
    if (gSpot > 0) spotSamples.push(gSpot);

    const oiCoins = Number(raw.oi || 0);
    const oiContracts = Number(raw.oi_contracts || 0);
    const volumeCoins = Number(raw.volume || 0);
    const gamma = Number(raw.greeks?.gamma || 0);
    const delta = Number(raw.greeks?.delta || 0);
    const vega = Number(raw.greeks?.vega || 0);
    const theta = Number(raw.greeks?.theta || 0);
    const markVol = Number(raw.mark_vol || raw.quotes?.mark_iv || 0);
    const markPrice = Number(raw.mark_price || 0);

    const expMs = Date.parse(parsedExp.settlementIso);
    const dteDays = Math.max((expMs - nowMs) / 86_400_000, 1 / 24);
    const contractType: 'call' | 'put' = raw.contract_type === 'call_options' ? 'call' : 'put';
    const typeSign = contractType === 'call' ? 1 : -1;
    const weight = weightMode === 'oi' ? oiCoins : volumeCoins;
    const spotRef = gSpot > 0 ? gSpot : perpSpot;
    const gexUsd1Pct = dealerSign * typeSign * weight * gamma * spotRef * spotRef * 0.01;

    allParsed.push({
      symbol: raw.symbol,
      contractType,
      strike,
      expiryCode,
      expiryDate: parsedExp.expiryDate,
      expiryLabel: parsedExp.expiryLabel,
      settlementIso: parsedExp.settlementIso,
      dteDays,
      oiCoins,
      oiContracts,
      volumeCoins,
      gamma,
      delta,
      vega,
      theta,
      markVol,
      markPrice,
      spot: spotRef,
      gexUsd1Pct,
      vannaProxy: vega * (markVol > 0 ? 1 / markVol : 0) * weight,
    });
  }

  const spot =
    perpSpot > 0
      ? perpSpot
      : spotSamples.length
      ? spotSamples.reduce((a, b) => a + b, 0) / spotSamples.length
      : bundle.candles[bundle.candles.length - 1]?.close || 0;

  // Build expiry rows over ALL options first
  const expMap = new Map<string, ParsedOption[]>();
  for (const o of allParsed) {
    const arr = expMap.get(o.expiryDate) || [];
    arr.push(o);
    expMap.set(o.expiryDate, arr);
  }

  let globalAbsGex = 0;
  const byExpiryAll: ExpiryGexRow[] = Array.from(expMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([expiryDate, opts]) => {
      const callOi = opts.filter((o) => o.contractType === 'call').reduce((s, o) => s + o.oiCoins, 0);
      const putOi = opts.filter((o) => o.contractType === 'put').reduce((s, o) => s + o.oiCoins, 0);
      const callVol = opts.filter((o) => o.contractType === 'call').reduce((s, o) => s + o.volumeCoins, 0);
      const putVol = opts.filter((o) => o.contractType === 'put').reduce((s, o) => s + o.volumeCoins, 0);
      const callGex = opts.filter((o) => o.contractType === 'call').reduce((s, o) => s + o.gexUsd1Pct, 0);
      const putGex = opts.filter((o) => o.contractType === 'put').reduce((s, o) => s + o.gexUsd1Pct, 0);
      const absGex = opts.reduce((s, o) => s + Math.abs(o.gexUsd1Pct), 0);
      globalAbsGex += absGex;

      // ATM straddle expected move
      const uniqueStrikes = Array.from(new Set(opts.map((o) => o.strike)));
      let atmStrike = uniqueStrikes[0] ?? spot;
      let bestDist = Infinity;
      for (const k of uniqueStrikes) {
        const d = Math.abs(k - spot);
        if (d < bestDist) {
          bestDist = d;
          atmStrike = k;
        }
      }
      const atmCall = opts.find((o) => o.strike === atmStrike && o.contractType === 'call');
      const atmPut = opts.find((o) => o.strike === atmStrike && o.contractType === 'put');
      const ivSamples = [atmCall?.markVol, atmPut?.markVol].filter((v): v is number => v != null && v > 0);
      const atmIv = ivSamples.length ? ivSamples.reduce((a, b) => a + b, 0) / ivSamples.length : null;
      const dteDays = opts[0]?.dteDays ?? 1;

      let expectedMoveUsd: number | null = null;
      if (atmCall && atmPut && atmCall.markPrice > 0 && atmPut.markPrice > 0) {
        expectedMoveUsd = atmCall.markPrice + atmPut.markPrice;
      } else if (atmIv != null && spot > 0) {
        expectedMoveUsd = spot * atmIv * Math.sqrt(Math.max(dteDays, 0.05) / 365);
      }

      return {
        expiryCode: opts[0].expiryCode,
        expiryDate,
        expiryLabel: opts[0].expiryLabel,
        dteDays,
        contracts: opts.length,
        callOi,
        putOi,
        callVol,
        putVol,
        callGex,
        putGex,
        netGex: callGex + putGex,
        absGex,
        shareOfAbsGex: 0,
        maxPain: computeMaxPain(opts),
        atmIv,
        expectedMoveUsd,
        expectedMovePct: expectedMoveUsd != null && spot > 0 ? (expectedMoveUsd / spot) * 100 : null,
      };
    });

  for (const row of byExpiryAll) {
    row.shareOfAbsGex = globalAbsGex > 0 ? (row.absGex / globalAbsGex) * 100 : 0;
  }

  // Filter options according to selectedExpiry
  const frontExpDate = byExpiryAll[0]?.expiryDate;
  const activeOptions = allParsed.filter((o) => {
    if (selectedExpiry === 'ALL') return true;
    if (selectedExpiry === 'FRONT') return o.expiryDate === frontExpDate;
    return o.expiryDate === selectedExpiry;
  });

  // Aggregate by strike
  const strikeMap = new Map<
    number,
    {
      callGex: number;
      putGex: number;
      callOi: number;
      putOi: number;
      callVol: number;
      putVol: number;
      callIvW: number;
      callIvWt: number;
      putIvW: number;
      putIvWt: number;
      callDelta: number | null;
      putDelta: number | null;
      netGammaPerCoin: number;
    }
  >();

  for (const o of activeOptions) {
    const entry = strikeMap.get(o.strike) || {
      callGex: 0,
      putGex: 0,
      callOi: 0,
      putOi: 0,
      callVol: 0,
      putVol: 0,
      callIvW: 0,
      callIvWt: 0,
      putIvW: 0,
      putIvWt: 0,
      callDelta: null,
      putDelta: null,
      netGammaPerCoin: 0,
    };
    const w = Math.max(o.oiCoins, 0.001);
    if (o.contractType === 'call') {
      entry.callGex += o.gexUsd1Pct;
      entry.callOi += o.oiCoins;
      entry.callVol += o.volumeCoins;
      if (o.markVol > 0) {
        entry.callIvW += o.markVol * w;
        entry.callIvWt += w;
      }
      if (entry.callDelta == null || o.dteDays < 2) entry.callDelta = o.delta;
      entry.netGammaPerCoin += dealerSign * o.oiCoins * o.gamma;
    } else {
      entry.putGex += o.gexUsd1Pct;
      entry.putOi += o.oiCoins;
      entry.putVol += o.volumeCoins;
      if (o.markVol > 0) {
        entry.putIvW += o.markVol * w;
        entry.putIvWt += w;
      }
      if (entry.putDelta == null || o.dteDays < 2) entry.putDelta = o.delta;
      entry.netGammaPerCoin -= dealerSign * o.oiCoins * o.gamma;
    }
    strikeMap.set(o.strike, entry);
  }

  let runningCum = 0;
  const byStrike: StrikeGexRow[] = Array.from(strikeMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([strike, v]) => {
      const netGex = v.callGex + v.putGex;
      runningCum += netGex;
      return {
        strike,
        callGex: v.callGex,
        putGex: v.putGex,
        netGex,
        absGex: Math.abs(v.callGex) + Math.abs(v.putGex),
        cumNetGex: runningCum,
        callOi: v.callOi,
        putOi: v.putOi,
        totalOi: v.callOi + v.putOi,
        callVol: v.callVol,
        putVol: v.putVol,
        callIv: v.callIvWt > 0 ? (v.callIvW / v.callIvWt) * 100 : null,
        putIv: v.putIvWt > 0 ? (v.putIvW / v.putIvWt) * 100 : null,
        callDelta: v.callDelta,
        putDelta: v.putDelta,
        netGammaPerCoin: v.netGammaPerCoin,
      };
    });

  // Totals
  const totalCallOi = activeOptions.filter((o) => o.contractType === 'call').reduce((s, o) => s + o.oiCoins, 0);
  const totalPutOi = activeOptions.filter((o) => o.contractType === 'put').reduce((s, o) => s + o.oiCoins, 0);
  const totalCallVol = activeOptions.filter((o) => o.contractType === 'call').reduce((s, o) => s + o.volumeCoins, 0);
  const totalPutVol = activeOptions.filter((o) => o.contractType === 'put').reduce((s, o) => s + o.volumeCoins, 0);
  const totalCallGex = activeOptions.filter((o) => o.contractType === 'call').reduce((s, o) => s + o.gexUsd1Pct, 0);
  const totalPutGex = activeOptions.filter((o) => o.contractType === 'put').reduce((s, o) => s + o.gexUsd1Pct, 0);
  const totalNetGex = totalCallGex + totalPutGex;
  const totalAbsGex = Math.abs(totalCallGex) + Math.abs(totalPutGex);
  const pcrOi = totalCallOi > 0 ? totalPutOi / totalCallOi : 0;
  const pcrVol = totalCallVol > 0 ? totalPutVol / totalCallVol : 0;

  // Call Wall & Put Wall (largest |GEX| side; handle inverted dealer sign gracefully)
  const callWall = byStrike.length
    ? [...byStrike].sort((a, b) => Math.abs(b.callGex) - Math.abs(a.callGex))[0]
    : null;
  const putWall = byStrike.length
    ? [...byStrike].sort((a, b) => Math.abs(b.putGex) - Math.abs(a.putGex))[0]
    : null;

  const upperStrikes = byStrike.filter((r) => r.strike >= spot * 0.998);
  const lowerStrikes = byStrike.filter((r) => r.strike <= spot * 1.002);
  const upperCallWall = upperStrikes.length
    ? [...upperStrikes].sort((a, b) => Math.abs(b.callGex) - Math.abs(a.callGex))[0]
    : callWall;
  const lowerPutWall = lowerStrikes.length
    ? [...lowerStrikes].sort((a, b) => Math.abs(b.putGex) - Math.abs(a.putGex))[0]
    : putWall;

  // Black-Scholes Spot Shock Curve (-10% to +10%) & Gamma Flip
  const bsOptions = activeOptions.filter(
    (o) => (weightMode === 'oi' ? o.oiCoins : o.volumeCoins) > 0 && o.markVol > 0.01 && o.dteDays > 0
  );
  const spotShockCurve: SpotShockPoint[] = [];
  const steps = 60;
  const minPct = -10;
  const maxPct = 10;

  for (let i = 0; i <= steps; i++) {
    const pctMove = minPct + ((maxPct - minPct) * i) / steps;
    const S = spot * (1 + pctMove / 100);
    let cGex = 0;
    let pGex = 0;
    for (const o of bsOptions) {
      const T = Math.max(o.dteDays / 365, 1e-5);
      const g = bsGamma(S, o.strike, o.markVol, T);
      const w = weightMode === 'oi' ? o.oiCoins : o.volumeCoins;
      const val = dealerSign * (o.contractType === 'call' ? 1 : -1) * w * g * S * S * 0.01;
      if (o.contractType === 'call') cGex += val;
      else pGex += val;
    }
    const net = cGex + pGex;
    // Approx hedge flow if spot moves from current spot to S
    const approxMidGex = (totalNetGex + net) / 2;
    const hedgeFlowUsd = -approxMidGex * pctMove; // negative sign: positive gamma dealers SELL into rallies
    spotShockCurve.push({
      spot: S,
      pctMove,
      callGex: cGex,
      putGex: pGex,
      netGex: net,
      hedgeFlowUsd,
      hedgeFlowCoins: S > 0 ? hedgeFlowUsd / S : 0,
    });
  }

  // Locate zero-crossing closest to current spot
  const flips: number[] = [];
  for (let i = 1; i < spotShockCurve.length; i++) {
    const prev = spotShockCurve[i - 1];
    const cur = spotShockCurve[i];
    if ((prev.netGex < 0 && cur.netGex >= 0) || (prev.netGex > 0 && cur.netGex <= 0)) {
      const denom = cur.netGex - prev.netGex;
      const frac = denom !== 0 ? -prev.netGex / denom : 0.5;
      flips.push(prev.spot + frac * (cur.spot - prev.spot));
    }
  }
  const gammaFlip = flips.length
    ? flips.reduce((best, f) => (Math.abs(f - spot) < Math.abs(best - spot) ? f : best), flips[0])
    : null;
  const distToFlipPct = gammaFlip != null && spot > 0 ? ((spot - gammaFlip) / gammaFlip) * 100 : null;

  // Front expiry / Expected move
  const activeExpRow =
    selectedExpiry !== 'ALL' && selectedExpiry !== 'FRONT'
      ? byExpiryAll.find((e) => e.expiryDate === selectedExpiry) || byExpiryAll[0] || null
      : byExpiryAll[0] || null;
  const expectedMoveUsd = activeExpRow?.expectedMoveUsd ?? null;
  const expectedMovePct = activeExpRow?.expectedMovePct ?? null;
  const expectedHigh = expectedMoveUsd != null ? spot + expectedMoveUsd : null;
  const expectedLow = expectedMoveUsd != null ? spot - expectedMoveUsd : null;
  const atmIvPct = activeExpRow?.atmIv != null ? activeExpRow.atmIv * 100 : null;

  // 25-delta Risk Reversal Skew (Put IV - Call IV)
  const frontOpts = activeOptions.filter((o) => !activeExpRow || o.expiryDate === activeExpRow.expiryDate);
  const put25 = frontOpts
    .filter((o) => o.contractType === 'put' && o.markVol > 0 && Math.abs(o.delta) > 0.1)
    .sort((a, b) => Math.abs(Math.abs(a.delta) - 0.25) - Math.abs(Math.abs(b.delta) - 0.25))[0];
  const call25 = frontOpts
    .filter((o) => o.contractType === 'call' && o.markVol > 0 && Math.abs(o.delta) > 0.1)
    .sort((a, b) => Math.abs(Math.abs(a.delta) - 0.25) - Math.abs(Math.abs(b.delta) - 0.25))[0];
  const skew25dPct = put25 && call25 ? (put25.markVol - call25.markVol) * 100 : null;

  // Max pain for active options
  const maxPain = computeMaxPain(activeOptions);

  // Technicals from 15m candles
  const technicals = computeTechnicals(bundle.candles);

  // Strongest Support & Resistance composite scoring
  const maxAbsStrikeGex = Math.max(...byStrike.map((s) => s.absGex), 1);
  const maxStrikeOi = Math.max(...byStrike.map((s) => s.totalOi), 1);

  const supportCandidates: KeyLevelItem[] = byStrike
    .filter((r) => r.strike < spot * 0.999 && r.strike >= spot * 0.86)
    .map((r) => {
      const distPct = ((r.strike - spot) / spot) * 100; // negative
      const absDist = Math.abs(distPct);
      const putWeight = Math.abs(r.putGex) / maxAbsStrikeGex;
      const oiWeight = r.putOi / maxStrikeOi;
      const proxWeight = Math.exp(-absDist / 4.0);
      const swingBonus = technicals.swingLows.some((l) => Math.abs(l - r.strike) / spot < 0.008) ? 0.18 : 0;
      const score = Math.round(Math.min(100, (putWeight * 0.45 + oiWeight * 0.25 + proxWeight * 0.22 + swingBonus) * 100));
      return {
        label: 'Strong Support',
        shortLabel: 'S1',
        price: r.strike,
        distancePct: distPct,
        distanceUsd: r.strike - spot,
        kind: 'support' as const,
        score,
        note: `Put GEX ${Math.round(r.putGex).toLocaleString()} | ${r.putOi.toFixed(1)} ${cfg.coinUnit} Put OI`,
      };
    })
    .sort((a, b) => (b.score ?? 0) - (a.score ?? 0));

  const resistanceCandidates: KeyLevelItem[] = byStrike
    .filter((r) => r.strike > spot * 1.001 && r.strike <= spot * 1.14)
    .map((r) => {
      const distPct = ((r.strike - spot) / spot) * 100;
      const callWeight = Math.abs(r.callGex) / maxAbsStrikeGex;
      const oiWeight = r.callOi / maxStrikeOi;
      const proxWeight = Math.exp(-distPct / 4.0);
      const swingBonus = technicals.swingHighs.some((h) => Math.abs(h - r.strike) / spot < 0.008) ? 0.18 : 0;
      const score = Math.round(Math.min(100, (callWeight * 0.45 + oiWeight * 0.25 + proxWeight * 0.22 + swingBonus) * 100));
      return {
        label: 'Strong Resistance',
        shortLabel: 'R1',
        price: r.strike,
        distancePct: distPct,
        distanceUsd: r.strike - spot,
        kind: 'resistance' as const,
        score,
        note: `Call GEX +${Math.round(r.callGex).toLocaleString()} | ${r.callOi.toFixed(1)} ${cfg.coinUnit} Call OI`,
      };
    })
    .sort((a, b) => (b.score ?? 0) - (a.score ?? 0));

  const strongestSupport = supportCandidates[0] || null;
  const secondarySupport = supportCandidates.find((c) => strongestSupport && Math.abs(c.price - strongestSupport.price) / spot > 0.009) || supportCandidates[1] || null;
  if (secondarySupport) {
    secondarySupport.label = 'Secondary Support';
    secondarySupport.shortLabel = 'S2';
  }
  const strongestResistance = resistanceCandidates[0] || null;
  const secondaryResistance = resistanceCandidates.find((c) => strongestResistance && Math.abs(c.price - strongestResistance.price) / spot > 0.009) || resistanceCandidates[1] || null;
  if (secondaryResistance) {
    secondaryResistance.label = 'Secondary Resistance';
    secondaryResistance.shortLabel = 'R2';
  }

  // Regime classification
  const nearFlip = distToFlipPct != null && Math.abs(distToFlipPct) <= 0.55;
  let regime: GammaRegime = 'POSITIVE_GAMMA';
  let regimeLabel = 'Positive Gamma (Stabilizing)';
  let regimeSummary =
    'Dealers are net long gamma — hedging dampens intraday swings. Fading extended moves into Call/Put Walls tends to outperform chasing breakouts.';

  if (nearFlip) {
    regime = 'FLIP_TRANSITION';
    regimeLabel = 'Gamma Flip Transition Zone';
    regimeSummary = `Spot is tightly pinned near the Zero Gamma level (${fmtPrice(gammaFlip, bundle.asset)}). Expect sharp regime expansion once a 15m candle closes decisively outside this band.`;
  } else if (totalNetGex < 0 || (distToFlipPct != null && distToFlipPct < -0.55)) {
    regime = 'NEGATIVE_GAMMA';
    regimeLabel = 'Negative Gamma (Volatile)';
    regimeSummary =
      'Dealers are net short gamma — hedging reinforces direction (selling dips & buying rips). Momentum breakouts carry higher follow-through; keep stops tight.';
  }

  // Pin risk & Volatility risk scores (0–100)
  const frontDominancePct = byExpiryAll[0]?.shareOfAbsGex ?? 0;
  const absRatio = totalAbsGex > 0 ? Math.abs(totalNetGex) / totalAbsGex : 0;
  const pinRiskScore = Math.round(
    Math.min(
      100,
      Math.max(
        10,
        (totalNetGex > 0 ? 45 : 15) + frontDominancePct * 0.35 + (nearFlip ? 15 : 0) + (maxPain && Math.abs(maxPain - spot) / spot < 0.015 ? 10 : 0)
      )
    )
  );
  const volatilityRiskScore = Math.round(
    Math.min(
      100,
      Math.max(
        8,
        (regime === 'NEGATIVE_GAMMA' ? 58 : regime === 'FLIP_TRANSITION' ? 45 : 22) +
          (absRatio < 0.15 ? 12 : 0) +
          Math.min(22, (atmIvPct ?? 30) * 0.3)
      )
    )
  );

  // Market directional bias
  let biasScore = 0;
  if (regime === 'POSITIVE_GAMMA') biasScore += 1;
  if (regime === 'NEGATIVE_GAMMA') biasScore -= 1;
  if (technicals.trend === 'BULLISH') biasScore += 1;
  if (technicals.trend === 'BEARISH') biasScore -= 1;
  if (pcrOi < 0.72) biasScore += 0.5;
  if (pcrOi > 1.15) biasScore -= 0.5;
  if (distToFlipPct != null && distToFlipPct > 0.6) biasScore += 0.5;
  if (distToFlipPct != null && distToFlipPct < -0.6) biasScore -= 0.5;
  const bias: 'BULLISH' | 'BEARISH' | 'NEUTRAL' = biasScore >= 1 ? 'BULLISH' : biasScore <= -1 ? 'BEARISH' : 'NEUTRAL';

  // Assemble ordered Key Levels ladder
  const keyLevels: KeyLevelItem[] = [];
  if (callWall) {
    keyLevels.push({
      label: 'Call Wall',
      shortLabel: 'CW',
      price: callWall.strike,
      distancePct: ((callWall.strike - spot) / spot) * 100,
      distanceUsd: callWall.strike - spot,
      kind: 'call_wall',
      note: `Peak Call GEX (${callWall.callOi.toFixed(1)} ${cfg.coinUnit} OI)`,
    });
  }
  if (putWall) {
    keyLevels.push({
      label: 'Put Wall',
      shortLabel: 'PW',
      price: putWall.strike,
      distancePct: ((putWall.strike - spot) / spot) * 100,
      distanceUsd: putWall.strike - spot,
      kind: 'put_wall',
      note: `Peak Put GEX (${putWall.putOi.toFixed(1)} ${cfg.coinUnit} OI)`,
    });
  }
  if (gammaFlip != null) {
    keyLevels.push({
      label: 'Gamma Flip (Zero γ)',
      shortLabel: 'FLIP',
      price: gammaFlip,
      distancePct: ((gammaFlip - spot) / spot) * 100,
      distanceUsd: gammaFlip - spot,
      kind: 'flip',
      note: 'Volatility regime pivot',
    });
  }
  if (strongestResistance) keyLevels.push(strongestResistance);
  if (strongestSupport) keyLevels.push(strongestSupport);
  if (maxPain != null) {
    keyLevels.push({
      label: 'Max Pain',
      shortLabel: 'MP',
      price: maxPain,
      distancePct: ((maxPain - spot) / spot) * 100,
      distanceUsd: maxPain - spot,
      kind: 'max_pain',
      note: 'Min total option payout',
    });
  }
  if (expectedHigh != null) {
    keyLevels.push({
      label: 'Implied High (1D EM)',
      shortLabel: 'EM+',
      price: expectedHigh,
      distancePct: expectedMovePct ?? 0,
      distanceUsd: expectedMoveUsd ?? 0,
      kind: 'em_high',
      note: `${activeExpRow?.expiryLabel || 'Front'} ATM straddle band`,
    });
  }
  if (expectedLow != null) {
    keyLevels.push({
      label: 'Implied Low (1D EM)',
      shortLabel: 'EM-',
      price: expectedLow,
      distancePct: -(expectedMovePct ?? 0),
      distanceUsd: -(expectedMoveUsd ?? 0),
      kind: 'em_low',
      note: `${activeExpRow?.expiryLabel || 'Front'} ATM straddle band`,
    });
  }
  keyLevels.sort((a, b) => b.price - a.price);

  // Build rule-based Trade Setups
  const step = Math.max(cfg.strikeStepHint * 0.25, spot * 0.0015);
  const atr = technicals.atr14 && technicals.atr14 > 0 ? technicals.atr14 : spot * 0.005;
  const supPx = strongestSupport?.price ?? lowerPutWall?.strike ?? spot * 0.985;
  const resPx = strongestResistance?.price ?? upperCallWall?.strike ?? spot * 1.015;
  const cwPx = callWall?.strike ?? resPx;
  const pwPx = putWall?.strike ?? supPx;
  const flipPx = gammaFlip ?? spot;

  const calcRR = (entry: number, stop: number, target: number) => {
    const risk = Math.abs(entry - stop);
    const reward = Math.abs(target - entry);
    return risk > 0 ? Number((reward / risk).toFixed(2)) : 0;
  };

  const tradeSetups: TradeSetup[] = [];

  if (regime === 'POSITIVE_GAMMA') {
    // 1. Primary: Support Bounce / Mean Reversion Long
    const eLow = roundToStep(supPx, step);
    const eHigh = roundToStep(supPx + Math.min(atr * 0.6, spot * 0.003), step);
    const mid = (eLow + eHigh) / 2;
    const stop = roundToStep(supPx - Math.max(atr * 1.4, spot * 0.006), step);
    const t1 = roundToStep(maxPain && maxPain > mid * 1.003 ? maxPain : (mid + resPx) / 2, step);
    const t2 = roundToStep(Math.max(resPx, t1 + atr), step);
    tradeSetups.push({
      id: 'primary-pos-long',
      title: 'Mean-Reversion Dip Buy at Gamma Support',
      tag: 'GEX Bounce',
      direction: 'LONG',
      entryLow: Math.min(eLow, eHigh),
      entryHigh: Math.max(eLow, eHigh),
      stopLoss: stop,
      target1: t1,
      target2: t2,
      rr: calcRR(mid, stop, t2),
      confidence: Math.min(92, Math.max(58, 66 + (technicals.rsi14 && technicals.rsi14 < 45 ? 10 : 0) + (totalNetGex > 0 ? 8 : 0) + (frontDominancePct > 50 ? 5 : 0))),
      trigger: `15m rejection wick or bullish engulfing near ${fmtStrike(supPx, bundle.asset)}`,
      rationale: `Positive Net GEX encourages dealer dip-buying into ${fmtStrike(supPx, bundle.asset)}. Put Wall at ${fmtStrike(pwPx, bundle.asset)} anchors downside unless broken on a closing basis.`,
      isPrimary: true,
    });

    // 2. Call Wall Fade Short
    const seLow = roundToStep(resPx - Math.min(atr * 0.5, spot * 0.0025), step);
    const seHigh = roundToStep(resPx, step);
    const sMid = (seLow + seHigh) / 2;
    const sStop = roundToStep(resPx + Math.max(atr * 1.3, spot * 0.006), step);
    const sT1 = roundToStep(Math.min(maxPain && maxPain < sMid * 0.997 ? maxPain : (sMid + supPx) / 2, sMid - atr), step);
    const sT2 = roundToStep(Math.max(supPx, flipPx * 0.999), step);
    tradeSetups.push({
      id: 'wall-fade-short',
      title: 'Call Wall Fade (Dealer Supply Zone)',
      tag: 'Wall Fade',
      direction: 'SHORT',
      entryLow: Math.min(seLow, seHigh),
      entryHigh: Math.max(seLow, seHigh),
      stopLoss: sStop,
      target1: sT1,
      target2: Math.min(sT2, sT1 - atr * 0.4),
      rr: calcRR(sMid, sStop, Math.min(sT2, sT1)),
      confidence: Math.min(89, Math.max(54, 62 + (technicals.rsi14 && technicals.rsi14 > 58 ? 10 : 0) + (cwPx === resPx ? 9 : 4))),
      trigger: `Upper wick rejection + falling 15m volume at ${fmtStrike(resPx, bundle.asset)}`,
      rationale: `Heavy Call GEX overhead forces dealers to sell strength into ${fmtStrike(cwPx, bundle.asset)}. Fade weak rallies targeting reversion toward Max Pain / Gamma Flip.`,
      isPrimary: false,
    });

    // 3. Breakdown contingency below Flip
    const bEntry = roundToStep(Math.min(flipPx, supPx) - atr * 0.35, step);
    const bStop = roundToStep(Math.min(flipPx, supPx) + atr * 0.9, step);
    const bT1 = roundToStep(secondarySupport?.price ?? bEntry - atr * 2.5, step);
    const bT2 = roundToStep(expectedLow && expectedLow < bT1 ? expectedLow : bT1 - atr * 2.0, step);
    tradeSetups.push({
      id: 'flip-breakdown',
      title: 'Gamma Flip Breakdown (Regime Shift)',
      tag: 'Flip Break',
      direction: 'SHORT',
      entryLow: roundToStep(bEntry - atr * 0.25, step),
      entryHigh: bEntry,
      stopLoss: bStop,
      target1: Math.min(bT1, bEntry - atr * 0.8),
      target2: Math.min(bT2, bT1 - atr * 0.8),
      rr: calcRR(bEntry, bStop, Math.min(bT2, bEntry - atr * 2)),
      confidence: Math.min(82, Math.max(50, 56 + (technicals.trend === 'BEARISH' ? 12 : 0) + (pcrOi > 1.0 ? 6 : 0))),
      trigger: `Two consecutive 15m closes below ${fmtPrice(Math.min(flipPx, supPx), bundle.asset)}`,
      rationale: `Losing Gamma Flip shifts dealers from stabilizing to pro-cyclical selling, opening vacuum acceleration toward lower put clusters.`,
      isPrimary: false,
    });
  } else if (regime === 'FLIP_TRANSITION') {
    // Primary: Breakout LONG above flip
    const lEntry = roundToStep(flipPx + atr * 0.3, step);
    const lStop = roundToStep(flipPx - atr * 0.85, step);
    const lT1 = roundToStep(Math.max(resPx, lEntry + atr * 1.6), step);
    const lT2 = roundToStep(Math.max(cwPx, lT1 + atr * 1.2), step);
    tradeSetups.push({
      id: 'flip-breakout-long',
      title: 'Flip Reclaim Momentum Long',
      tag: 'Flip Trigger',
      direction: 'LONG',
      entryLow: roundToStep(flipPx + atr * 0.15, step),
      entryHigh: lEntry,
      stopLoss: lStop,
      target1: lT1,
      target2: lT2,
      rr: calcRR(lEntry, lStop, lT2),
      confidence: Math.min(86, Math.max(55, 62 + (technicals.trend === 'BULLISH' ? 10 : 0) + (pcrOi < 0.8 ? 6 : 0))),
      trigger: `Strong 15m close above ${fmtPrice(flipPx + atr * 0.2, bundle.asset)} with >1.2× avg vol`,
      rationale: `Spot sits right on the Zero Gamma pivot (${fmtPrice(flipPx, bundle.asset)}). Reclaiming positive gamma calms downside hedges and targets the Call Wall magnet at ${fmtStrike(cwPx, bundle.asset)}.`,
      isPrimary: bias !== 'BEARISH',
    });

    // Breakdown SHORT below flip
    const sEntry = roundToStep(flipPx - atr * 0.3, step);
    const sStop = roundToStep(flipPx + atr * 0.85, step);
    const sT1 = roundToStep(Math.min(supPx, sEntry - atr * 1.6), step);
    const sT2 = roundToStep(Math.min(expectedLow ?? sT1 - atr * 1.5, sT1 - atr * 1.0), step);
    tradeSetups.push({
      id: 'flip-reject-short',
      title: 'Flip Rejection Breakdown Short',
      tag: 'Flip Break',
      direction: 'SHORT',
      entryLow: sEntry,
      entryHigh: roundToStep(flipPx - atr * 0.15, step),
      stopLoss: sStop,
      target1: sT1,
      target2: sT2,
      rr: calcRR(sEntry, sStop, sT2),
      confidence: Math.min(86, Math.max(55, 62 + (technicals.trend === 'BEARISH' ? 10 : 0) + (pcrOi > 1.0 ? 6 : 0))),
      trigger: `15m breakdown close below ${fmtPrice(flipPx - atr * 0.2, bundle.asset)}`,
      rationale: `Rejection at the Gamma Flip pushes dealers into negative gamma where hedging amplifies selling into ${fmtStrike(supPx, bundle.asset)} and lower put strikes.`,
      isPrimary: bias === 'BEARISH',
    });

    // Range scalp while inside flip band
    tradeSetups.push({
      id: 'flip-range-wait',
      title: 'Pin-Channel Range Play (Wait for Expansion)',
      tag: 'Range Scalp',
      direction: 'RANGE',
      entryLow: roundToStep(Math.max(supPx, flipPx - atr * 0.9), step),
      entryHigh: roundToStep(Math.min(resPx, flipPx + atr * 0.9), step),
      stopLoss: roundToStep(flipPx - atr * 1.8, step),
      target1: roundToStep(flipPx, step),
      target2: roundToStep(resPx, step),
      rr: 1.5,
      confidence: Math.min(78, 52 + Math.round(pinRiskScore * 0.22)),
      trigger: `Fade extremes inside the ${fmtPrice(flipPx - atr * 0.8, bundle.asset)} – ${fmtPrice(flipPx + atr * 0.8, bundle.asset)} chop band`,
      rationale: `High transition chop risk while spot hugs Zero Gamma. Keep size reduced until a clean 15m directional break confirms regime.`,
      isPrimary: false,
    });
  } else {
    // NEGATIVE GAMMA
    const sLow = roundToStep(spot - atr * 0.15, step);
    const sHigh = roundToStep(Math.min(resPx, spot + atr * 0.5), step);
    const sMid = (sLow + sHigh) / 2;
    const sStop = roundToStep(Math.min(flipPx + atr * 0.6, sHigh + atr * 1.3), step);
    const sT1 = roundToStep(Math.min(supPx, sMid - atr * 1.5), step);
    const sT2 = roundToStep(Math.min(expectedLow ?? sT1 - atr * 2, sT1 - atr * 1.2), step);
    tradeSetups.push({
      id: 'neg-gamma-short',
      title: 'Negative Gamma Momentum Short',
      tag: 'Momentum',
      direction: 'SHORT',
      entryLow: Math.min(sLow, sHigh),
      entryHigh: Math.max(sLow, sHigh),
      stopLoss: sStop,
      target1: sT1,
      target2: sT2,
      rr: calcRR(sMid, sStop, sT2),
      confidence: Math.min(90, Math.max(58, 66 + (technicals.trend === 'BEARISH' ? 10 : 0) + (totalNetGex < 0 ? 8 : 0))),
      trigger: `Weak bounce into EMA-9/21 or failed reclaim below Gamma Flip (${fmtPrice(flipPx, bundle.asset)})`,
      rationale: `Dealers are short gamma below ${fmtPrice(flipPx, bundle.asset)}, amplifying downside hedging flows toward ${fmtStrike(supPx, bundle.asset)}.`,
      isPrimary: true,
    });

    // Oversold Bounce at deep put wall
    const lLow = roundToStep(pwPx < spot ? pwPx : supPx, step);
    const lHigh = roundToStep(lLow + atr * 0.45, step);
    const lMid = (lLow + lHigh) / 2;
    const lStop = roundToStep(lLow - atr * 1.4, step);
    const lT1 = roundToStep(Math.max(flipPx * 0.998, lMid + atr * 1.8), step);
    const lT2 = roundToStep(Math.max(resPx, lT1 + atr * 1.5), step);
    tradeSetups.push({
      id: 'neg-pw-bounce',
      title: 'Reflex Bounce at Put Wall Exhaustion',
      tag: 'Counter-Trend',
      direction: 'LONG',
      entryLow: lLow,
      entryHigh: lHigh,
      stopLoss: lStop,
      target1: lT1,
      target2: lT2,
      rr: calcRR(lMid, lStop, lT2),
      confidence: Math.min(78, Math.max(46, 52 + (technicals.rsi14 && technicals.rsi14 < 34 ? 14 : 0))),
      trigger: `High-volume 15m capitulation wick reclaiming ${fmtStrike(lLow, bundle.asset)}`,
      rationale: `In negative gamma, sharp flushes into deep Put Walls often trigger short-covering / vanna bounces back toward Gamma Flip.`,
      isPrimary: false,
    });

    // Flip reclaim long
    const rEntry = roundToStep(flipPx + atr * 0.35, step);
    const rStop = roundToStep(flipPx - atr * 0.85, step);
    const rT1 = roundToStep(Math.max(resPx, rEntry + atr * 1.8), step);
    const rT2 = roundToStep(Math.max(cwPx, rT1 + atr * 1.2), step);
    tradeSetups.push({
      id: 'neg-flip-reclaim',
      title: 'Gamma Flip Reclaim Squeeze Long',
      tag: 'Regime Flip',
      direction: 'LONG',
      entryLow: roundToStep(flipPx + atr * 0.15, step),
      entryHigh: rEntry,
      stopLoss: rStop,
      target1: rT1,
      target2: rT2,
      rr: calcRR(rEntry, rStop, rT2),
      confidence: Math.min(82, Math.max(50, 56 + (technicals.rsi14 && technicals.rsi14 < 40 ? 6 : 0))),
      trigger: `15m candle close firmly above ${fmtPrice(flipPx, bundle.asset)}`,
      rationale: `Re-entering positive gamma forces short-gamma hedges to unwind rapidly, squeezing price toward Call Wall ${fmtStrike(cwPx, bundle.asset)}.`,
      isPrimary: false,
    });
  }

  // Heatmap matrix: top 14 active strikes around spot × all expiries
  const heatmapExpiries = byExpiryAll.slice(0, 7).map((e) => e.expiryDate);
  const strikeAllGex = new Map<number, { totalNet: number; abs: number; cells: Record<string, number> }>();
  for (const o of allParsed) {
    if (!heatmapExpiries.includes(o.expiryDate)) continue;
    const item = strikeAllGex.get(o.strike) || { totalNet: 0, abs: 0, cells: {} };
    item.cells[o.expiryDate] = (item.cells[o.expiryDate] || 0) + o.gexUsd1Pct;
    item.totalNet += o.gexUsd1Pct;
    item.abs += Math.abs(o.gexUsd1Pct);
    strikeAllGex.set(o.strike, item);
  }
  const heatmapRows: HeatmapRow[] = Array.from(strikeAllGex.entries())
    .sort((a, b) => b[1].abs - a[1].abs)
    .slice(0, 14)
    .map(([strike, v]) => ({ strike, cells: v.cells, totalNet: v.totalNet }))
    .sort((a, b) => b.strike - a.strike);

  return {
    asset: bundle.asset,
    spot,
    markPrice: perpMark || spot,
    fundingRatePct,
    change24hPct,
    perpOiUsd,
    perpVol24hUsd,
    asOf: bundle.asOf,
    selectedExpiry,
    weightMode,
    dealerMode,
    contractCount: activeOptions.length,
    totalCallOi,
    totalPutOi,
    totalCallVol,
    totalPutVol,
    pcrOi,
    pcrVol,
    totalCallGex,
    totalPutGex,
    totalNetGex,
    totalAbsGex,
    callWall,
    putWall,
    upperCallWall,
    lowerPutWall,
    strongestSupport,
    secondarySupport,
    strongestResistance,
    secondaryResistance,
    gammaFlip,
    distToFlipPct,
    maxPain,
    frontExpiry: byExpiryAll[0] || null,
    frontDominancePct,
    expectedMoveUsd,
    expectedMovePct,
    expectedHigh,
    expectedLow,
    atmIvPct,
    skew25dPct,
    regime,
    regimeLabel,
    regimeSummary,
    bias,
    pinRiskScore,
    volatilityRiskScore,
    availableExpiries: byExpiryAll,
    byStrike,
    byExpiry: byExpiryAll,
    spotShockCurve,
    heatmapRows,
    heatmapExpiries,
    technicals,
    keyLevels,
    tradeSetups,
    hedgePer1PctUsd: -totalNetGex,
    hedgePer1PctCoins: spot > 0 ? -totalNetGex / spot : 0,
  };
}
