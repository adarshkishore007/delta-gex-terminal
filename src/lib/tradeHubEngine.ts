/**
 * Unified Paper Trade Hub Engine for Delta Exchange India (`BTC`, `XAUT`, `ETH`).
 *
 * 1. Forward-only Paper Trade Ledger (`localStorage` key `delta_trade_hub_positions_v1`).
 *    Starts completely EMPTY — zero fabricated past trades.
 * 2. Exact Delta Exchange India fees:
 *    - Options: min(0.0001 * notional, 0.035 * premium) * 1.18 ($0 OTM expiry)
 *    - Perps:   (BTC/ETH: 0.0005, XAUT: 0.0001) * notional * 1.18
 * 3. All-Asset Recommended Trades Aggregator (Options + Futures across BTC/XAUT/ETH).
 * 4. Catalog -> Live Builder Leg Matcher for ALL 33 option strategies in `optionsStrategyCatalog.ts`.
 *
 * Hosting-aware: uses `https://api.india.delta.exchange/v2` directly on
 * `*.github.io` / non-localhost HTTPS hosts; `/api/delta/v2` first on localhost.
 */

import type { RawOptionTicker, RawPerpTicker } from '../types';
import {
  buildBigPlayerTradePicks,
  fetchBigPlayersReport,
} from './bigPlayersEngine';
import {
  buildShortDteBigPlayerTrades,
  type BuilderLeg,
  type LiveBuilderChain,
} from './confluenceEngine';
import {
  buildBestOptionsTrades,
  type LiveOptionLeg,
  type LiveOptionsTrade,
} from './optionsPredictions';
import type { StrategyCatalogItem } from './optionsStrategyCatalog';
import {
  fetchSmartMoneySnapshot,
  type FuturesTradeIdea,
  type SmartMoneyAsset,
} from './smartMoneyEngine';

export type HubTradeKind = 'OPTIONS' | 'FUTURES';
export type HubTradeStatus = 'OPEN' | 'CLOSED' | 'HIT_TP' | 'HIT_SL' | 'EXPIRED';

export interface HubPosition {
  id: string;
  openedAt: string;
  closedAt?: string;
  asset: SmartMoneyAsset;
  kind: HubTradeKind;
  title: string;
  direction: string; // LONG | SHORT | NEUTRAL | BULLISH | BEARISH | VOLATILITY | RANGE
  qtyContracts: number;
  contractValue: number;
  entrySpot: number;
  liveSpot: number;
  entryValueUsd: number; // net credit (+) / debit (-) for options, or entry notional for futures
  liveValueUsd: number; // live leg close value (options) or live notional (futures)
  tpUsd: number;
  slUsd: number;
  tpLevel?: number;
  slLevel?: number;
  expiry?: string;
  legs?: LiveOptionLeg[];
  entryFeesUsd: number;
  exitFeesUsd: number;
  grossPnlUsd: number;
  netPnlUsd: number;
  pnlPct: number;
  status: HubTradeStatus;
  notes: string;
}

export interface HubPortfolioStats {
  openCount: number;
  closedCount: number;
  wins: number;
  losses: number;
  winRatePct: number;
  unrealizedPnlUsd: number;
  realizedPnlUsd: number;
  totalNetPnlUsd: number;
  totalFeesUsd: number;
  optionsPnlUsd: number;
  futuresPnlUsd: number;
  bestTradeUsd: number;
  worstTradeUsd: number;
}

export interface RecommendedTradesBundle {
  spots: Record<SmartMoneyAsset, number>;
  options: Array<{ asset: SmartMoneyAsset; source: string; trade: LiveOptionsTrade }>;
  futures: Array<{ asset: SmartMoneyAsset; source: string; idea: FuturesTradeIdea }>;
  fetchedAt: string;
  errors: string[];
}

const HUB_LEDGER_KEY = 'delta_trade_hub_positions_v1';
const PROXY_BASE = '/api/delta/v2';
const DIRECT_BASE = 'https://api.india.delta.exchange/v2';

