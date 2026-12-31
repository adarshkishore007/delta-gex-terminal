/**
 * Live Delta Exchange India Best Options Trade Builder +
 * Forward-Only Prediction Ledger & Live Result Evaluator.
 *
 * Uses REAL live Delta India option contract symbols, strikes, marks, bids/asks,
 * IVs, and Greeks. Never fabricates past predictions. Zero NaN/Infinity guards.
 */

import type { RawOptionTicker } from '../types';
import type {
  FuturesTradeIdea,
  SmartMoneyAsset,
  SmartMoneySnapshot,
} from './smartMoneyEngine';

export interface LiveOptionLeg {
  side: 'BUY' | 'SELL';
  type: 'call' | 'put';
  symbol: string;
  strike: number;
  mark: number;
  bid: number;
  ask: number;
  iv: number; // decimal e.g. 0.48
  delta: number;
  gamma: number;
  theta: number;
  vega: number;
  qty: number; // positive integer contract lots
}

export interface LiveOptionsTrade {
  id: string;
  strategyId: string;
  name: string;
  direction: 'NEUTRAL' | 'BULLISH' | 'BEARISH' | 'VOLATILITY';
  expiry: string; // YYYY-MM-DD
  dte: number;
  qtyContracts: number;
  contractValue: number;
  legs: LiveOptionLeg[];
  netCreditUsd: number; // > 0 net credit received, < 0 net debit paid
  maxProfitUsd: number;
  maxLossUsd: number; // positive dollar magnitude (or 0 if theoretically unlimited)
  isDefinedRisk: boolean;
  tpPriceNote: string;
  slPriceNote: string;
  tpUsd: number; // positive target profit ($)
  slUsd: number; // negative stop loss ($)
  breakevens: number[];
  popPct: number; // honest 25..85%
  netDelta: number; // signed coin-weighted USD/1$ move (contract_value * qty * delta)
  netThetaPerDay: number; // USD / day
  netGamma: number;
  netVega: number; // USD per 1 vol pt
  estimatedFeesUsd: number; // exact Delta India min(0.01%*notional, 3.5%*premium)*1.18
  confidencePct: number; // honest 46..80%
  whyRightNow: string;
  riskNote: string;
}

export type PredictionStatus = 'OPEN' | 'HIT_TP' | 'HIT_SL' | 'EXPIRED';

export interface PredictionRecord {
  id: string;
  loggedAt: string; // ISO
  asset: SmartMoneyAsset;
  kind: 'OPTIONS' | 'FUTURES';
  title: string;
  direction: string;
  spotAtEntry: number;
  entrySummary: string;
  entryValueUsd: number; // credit/debit or notional reference
  tpUsd: number;
  slUsd: number;
  tpLevel: number | null; // futures spot TP1
  slLevel: number | null; // futures spot SL
  expiry: string | null; // YYYY-MM-DD for options
  confidencePct: number;
  contractValue: number;
  legs: LiveOptionLeg[]; // empty for futures
  status: PredictionStatus;
  currentSpot: number;
  currentPnlUsd: number;
  currentPnlPct: number;
  resolvedAt: string | null;
  outcomeNote: string;
}

export interface PredictionStats {
  total: number;
  open: number;
  wins: number;
  losses: number;
  expired: number;
  winRatePct: number;
  totalPnlUsd: number;
  realizedPnlUsd: number;
  unrealizedPnlUsd: number;
  avgPnlPct: number;
  bestPnlUsd: number;
  worstPnlUsd: number;
}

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

const LEDGER_KEY = 'delta_prediction_ledger_v1';
const PROXY_BASE = '/api/delta/v2';
const DIRECT_BASE = 'https://api.india.delta.exchange/v2';