const ASSET_SPECS: Record<
  SmartMoneyAsset,
  { perpSymbol: string; contractValue: number; perpTakerRate: number; settlementHourUtc: number }
> = {
  BTC: { perpSymbol: 'BTCUSD', contractValue: 0.001, perpTakerRate: 0.0005, settlementHourUtc: 12 },
  XAUT: { perpSymbol: 'XAUTUSD', contractValue: 0.001, perpTakerRate: 0.0001, settlementHourUtc: 16 },
  ETH: { perpSymbol: 'ETHUSD', contractValue: 0.01, perpTakerRate: 0.0005, settlementHourUtc: 12 },
};

function safeNum(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function calcOptionFeeUsd(spot: number, premiumPerCoin: number, qtyCoins: number): number {
  if (qtyCoins <= 0 || spot <= 0 || premiumPerCoin <= 0) return 0;
  const rawNotional = 0.0001 * spot * qtyCoins;
  const premCap = 0.035 * premiumPerCoin * qtyCoins;
  return Math.min(rawNotional, premCap) * 1.18;
}

function calcPerpFeeUsd(asset: SmartMoneyAsset, notionalUsd: number): number {
  const rate = ASSET_SPECS[asset].perpTakerRate;
  return Math.abs(notionalUsd) * rate * 1.18;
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
): Promise<T> {
  const tryFetch = async (base: string) => {
    const res = await fetch(`${base}${path}`, {
      signal,
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new Error(`Delta API ${res.status}`);
    const json = await res.json();
    if (json && json.success === false) throw new Error(json.error?.code || 'Delta API error');
    return json as T;
  };
  if (shouldPreferDirectApi()) return tryFetch(DIRECT_BASE);
  try {
    return await tryFetch(PROXY_BASE);
  } catch (err) {
    if (signal?.aborted) throw err;
    return tryFetch(DIRECT_BASE);
  }
}

// ---------- 1. Ledger Persistence (Starts Empty — Zero Fabricated Trades) ----------

export function loadHubPositions(): HubPosition[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(HUB_LEDGER_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? (arr as HubPosition[]) : [];
  } catch {
    return [];
  }
}

function saveHubPositions(positions: HubPosition[]): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(HUB_LEDGER_KEY, JSON.stringify(positions));
  } catch {
    // Ignore storage errors
  }
}

export function placeOptionsPaperTrade(
  trade: LiveOptionsTrade,
  spot: number,
  asset: SmartMoneyAsset,
  qtyOverride?: number
): HubPosition {
  const spec = ASSET_SPECS[asset];
  const baseQty = Math.max(1, trade.qtyContracts);
  const qty = Math.max(1, Math.round(qtyOverride ?? baseQty));
  const scale = qty / baseQty;
  const qtyCoins = qty * spec.contractValue;

  const scaledLegs: LiveOptionLeg[] = trade.legs.map((l) => ({ ...l, qty }));
  const entryValueUsd = Number((trade.netCreditUsd * scale).toFixed(2));
  let entryFeesUsd = 0;
  for (const l of scaledLegs) {
    entryFeesUsd += calcOptionFeeUsd(spot, l.mark, qtyCoins);
  }
  entryFeesUsd = Number(entryFeesUsd.toFixed(2));

  const pos: HubPosition = {
    id: `hub-opt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    openedAt: new Date().toISOString(),
    asset,
    kind: 'OPTIONS',
    title: trade.name,
    direction: trade.direction,
    qtyContracts: qty,
    contractValue: spec.contractValue,
    entrySpot: spot,
    liveSpot: spot,
    entryValueUsd,
    liveValueUsd: -entryValueUsd,
    tpUsd: Number((trade.tpUsd * scale).toFixed(2)),
    slUsd: Number((trade.slUsd * scale).toFixed(2)),
    expiry: trade.expiry,
    legs: scaledLegs,
    entryFeesUsd,
    exitFeesUsd: 0,
    grossPnlUsd: 0,
    netPnlUsd: Number((-entryFeesUsd).toFixed(2)),
    pnlPct: Number(((-entryFeesUsd / Math.max(1, Math.abs(entryValueUsd), Math.abs(trade.slUsd * scale))) * 100).toFixed(2)),
    status: 'OPEN',
    notes: `Opened ${qty} lots @ ${entryValueUsd >= 0 ? 'Credit' : 'Debit'} $${Math.abs(entryValueUsd).toFixed(2)} (Entry fees $${entryFeesUsd.toFixed(2)}).`,
  };

  const next = [pos, ...loadHubPositions()];
  saveHubPositions(next);
  return pos;
}

export function placeFuturesPaperTrade(
  idea: FuturesTradeIdea,
  spot: number,
  asset: SmartMoneyAsset,
  qtyContracts = 100
): HubPosition {
  const spec = ASSET_SPECS[asset];
  const qty = Math.max(1, Math.round(qtyContracts));
  const qtyCoins = qty * spec.contractValue;
  const entryValueUsd = Number((qtyCoins * spot).toFixed(2));
  const entryFeesUsd = Number(calcPerpFeeUsd(asset, entryValueUsd).toFixed(2));

  const dir = idea.direction === 'SHORT' ? 'SHORT' : 'LONG';
  const tpDist = Math.abs(idea.tp1 - spot);
  const slDist = Math.abs(spot - idea.stopLoss);

  const pos: HubPosition = {
    id: `hub-fut-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    openedAt: new Date().toISOString(),
    asset,
    kind: 'FUTURES',
    title: idea.title,
    direction: idea.direction,
    qtyContracts: qty,
    contractValue: spec.contractValue,
    entrySpot: spot,
    liveSpot: spot,
    entryValueUsd,
    liveValueUsd: entryValueUsd,
    tpUsd: Number((tpDist * qtyCoins).toFixed(2)),
    slUsd: -Number((slDist * qtyCoins).toFixed(2)),
    tpLevel: idea.tp1,
    slLevel: idea.stopLoss,
    entryFeesUsd,
    exitFeesUsd: 0,
    grossPnlUsd: 0,
    netPnlUsd: Number((-entryFeesUsd).toFixed(2)),
    pnlPct: Number(((-entryFeesUsd / Math.max(1, entryValueUsd)) * 100).toFixed(2)),
    status: 'OPEN',
    notes: `Opened ${qty} lots (${dir === 'SHORT' ? 'SHORT' : 'LONG'} bias) @ $${spot.toLocaleString()} (Entry fee $${entryFeesUsd.toFixed(2)}).`,
  };

  const next = [pos, ...loadHubPositions()];
  saveHubPositions(next);
  return pos;
}

export function closeHubPosition(id: string): HubPosition | null {
  const positions = loadHubPositions();
  const idx = positions.findIndex((p) => p.id === id);
  if (idx === -1) return null;
  const p = positions[idx];
  if (p.status !== 'OPEN') return p;

  let exitFeesUsd = 0;
  if (p.kind === 'OPTIONS' && p.legs?.length) {
    for (const l of p.legs) {
      exitFeesUsd += calcOptionFeeUsd(p.liveSpot, l.mark, l.qty * p.contractValue);
    }
  } else {
    exitFeesUsd = calcPerpFeeUsd(p.asset, p.liveSpot * p.qtyContracts * p.contractValue);
  }
  exitFeesUsd = Number(exitFeesUsd.toFixed(2));
  const netPnlUsd = Number((p.grossPnlUsd - p.entryFeesUsd - exitFeesUsd).toFixed(2));
  const denom = Math.max(1, Math.abs(p.entryValueUsd), Math.abs(p.slUsd));

  const closed: HubPosition = {
    ...p,
    status: 'CLOSED',
    closedAt: new Date().toISOString(),
    exitFeesUsd,
    netPnlUsd,
    pnlPct: Number(((netPnlUsd / denom) * 100).toFixed(2)),
    notes: `Manually closed @ $${p.liveSpot.toLocaleString()} | Net ${netPnlUsd >= 0 ? '+' : ''}$${netPnlUsd.toFixed(2)} (exit fee $${exitFeesUsd.toFixed(2)}).`,
  };
  positions[idx] = closed;
  saveHubPositions(positions);
  return closed;
}

export function deleteHubPosition(id: string): HubPosition[] {
  const next = loadHubPositions().filter((p) => p.id !== id);
  saveHubPositions(next);
  return next;
}

export function clearHubPositions(): HubPosition[] {
  saveHubPositions([]);
  return [];
}

export async function refreshHubPositionsLive(
  positions: HubPosition[],
  signal?: AbortSignal
): Promise<HubPosition[]> {
  const openAssets = [...new Set(positions.filter((p) => p.status === 'OPEN').map((p) => p.asset))];
  if (!openAssets.length) return positions;

  const liveSpots = new Map<SmartMoneyAsset, number>();
  const liveOptMarks = new Map<string, number>();

  await Promise.allSettled(
    openAssets.map(async (asset) => {
      const spec = ASSET_SPECS[asset];
      const bust = `_t=${Date.now()}`;
      const [perpRes, optsRes] = await Promise.allSettled([
        fetchJsonSmart<{ result?: RawPerpTicker }>(`/tickers/${spec.perpSymbol}?${bust}`, signal),
        fetchJsonSmart<{ result?: RawOptionTicker[] }>(
          `/tickers?contract_types=call_options,put_options&underlying_asset_symbols=${asset}&${bust}`,
          signal
        ),
      ]);
      if (perpRes.status === 'fulfilled') {
        const sp = safeNum(perpRes.value.result?.spot_price || perpRes.value.result?.mark_price, 0);
        if (sp > 0) liveSpots.set(asset, sp);
      }
      if (optsRes.status === 'fulfilled') {
        const arr = Array.isArray(optsRes.value.result) ? optsRes.value.result : [];
        for (const o of arr) {
          const m = safeNum(o.mark_price, 0);
          if (o.symbol && m > 0) liveOptMarks.set(o.symbol, m);
        }
      }
    })
  );

  const nowMs = Date.now();
  const updated = positions.map((p) => {
    if (p.status !== 'OPEN') return p;
    const liveSpot = liveSpots.get(p.asset) ?? p.liveSpot;
    const spec = ASSET_SPECS[p.asset];
    let grossPnlUsd = p.grossPnlUsd;
    let liveValueUsd = p.liveValueUsd;
    let exitFeesUsd = p.exitFeesUsd;
    let status: HubTradeStatus = 'OPEN';
    let closedAt: string | undefined;
    let notes = p.notes;

    if (p.kind === 'OPTIONS' && p.legs?.length) {
      const expMs = p.expiry
        ? Date.parse(`${p.expiry}T${String(spec.settlementHourUtc).padStart(2, '0')}:00:00Z`)
        : Infinity;
      const isExpired = nowMs >= expMs;
      let legCloseVal = 0;
      let estSettleFee = 0;
      for (const l of p.legs) {
        const qtyCoins = l.qty * p.contractValue;
        const sign = l.side === 'SELL' ? -1 : 1;
        const pxNow = isExpired
          ? l.type === 'call'
            ? Math.max(0, liveSpot - l.strike)
            : Math.max(0, l.strike - liveSpot)
          : liveOptMarks.get(l.symbol) ?? l.mark;
        legCloseVal += sign * pxNow * qtyCoins;
        if (isExpired && pxNow > 0) {
          estSettleFee += calcOptionFeeUsd(liveSpot, pxNow, qtyCoins);
        }
      }
      liveValueUsd = Number(legCloseVal.toFixed(2));
      grossPnlUsd = Number((p.entryValueUsd + legCloseVal).toFixed(2));
      if (isExpired) {
        status = 'EXPIRED';
        closedAt = new Date().toISOString();
        exitFeesUsd = Number(estSettleFee.toFixed(2));
        notes = `Settled at expiry ($${liveSpot.toLocaleString()}): Gross ${grossPnlUsd >= 0 ? '+' : ''}$${grossPnlUsd.toFixed(2)}.`;
      } else if (grossPnlUsd >= p.tpUsd && p.tpUsd > 0) {
        status = 'HIT_TP';
        closedAt = new Date().toISOString();
        exitFeesUsd = Number(p.legs.reduce((a, l) => a + calcOptionFeeUsd(liveSpot, liveOptMarks.get(l.symbol) ?? l.mark, l.qty * p.contractValue), 0).toFixed(2));
        notes = `Hit TP target (+$${grossPnlUsd.toFixed(2)} gross).`;
      } else if (grossPnlUsd <= p.slUsd && p.slUsd < 0) {
        status = 'HIT_SL';
        closedAt = new Date().toISOString();
        exitFeesUsd = Number(p.legs.reduce((a, l) => a + calcOptionFeeUsd(liveSpot, liveOptMarks.get(l.symbol) ?? l.mark, l.qty * p.contractValue), 0).toFixed(2));
        notes = `Hit SL trigger ($${grossPnlUsd.toFixed(2)} gross).`;
      } else {
        notes = `Live MTM: ${grossPnlUsd >= 0 ? '+' : ''}$${grossPnlUsd.toFixed(2)} gross.`;
      }
    } else if (p.kind === 'FUTURES') {
      const qtyCoins = p.qtyContracts * p.contractValue;
      const dir = p.direction === 'SHORT' ? -1 : p.direction === 'RANGE' ? 0 : 1;
      liveValueUsd = Number((qtyCoins * liveSpot).toFixed(2));
      grossPnlUsd = Number((dir * qtyCoins * (liveSpot - p.entrySpot)).toFixed(2));
      if (p.tpLevel !== undefined && ((dir === 1 && liveSpot >= p.tpLevel) || (dir === -1 && liveSpot <= p.tpLevel))) {
        status = 'HIT_TP';
        closedAt = new Date().toISOString();
        exitFeesUsd = Number(calcPerpFeeUsd(p.asset, liveValueUsd).toFixed(2));
        notes = `Hit TP1 $${p.tpLevel.toLocaleString()}.`;
      } else if (p.slLevel !== undefined && ((dir === 1 && liveSpot <= p.slLevel) || (dir === -1 && liveSpot >= p.slLevel))) {
        status = 'HIT_SL';
        closedAt = new Date().toISOString();
        exitFeesUsd = Number(calcPerpFeeUsd(p.asset, liveValueUsd).toFixed(2));
        notes = `Hit SL $${p.slLevel.toLocaleString()}.`;
      } else {
        notes = `Live mark $${liveSpot.toLocaleString()} (${grossPnlUsd >= 0 ? '+' : ''}$${grossPnlUsd.toFixed(2)} gross).`;
      }
    }

    const netPnlUsd = Number((grossPnlUsd - p.entryFeesUsd - exitFeesUsd).toFixed(2));
    const denom = Math.max(1, Math.abs(p.entryValueUsd), Math.abs(p.slUsd));
    return {
      ...p,
      liveSpot,
      liveValueUsd,
      grossPnlUsd,
      exitFeesUsd,
      netPnlUsd,
      pnlPct: Number(((netPnlUsd / denom) * 100).toFixed(2)),
      status,
      closedAt,
      notes,
    };
  });

  saveHubPositions(updated);
  return updated;
}

export function computeHubPortfolioStats(positions: HubPosition[]): HubPortfolioStats {
  let openCount = 0;
  let closedCount = 0;
  let wins = 0;
  let losses = 0;
  let unrealizedPnlUsd = 0;
  let realizedPnlUsd = 0;
  let totalFeesUsd = 0;
  let optionsPnlUsd = 0;
  let futuresPnlUsd = 0;
  let bestTradeUsd = 0;
  let worstTradeUsd = 0;

  for (let i = 0; i < positions.length; i++) {
    const p = positions[i];
    totalFeesUsd += p.entryFeesUsd + p.exitFeesUsd;
    if (p.kind === 'OPTIONS') optionsPnlUsd += p.netPnlUsd;
    else futuresPnlUsd += p.netPnlUsd;

    if (p.status === 'OPEN') {
      openCount++;
      unrealizedPnlUsd += p.netPnlUsd;
    } else {
      closedCount++;
      realizedPnlUsd += p.netPnlUsd;
      if (p.netPnlUsd > 0) wins++;
      else if (p.netPnlUsd < 0) losses++;
    }
    if (i === 0 || p.netPnlUsd > bestTradeUsd) bestTradeUsd = p.netPnlUsd;
    if (i === 0 || p.netPnlUsd < worstTradeUsd) worstTradeUsd = p.netPnlUsd;
  }

  const resolved = wins + losses;
  return {
    openCount,
    closedCount,
    wins,
    losses,
    winRatePct: resolved > 0 ? Number(((wins / resolved) * 100).toFixed(1)) : 0,
    unrealizedPnlUsd: Number(unrealizedPnlUsd.toFixed(2)),
    realizedPnlUsd: Number(realizedPnlUsd.toFixed(2)),
    totalNetPnlUsd: Number((unrealizedPnlUsd + realizedPnlUsd).toFixed(2)),
    totalFeesUsd: Number(totalFeesUsd.toFixed(2)),
    optionsPnlUsd: Number(optionsPnlUsd.toFixed(2)),
    futuresPnlUsd: Number(futuresPnlUsd.toFixed(2)),
    bestTradeUsd: Number(bestTradeUsd.toFixed(2)),
    worstTradeUsd: Number(worstTradeUsd.toFixed(2)),
  };
}

export function exportHubPositionsCsv(positions: HubPosition[]): string {
  const header = [
    'id',
    'openedAt',
    'closedAt',
    'asset',
    'kind',
    'title',
    'direction',
    'qtyContracts',
    'entrySpot',
    'liveSpot',
    'entryValueUsd',
    'tpUsd',
    'slUsd',
    'entryFeesUsd',
    'exitFeesUsd',
    'grossPnlUsd',
    'netPnlUsd',
    'pnlPct',
    'status',
    'notes',
  ].join(',');
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = positions.map((p) =>
    [
      p.id,
      p.openedAt,
      p.closedAt ?? '',
      p.asset,
      p.kind,
      p.title,
      p.direction,
      p.qtyContracts,
      p.entrySpot,
      p.liveSpot,
      p.entryValueUsd,
      p.tpUsd,
      p.slUsd,
      p.entryFeesUsd,
      p.exitFeesUsd,
      p.grossPnlUsd,
      p.netPnlUsd,
      p.pnlPct,
      p.status,
      p.notes,
    ]
      .map(esc)
      .join(',')
  );
  return [header, ...rows].join('\n');
}

// ---------- 2. All-Asset Recommended Trades Aggregator ----------

export async function fetchAllRecommendedTrades(
  assets: SmartMoneyAsset[] = ['BTC', 'XAUT', 'ETH'],
  qtyContracts = 100,
  signal?: AbortSignal
): Promise<RecommendedTradesBundle> {
  const spots: Record<SmartMoneyAsset, number> = { BTC: 0, XAUT: 0, ETH: 0 };
  const options: Array<{ asset: SmartMoneyAsset; source: string; trade: LiveOptionsTrade }> = [];
  const futures: Array<{ asset: SmartMoneyAsset; source: string; idea: FuturesTradeIdea }> = [];
  const errors: string[] = [];

  const settled = await Promise.allSettled(
    assets.map(async (asset) => {
      const snapshot = await fetchSmartMoneySnapshot(asset, signal);
      spots[asset] = snapshot.summary.spot;
      const [optTrades, bpReport] = await Promise.all([
        buildBestOptionsTrades(snapshot, qtyContracts, signal),
        fetchBigPlayersReport(asset, snapshot, signal),
      ]);
      const picks = buildBigPlayerTradePicks(bpReport, snapshot, optTrades);
      const shortDte = await buildShortDteBigPlayerTrades(snapshot, bpReport, qtyContracts, signal).catch(() => []);

      const seenOptIds = new Set<string>();
      if (picks.bestOptionsPick?.trade) {
        seenOptIds.add(picks.bestOptionsPick.trade.id);
        options.push({
          asset,
          source: `Big-Player Aligned (${picks.bestOptionsPick.alignmentTag})`,
          trade: picks.bestOptionsPick.trade,
        });
      }
      for (const t of optTrades) {
        if (seenOptIds.has(t.id)) continue;
        seenOptIds.add(t.id);
        options.push({ asset, source: 'Best Live Options', trade: t });
      }
      for (const st of shortDte.slice(0, 2)) {
        if (seenOptIds.has(st.id)) continue;
        seenOptIds.add(st.id);
        options.push({ asset, source: `${st.dteBucket} Fast (BP POP ${st.bigPlayerPopPct}%)`, trade: st });
      }

      const seenFutIds = new Set<string>();
      seenFutIds.add(picks.bestFuturesPick.idea.id);
      futures.push({
        asset,
        source: `Big-Player Aligned (${picks.bestFuturesPick.alignmentTag})`,
        idea: picks.bestFuturesPick.idea,
      });
      for (const idea of snapshot.tradeIdeas.slice(0, 2)) {
        if (seenFutIds.has(idea.id)) continue;
        seenFutIds.add(idea.id);
        futures.push({ asset, source: 'Smart Money Setup', idea });
      }
    })
  );

  settled.forEach((res, idx) => {
    if (res.status === 'rejected') {
      errors.push(`${assets[idx]}: ${res.reason instanceof Error ? res.reason.message : 'fetch failed'}`);
    }
  });

  return {
    spots,
    options,
    futures,
    fetchedAt: new Date().toISOString(),
    errors,
  };
}

// ---------- 3. Catalog -> Live Builder Leg Matcher (All 33 Option Strategies) ----------

export function matchCatalogStrategyToLiveLegs(
  strategy: StrategyCatalogItem,
  chain: LiveBuilderChain,
  preferredExpiry?: string,
  qtyContracts = 100
): BuilderLeg[] {
  const optionDescriptors = strategy.legs.filter((l) => l.type === 'call' || l.type === 'put');
  if (!optionDescriptors.length || !chain.expiries.length) return [];

  const viableExpiries = chain.expiries.filter((e) => (chain.byExpiry[e]?.length ?? 0) >= 6);
  const exps = viableExpiries.length ? viableExpiries : chain.expiries;

  const frontExpiry =
    preferredExpiry && exps.includes(preferredExpiry)
      ? preferredExpiry
      : chain.asset === 'XAUT'
      ? exps[0]
      : exps[Math.min(exps.length - 1, Math.min(3, exps.length - 1))];
  const frontIdx = Math.max(0, exps.indexOf(frontExpiry));
  const backExpiry = exps[Math.min(exps.length - 1, frontIdx + 1)] ?? frontExpiry;

  const spot = chain.spot || 1;
  const qtyBase = Math.max(1, Math.round(qtyContracts));
  const out: BuilderLeg[] = [];

  optionDescriptors.forEach((desc, idx) => {
    const exp = desc.expiryRole === 'back' ? backExpiry : frontExpiry;
    const pool = (chain.byExpiry[exp] ?? []).filter((c) => c.type === desc.type);
    if (!pool.length) return;

    let best = pool[0];
    let bestErr = Infinity;
    for (const cand of pool) {
      let err: number;
      if (desc.delta !== undefined) {
        err = Math.abs(Math.abs(cand.delta) - Math.abs(desc.delta));
      } else if (desc.moneynessPct !== undefined) {
        const targetK = spot * (1 + desc.moneynessPct);
        err = Math.abs(cand.strike - targetK) / spot;
      } else {
        err = Math.abs(cand.strike - spot) / spot;
      }
      if (err < bestErr) {
        bestErr = err;
        best = cand;
      }
    }

    out.push({
      ...best,
      id: `${best.symbol}-${idx}-${desc.side}`,
      side: desc.side === 'long' ? 'BUY' : 'SELL',
      qty: qtyBase * Math.max(1, Math.round(desc.qty || 1)),
    });
  });

  return out;
}