function safeNum(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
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

function parseExpiryIso(symbol: string): string {
  const code = symbol.split('-')[3] || '';
  if (!/^\d{6}$/.test(code)) return '';
  return `20${code.slice(4, 6)}-${code.slice(2, 4)}-${code.slice(0, 2)}`;
}

function calcOptionLegFeeUsd(spot: number, mark: number, qtyCoins: number): number {
  if (qtyCoins <= 0 || spot <= 0 || mark <= 0) return 0;
  const rawNotional = 0.0001 * spot * qtyCoins;
  const premCap = 0.035 * mark * qtyCoins;
  return Math.min(rawNotional, premCap) * 1.18;
}

function computePopFromPayoff(
  spot: number,
  iv: number,
  dteDays: number,
  breakevens: number[],
  direction: LiveOptionsTrade['direction']
): number {
  if (spot <= 0 || breakevens.length === 0) return 50;
  const T = Math.max(dteDays / 365, 1 / 365);
  const sigma = Math.max(0.08, iv);
  const sd = sigma * Math.sqrt(T);

  const probAbove = (k: number) => {
    if (k <= 0) return 1;
    const d2 = (Math.log(spot / k) - 0.5 * sigma * sigma * T) / sd;
    return ncdf(d2);
  };

  let pop = 0.5;
  if (breakevens.length >= 2) {
    const lo = Math.min(breakevens[0], breakevens[1]);
    const hi = Math.max(breakevens[0], breakevens[1]);
    const inside = Math.max(0, probAbove(lo) - probAbove(hi));
    pop = direction === 'VOLATILITY' ? 1 - inside : inside;
  } else {
    const k = breakevens[0];
    pop = direction === 'BULLISH' ? probAbove(k) : 1 - probAbove(k);
  }
  return Math.round(clamp(pop * 100, 25, 85));
}

async function fetchLiveOptionChain(
  asset: SmartMoneyAsset,
  signal?: AbortSignal
): Promise<RawOptionTicker[]> {
  const path = `/tickers?contract_types=call_options,put_options&underlying_asset_symbols=${asset}&_t=${Date.now()}`;
  const tryUrl = async (base: string) => {
    const res = await fetch(`${base}${path}`, { signal, cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    return Array.isArray(json?.result) ? (json.result as RawOptionTicker[]) : [];
  };
  try {
    return await tryUrl(PROXY_BASE);
  } catch (err) {
    if (signal?.aborted) throw err;
    return await tryUrl(DIRECT_BASE);
  }
}

interface ParsedLiveOpt {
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

function parseChain(raw: RawOptionTicker[], asset: SmartMoneyAsset, fallbackIv: number): ParsedLiveOpt[] {
  const out: ParsedLiveOpt[] = [];
  const hr = SETTLEMENT_HOUR[asset];
  const now = Date.now();
  for (const o of raw) {
    const strike = safeNum(o.strike_price, 0);
    const mark = safeNum(o.mark_price, 0);
    if (strike <= 0 || mark <= 0) continue;
    const expiry = parseExpiryIso(o.symbol);
    if (!expiry) continue;
    const expMs = Date.parse(`${expiry}T${String(hr).padStart(2, '0')}:00:00Z`);
    const dte = (expMs - now) / 86400000;
    if (dte < 0.08) continue;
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

function pickBestExpiry(opts: ParsedLiveOpt[], preferredDte: number): string | null {
  const byExp = new Map<string, { dte: number; count: number }>();
  for (const o of opts) {
    const cur = byExp.get(o.expiry) ?? { dte: o.dte, count: 0 };
    cur.count++;
    byExp.set(o.expiry, cur);
  }
  const viable = [...byExp.entries()]
    .filter(([, v]) => v.count >= 8)
    .sort((a, b) => Math.abs(a[1].dte - preferredDte) - Math.abs(b[1].dte - preferredDte));
  if (viable.length > 0) return viable[0][0];
  const any = [...byExp.entries()].sort((a, b) => b[1].count - a[1].count);
  return any.length > 0 ? any[0][0] : null;
}

function nearestByDelta(
  pool: ParsedLiveOpt[],
  type: 'call' | 'put',
  targetAbsDelta: number,
  filterFn?: (o: ParsedLiveOpt) => boolean
): ParsedLiveOpt | null {
  const cands = pool.filter((o) => o.type === type && (!filterFn || filterFn(o)));
  if (!cands.length) return null;
  cands.sort(
    (a, b) =>
      Math.abs(Math.abs(a.delta) - targetAbsDelta) - Math.abs(Math.abs(b.delta) - targetAbsDelta)
  );
  return cands[0];
}

function nearestByStrike(
  pool: ParsedLiveOpt[],
  type: 'call' | 'put',
  targetStrike: number
): ParsedLiveOpt | null {
  const cands = pool.filter((o) => o.type === type);
  if (!cands.length) return null;
  cands.sort((a, b) => Math.abs(a.strike - targetStrike) - Math.abs(b.strike - targetStrike));
  return cands[0];
}

function assembleTrade(
  id: string,
  strategyId: string,
  name: string,
  direction: LiveOptionsTrade['direction'],
  legsSpec: Array<{ side: 'BUY' | 'SELL'; opt: ParsedLiveOpt }>,
  spot: number,
  qtyContracts: number,
  contractValue: number,
  expiry: string,
  dte: number,
  atmIv: number,
  confidencePct: number,
  whyRightNow: string,
  riskNote: string
): LiveOptionsTrade {
  const qty = Math.max(1, Math.round(qtyContracts));
  const qtyCoins = qty * contractValue;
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

  let netCreditUsd = 0;
  let estimatedFeesUsd = 0;
  let netDelta = 0;
  let netThetaPerDay = 0;
  let netGamma = 0;
  let netVega = 0;

  for (const l of legs) {
    const sign = l.side === 'SELL' ? 1 : -1;
    netCreditUsd += sign * l.mark * qtyCoins;
    estimatedFeesUsd += calcOptionLegFeeUsd(spot, l.mark, qtyCoins);
    // Position Greeks signed relative to trader
    netDelta += -sign * l.delta * qtyCoins;
    netThetaPerDay += -sign * l.theta * qtyCoins;
    netGamma += -sign * l.gamma * qtyCoins;
    netVega += -sign * l.vega * qtyCoins;
  }

  // Compute exact payoff curve bounds across candidate strikes + extremes
  const strikes = [...new Set(legs.map((l) => l.strike))].sort((a, b) => a - b);
  const grid: number[] = [Math.max(1, strikes[0] * 0.65)];
  for (let i = 0; i < strikes.length; i++) {
    grid.push(strikes[i]);
    if (i < strikes.length - 1) grid.push((strikes[i] + strikes[i + 1]) / 2);
  }
  grid.push(strikes[strikes.length - 1] * 1.35);

  const evalPayoffAt = (S: number) => {
    let p = netCreditUsd;
    for (const l of legs) {
      const sign = l.side === 'SELL' ? -1 : 1;
      const intr = l.type === 'call' ? Math.max(0, S - l.strike) : Math.max(0, l.strike - S);
      p += sign * intr * qtyCoins;
    }
    return p;
  };

  let maxProfit = -Infinity;
  let maxLoss = Infinity;
  for (const S of grid) {
    const p = evalPayoffAt(S);
    if (p > maxProfit) maxProfit = p;
    if (p < maxLoss) maxLoss = p;
  }

  // Find approximate breakevens by sign crossings on fine scan
  const breakevens: number[] = [];
  const loS = Math.max(1, strikes[0] * 0.8);
  const hiS = strikes[strikes.length - 1] * 1.2;
  const steps = 120;
  let prevS = loS;
  let prevP = evalPayoffAt(loS);
  for (let i = 1; i <= steps; i++) {
    const curS = loS + ((hiS - loS) * i) / steps;
    const curP = evalPayoffAt(curS);
    if ((prevP < 0 && curP >= 0) || (prevP > 0 && curP <= 0)) {
      const frac = Math.abs(prevP) / Math.max(1e-9, Math.abs(prevP) + Math.abs(curP));
      breakevens.push(Number((prevS + frac * (curS - prevS)).toFixed(spot > 10000 ? 0 : 1)));
    }
    prevS = curS;
    prevP = curP;
  }

  const maxProfitUsd = Math.max(0.01, maxProfit);
  const maxLossUsd = Math.max(0.01, Math.abs(Math.min(0, maxLoss)));
  const isCredit = netCreditUsd >= 0;
  const tpUsd = isCredit
    ? Number((Math.max(netCreditUsd, maxProfitUsd * 0.5) * 0.55).toFixed(2))
    : Number((Math.min(maxProfitUsd, Math.abs(netCreditUsd) * 0.75)).toFixed(2));
  const slUsd = isCredit
    ? -Number((Math.min(maxLossUsd, Math.max(Math.abs(netCreditUsd) * 1.5, maxProfitUsd * 0.8))).toFixed(2))
    : -Number((Math.min(maxLossUsd, Math.abs(netCreditUsd) * 0.55)).toFixed(2));

  const tpPriceNote = isCredit
    ? `Close at ~55% of max credit (+$${tpUsd.toFixed(2)}) or hold OTM for $0 expiry fee.`
    : `Take profit at +75% on debit (+$${tpUsd.toFixed(2)}) on volatility expansion.`;
  const slPriceNote = isCredit
    ? `Exit if mark loss hits ~$${Math.abs(slUsd).toFixed(2)} (~1.5× credit) or short strike breached.`
    : `Exit if debit value drops ~55% (-$${Math.abs(slUsd).toFixed(2)}).`;

  const popPct = computePopFromPayoff(spot, atmIv, dte, breakevens, direction);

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
    netCreditUsd: Number(netCreditUsd.toFixed(2)),
    maxProfitUsd: Number(maxProfitUsd.toFixed(2)),
    maxLossUsd: Number(maxLossUsd.toFixed(2)),
    isDefinedRisk: true,
    tpPriceNote,
    slPriceNote,
    tpUsd,
    slUsd,
    breakevens: breakevens.slice(0, 2),
    popPct,
    netDelta: Number(netDelta.toFixed(4)),
    netThetaPerDay: Number(netThetaPerDay.toFixed(2)),
    netGamma: Number(netGamma.toFixed(6)),
    netVega: Number(netVega.toFixed(2)),
    estimatedFeesUsd: Number(estimatedFeesUsd.toFixed(2)),
    confidencePct: Math.round(clamp(confidencePct, 46, 80)),
    whyRightNow,
    riskNote,
  };
}

export async function buildBestOptionsTrades(
  snapshot: SmartMoneySnapshot,
  qtyContracts = 100,
  signal?: AbortSignal
): Promise<LiveOptionsTrade[]> {
  const asset = snapshot.asset;
  const contractValue = CONTRACT_VALUES[asset];
  const { spot, callWall, putWall, maxPain, gammaFlip, gammaRegime, atmIv, pcrOi } = snapshot.summary;

  const rawChain = await fetchLiveOptionChain(asset, signal);
  const parsed = parseChain(rawChain, asset, atmIv);
  if (!parsed.length) return [];

  // BTC/ETH prefer ~7DTE (sweet spot from Phase 1); XAUT uses live 1DTE/2DTE
  const prefDte = asset === 'XAUT' ? 1 : 7;
  const expiry = pickBestExpiry(parsed, prefDte);
  if (!expiry) return [];
  const pool = parsed.filter((o) => o.expiry === expiry);
  const dte = pool[0]?.dte ?? 1;
  const trades: LiveOptionsTrade[] = [];

  // 1) Defined-Risk Income Setup: Iron Condor (around walls / 15d-5d)
  const icPutS = nearestByDelta(pool, 'put', 0.16, (o) => o.strike < spot);
  const icPutL = icPutS ? nearestByDelta(pool, 'put', 0.06, (o) => o.strike < icPutS.strike) : null;
  const icCallS = nearestByDelta(pool, 'call', 0.16, (o) => o.strike > spot);
  const icCallL = icCallS ? nearestByDelta(pool, 'call', 0.06, (o) => o.strike > icCallS.strike) : null;
  if (icPutS && icPutL && icCallS && icCallL) {
    trades.push(
      assembleTrade(
        `${asset}-live-ic-${expiry}`,
        'iron_condor',
        `Defined-Risk Iron Condor (${expiry})`,
        'NEUTRAL',
        [
          { side: 'SELL', opt: icPutS },
          { side: 'BUY', opt: icPutL },
          { side: 'SELL', opt: icCallS },
          { side: 'BUY', opt: icCallL },
        ],
        spot,
        qtyContracts,
        contractValue,
        expiry,
        dte,
        atmIv,
        gammaRegime === 'pinning' ? 74 : 58,
        gammaRegime === 'pinning'
          ? `Net GEX is positive (pinning regime) between Put Wall $${putWall.toLocaleString()} and Call Wall $${callWall.toLocaleString()}. Ideal for theta capture.`
          : `Harvests elevated ${(atmIv * 100).toFixed(1)}% IV with strictly capped wing risk.`,
        `Close early at 1.5×–2× credit stop-loss if price breaks out past short strikes. Mind 4-leg fee drag on tiny lot sizes.`
      )
    );
  }

  // 2) ATM Pin Setup: Iron Butterfly (centered at Max Pain / Spot — Phase 1 XAUT 1DTE winner!)
  const targetPin = Math.abs(maxPain - spot) / Math.max(1, spot) < 0.05 ? maxPain : spot;
  const atmC = nearestByStrike(pool, 'call', targetPin);
  const atmP = atmC ? nearestByStrike(pool, 'put', atmC.strike) : null;
  const flyPutL = atmP ? nearestByDelta(pool, 'put', 0.15, (o) => o.strike < atmP.strike) : null;
  const flyCallL = atmC ? nearestByDelta(pool, 'call', 0.15, (o) => o.strike > atmC.strike) : null;
  if (atmC && atmP && flyPutL && flyCallL) {
    trades.push(
      assembleTrade(
        `${asset}-live-fly-${expiry}`,
        'iron_butterfly',
        `ATM Iron Butterfly Pin (${atmC.strike.toLocaleString()})`,
        'NEUTRAL',
        [
          { side: 'SELL', opt: atmP },
          { side: 'SELL', opt: atmC },
          { side: 'BUY', opt: flyPutL },
          { side: 'BUY', opt: flyCallL },
        ],
        spot,
        qtyContracts,
        contractValue,
        expiry,
        dte,
        atmIv,
        asset === 'XAUT' ? 72 : gammaRegime === 'pinning' ? 68 : 54,
        asset === 'XAUT'
          ? `Phase 1 #1 live XAUT 1DTE options strategy (tightest ATM spread on Delta India). Targets Max Pain $${maxPain.toLocaleString()}.`
          : `High credit-to-width pin centered near $${atmC.strike.toLocaleString()} (Max Pain magnet $${maxPain.toLocaleString()}).`,
        `Needs spot to stay near body; take profit at 50% credit to avoid final-hour pin risk.`
      )
    );
  }

  // 3) Directional Credit Spread (Bull Put or Bear Call based on Gamma Flip + PCR)
  const isBullishBias = spot >= gammaFlip || pcrOi >= 1.15;
  if (isBullishBias) {
    const bpS = nearestByDelta(pool, 'put', 0.25, (o) => o.strike < spot);
    const bpL = bpS ? nearestByDelta(pool, 'put', 0.10, (o) => o.strike < bpS.strike) : null;
    if (bpS && bpL) {
      trades.push(
        assembleTrade(
          `${asset}-live-bps-${expiry}`,
          'bull_put_spread',
          `Bull Put Credit Spread (${bpS.strike.toLocaleString()}/${bpL.strike.toLocaleString()})`,
          'BULLISH',
          [
            { side: 'SELL', opt: bpS },
            { side: 'BUY', opt: bpL },
          ],
          spot,
          qtyContracts,
          contractValue,
          expiry,
          dte,
          atmIv,
          64,
          `Spot sits near/above Gamma Flip ($${gammaFlip.toLocaleString()}) with PCR ${pcrOi.toFixed(2)}. Sells downside fear below support.`,
          `Defined risk, but watch Put Wall ($${putWall.toLocaleString()}) breakdown.`
        )
      );
    }
  } else {
    const bcS = nearestByDelta(pool, 'call', 0.25, (o) => o.strike > spot);
    const bcL = bcS ? nearestByDelta(pool, 'call', 0.10, (o) => o.strike > bcS.strike) : null;
    if (bcS && bcL) {
      trades.push(
        assembleTrade(
          `${asset}-live-bcs-${expiry}`,
          'bear_call_spread',
          `Bear Call Credit Spread (${bcS.strike.toLocaleString()}/${bcL.strike.toLocaleString()})`,
          'BEARISH',
          [
            { side: 'SELL', opt: bcS },
            { side: 'BUY', opt: bcL },
          ],
          spot,
          qtyContracts,
          contractValue,
          expiry,
          dte,
          atmIv,
          65,
          `Spot below Gamma Flip ($${gammaFlip.toLocaleString()}) with Call Wall resistance at $${callWall.toLocaleString()}.`,
          `Defined risk; exit promptly if Call Wall breaks on surging volume.`
        )
      );
    }
  }

  // 4) Volatility / Breakout Hedge Setup (Reverse Iron Condor)
  const rcPutL = nearestByDelta(pool, 'put', 0.25, (o) => o.strike < spot);
  const rcPutS = rcPutL ? nearestByDelta(pool, 'put', 0.10, (o) => o.strike < rcPutL.strike) : null;
  const rcCallL = nearestByDelta(pool, 'call', 0.25, (o) => o.strike > spot);
  const rcCallS = rcCallL ? nearestByDelta(pool, 'call', 0.10, (o) => o.strike > rcCallL.strike) : null;
  if (rcPutL && rcPutS && rcCallL && rcCallS) {
    trades.push(
      assembleTrade(
        `${asset}-live-ric-${expiry}`,
        'reverse_iron_condor',
        `Breakout Reverse Iron Condor (${expiry})`,
        'VOLATILITY',
        [
          { side: 'BUY', opt: rcPutL },
          { side: 'SELL', opt: rcPutS },
          { side: 'BUY', opt: rcCallL },
          { side: 'SELL', opt: rcCallS },
        ],
        spot,
        qtyContracts,
        contractValue,
        expiry,
        dte,
        atmIv,
        gammaRegime === 'volatile_breakout' ? 66 : 49,
        gammaRegime === 'volatile_breakout'
          ? `Negative Net GEX favors large directional breakouts in either direction — capped debit entry.`
          : `Cheap convex hedge against a surprise break outside $${putWall.toLocaleString()}–$${callWall.toLocaleString()}.`,
        `Loses debit if spot stays pinned inside the walls into expiry.`
      )
    );
  }

  return trades;
}

// ---------- Prediction Ledger (Forward-Only, Zero Fabricated Seed Data) ----------

export function loadPredictions(): PredictionRecord[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(LEDGER_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? (arr as PredictionRecord[]) : [];
  } catch {
    return [];
  }
}

function savePredictions(records: PredictionRecord[]): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(LEDGER_KEY, JSON.stringify(records));
  } catch {
    // Ignore storage errors
  }
}

export function logOptionsPrediction(
  trade: LiveOptionsTrade,
  spot: number,
  asset: SmartMoneyAsset
): PredictionRecord {
  const rec: PredictionRecord = {
    id: `opt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    loggedAt: new Date().toISOString(),
    asset,
    kind: 'OPTIONS',
    title: trade.name,
    direction: trade.direction,
    spotAtEntry: spot,
    entrySummary: `${trade.qtyContracts} lots | ${trade.netCreditUsd >= 0 ? 'Credit' : 'Debit'} $${Math.abs(trade.netCreditUsd).toFixed(2)}`,
    entryValueUsd: trade.netCreditUsd,
    tpUsd: trade.tpUsd,
    slUsd: trade.slUsd,
    tpLevel: null,
    slLevel: null,
    expiry: trade.expiry,
    confidencePct: trade.confidencePct,
    contractValue: trade.contractValue,
    legs: trade.legs,
    status: 'OPEN',
    currentSpot: spot,
    currentPnlUsd: 0,
    currentPnlPct: 0,
    resolvedAt: null,
    outcomeNote: 'Live forward tracking started.',
  };
  const next = [rec, ...loadPredictions()];
  savePredictions(next);
  return rec;
}

export function logFuturesPrediction(
  idea: FuturesTradeIdea,
  spot: number,
  asset: SmartMoneyAsset
): PredictionRecord {
  const rec: PredictionRecord = {
    id: `fut-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    loggedAt: new Date().toISOString(),
    asset,
    kind: 'FUTURES',
    title: idea.title,
    direction: idea.direction,
    spotAtEntry: spot,
    entrySummary: `Entry ${idea.entryZone} | R:R ${idea.riskReward}`,
    entryValueUsd: spot * 0.1, // normalized 0.1 coin notional reference ($ PnL scaled cleanly)
    tpUsd: Math.abs(idea.tp1 - spot) * 0.1,
    slUsd: -Math.abs(spot - idea.stopLoss) * 0.1,
    tpLevel: idea.tp1,
    slLevel: idea.stopLoss,
    expiry: null,
    confidencePct: idea.confidencePct,
    contractValue: CONTRACT_VALUES[asset],
    legs: [],
    status: 'OPEN',
    currentSpot: spot,
    currentPnlUsd: 0,
    currentPnlPct: 0,
    resolvedAt: null,
    outcomeNote: 'Live forward tracking started.',
  };
  const next = [rec, ...loadPredictions()];
  savePredictions(next);
  return rec;
}

export function evaluatePredictions(
  asset: SmartMoneyAsset,
  liveSpot: number,
  liveOptionTickers?: RawOptionTicker[]
): PredictionRecord[] {
  const records = loadPredictions();
  const bySymbol = new Map<string, number>();
  if (Array.isArray(liveOptionTickers)) {
    for (const t of liveOptionTickers) {
      const m = safeNum(t.mark_price, 0);
      if (t.symbol && m > 0) bySymbol.set(t.symbol, m);
    }
  }
  const hr = SETTLEMENT_HOUR[asset];
  const nowMs = Date.now();

  const updated = records.map((rec) => {
    if (rec.asset !== asset || rec.status !== 'OPEN') return rec;
    let pnlUsd = rec.currentPnlUsd;
    let pnlPct = rec.currentPnlPct;
    let status: PredictionStatus = 'OPEN';
    let resolvedAt: string | null = null;
    let note = rec.outcomeNote;

    if (rec.kind === 'OPTIONS' && rec.legs.length > 0) {
      const expMs = rec.expiry ? Date.parse(`${rec.expiry}T${String(hr).padStart(2, '0')}:00:00Z`) : Infinity;
      const isExpired = nowMs >= expMs;
      let legValueNow = 0;
      for (const l of rec.legs) {
        const qtyCoins = l.qty * rec.contractValue;
        const sign = l.side === 'SELL' ? -1 : 1;
        const priceNow = isExpired
          ? l.type === 'call'
            ? Math.max(0, liveSpot - l.strike)
            : Math.max(0, l.strike - liveSpot)
          : bySymbol.get(l.symbol) ?? l.mark;
        legValueNow += sign * priceNow * qtyCoins;
      }
      pnlUsd = rec.entryValueUsd + legValueNow;
      const denom = Math.max(1, Math.abs(rec.entryValueUsd), Math.abs(rec.slUsd));
      pnlPct = (pnlUsd / denom) * 100;

      if (pnlUsd >= rec.tpUsd && rec.tpUsd > 0) {
        status = 'HIT_TP';
        resolvedAt = new Date().toISOString();
        note = `Target reached (+$${pnlUsd.toFixed(2)}).`;
      } else if (pnlUsd <= rec.slUsd && rec.slUsd < 0) {
        status = 'HIT_SL';
        resolvedAt = new Date().toISOString();
        note = `Stop-loss triggered ($${pnlUsd.toFixed(2)}).`;
      } else if (isExpired) {
        status = 'EXPIRED';
        resolvedAt = new Date().toISOString();
        note = `Settled at expiry ($${liveSpot.toLocaleString()}): ${pnlUsd >= 0 ? '+' : ''}$${pnlUsd.toFixed(2)}.`;
      } else {
        note = `Live MTM: ${pnlUsd >= 0 ? '+' : ''}$${pnlUsd.toFixed(2)}.`;
      }
    } else if (rec.kind === 'FUTURES' && rec.spotAtEntry > 0) {
      const dir = rec.direction === 'SHORT' ? -1 : rec.direction === 'LONG' ? 1 : 0;
      if (dir !== 0) {
        pnlPct = dir * ((liveSpot - rec.spotAtEntry) / rec.spotAtEntry) * 100;
        pnlUsd = (pnlPct / 100) * Math.max(1, rec.entryValueUsd);
        if (rec.tpLevel !== null && ((dir === 1 && liveSpot >= rec.tpLevel) || (dir === -1 && liveSpot <= rec.tpLevel))) {
          status = 'HIT_TP';
          resolvedAt = new Date().toISOString();
          note = `Hit TP1 $${rec.tpLevel.toLocaleString()}.`;
        } else if (rec.slLevel !== null && ((dir === 1 && liveSpot <= rec.slLevel) || (dir === -1 && liveSpot >= rec.slLevel))) {
          status = 'HIT_SL';
          resolvedAt = new Date().toISOString();
          note = `Hit SL $${rec.slLevel.toLocaleString()}.`;
        } else {
          note = `Tracking live (${pnlPct >= 0 ? '+' : ''}${pnlPct.toFixed(2)}%).`;
        }
      }
    }

    return {
      ...rec,
      currentSpot: liveSpot,
      currentPnlUsd: Number(pnlUsd.toFixed(2)),
      currentPnlPct: Number(pnlPct.toFixed(2)),
      status,
      resolvedAt,
      outcomeNote: note,
    };
  });

  savePredictions(updated);
  return updated;
}

export function deletePrediction(id: string): PredictionRecord[] {
  const next = loadPredictions().filter((r) => r.id !== id);
  savePredictions(next);
  return next;
}

export function clearPredictions(asset?: SmartMoneyAsset): PredictionRecord[] {
  const next = asset ? loadPredictions().filter((r) => r.asset !== asset) : [];
  savePredictions(next);
  return next;
}

export function computePredictionStats(
  records: PredictionRecord[],
  assetFilter?: SmartMoneyAsset | 'ALL'
): PredictionStats {
  const list = assetFilter && assetFilter !== 'ALL' ? records.filter((r) => r.asset === assetFilter) : records;
  const total = list.length;
  const open = list.filter((r) => r.status === 'OPEN').length;
  const wins = list.filter((r) => r.status === 'HIT_TP' || (r.status === 'EXPIRED' && r.currentPnlUsd > 0)).length;
  const losses = list.filter((r) => r.status === 'HIT_SL' || (r.status === 'EXPIRED' && r.currentPnlUsd < 0)).length;
  const expired = list.filter((r) => r.status === 'EXPIRED').length;
  const closedCount = wins + losses;
  const winRatePct = closedCount > 0 ? Number(((wins / closedCount) * 100).toFixed(1)) : 0;

  let realized = 0;
  let unrealized = 0;
  let sumPct = 0;
  let best = 0;
  let worst = 0;
  for (let i = 0; i < list.length; i++) {
    const r = list[i];
    if (r.status === 'OPEN') unrealized += r.currentPnlUsd;
    else realized += r.currentPnlUsd;
    sumPct += r.currentPnlPct;
    if (i === 0 || r.currentPnlUsd > best) best = r.currentPnlUsd;
    if (i === 0 || r.currentPnlUsd < worst) worst = r.currentPnlUsd;
  }

  return {
    total,
    open,
    wins,
    losses,
    expired,
    winRatePct,
    totalPnlUsd: Number((realized + unrealized).toFixed(2)),
    realizedPnlUsd: Number(realized.toFixed(2)),
    unrealizedPnlUsd: Number(unrealized.toFixed(2)),
    avgPnlPct: total > 0 ? Number((sumPct / total).toFixed(2)) : 0,
    bestPnlUsd: Number(best.toFixed(2)),
    worstPnlUsd: Number(worst.toFixed(2)),
  };
}

export function exportPredictionsCsv(records: PredictionRecord[]): string {
  const header = [
    'id',
    'loggedAt',
    'asset',
    'kind',
    'title',
    'direction',
    'spotAtEntry',
    'currentSpot',
    'entrySummary',
    'tpUsd',
    'slUsd',
    'currentPnlUsd',
    'currentPnlPct',
    'status',
    'expiry',
    'resolvedAt',
    'outcomeNote',
  ].join(',');
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = records.map((r) =>
    [
      r.id,
      r.loggedAt,
      r.asset,
      r.kind,
      r.title,
      r.direction,
      r.spotAtEntry,
      r.currentSpot,
      r.entrySummary,
      r.tpUsd,
      r.slUsd,
      r.currentPnlUsd,
      r.currentPnlPct,
      r.status,
      r.expiry ?? '',
      r.resolvedAt ?? '',
      r.outcomeNote,
    ]
      .map(esc)
      .join(',')
  );
  return [header, ...rows].join('\n');
}
