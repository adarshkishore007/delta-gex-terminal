import { AssetSymbol, CandlePoint } from '../types';
import { ASSETS } from './format';

const PROXY_BASE = '/api/delta/v2';
const DIRECT_BASE = 'https://api.india.delta.exchange/v2';

export type OrderflowResolution = '1m' | '3m' | '5m' | '15m' | '30m' | '1h';

const RES_SEC: Record<OrderflowResolution, number> = {
  '1m': 60,
  '3m': 180,
  '5m': 300,
  '15m': 900,
  '30m': 1800,
  '1h': 3600,
};

// Contract multiplier on Delta Exchange India perps (verified from live tickers)
export const PERP_CONTRACT_VALUE: Record<AssetSymbol, number> = {
  BTC: 0.001,
  ETH: 0.01,
  XAUT: 0.001,
};

export interface RawTradePrint {
  price: string | number;
  size: number;
  timestamp: number; // microseconds
  symbol: string;
  buyer_role?: string;
  seller_role?: string;
}

export interface LiveTradePrint {
  id: string;
  timeMs: number;
  price: number;
  sizeContracts: number;
  sizeCoins: number;
  notionalUsd: number;
  side: 'BUY' | 'SELL'; // taker aggressor side
  isWhale: boolean;
}

export interface OiCandle {
  time: number; // unix sec
  open: number;
  high: number;
  low: number;
  close: number;
}

async function tryFetchJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, { signal, cache: 'no-store', headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`Delta API ${res.status}: ${res.statusText}`);
  const ct = res.headers.get('content-type') || '';
  if (!ct.includes('json')) throw new Error(`Unexpected content-type: ${ct}`);
  const data = await res.json();
  if (data && data.success === false) throw new Error(data.error?.code || 'Delta API error');
  return data;
}

function isStaticHost(): boolean {
  if (typeof window === 'undefined') return true;
  const h = window.location.hostname;
  return h.endsWith('github.io') || (!['localhost', '127.0.0.1', '0.0.0.0'].includes(h) && window.location.protocol === 'https:');
}

async function fetchJson<T>(pathWithQuery: string, signal?: AbortSignal): Promise<T> {
  const bases = isStaticHost() ? [DIRECT_BASE, PROXY_BASE] : [PROXY_BASE, DIRECT_BASE];
  let lastErr: unknown;
  for (const base of bases) {
    try {
      return await tryFetchJson<T>(`${base}${pathWithQuery}`, signal);
    } catch (err) {
      if (signal?.aborted) throw err;
      lastErr = err;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Failed to fetch Delta Exchange API');
}

async function fetchChunkedCandles(
  symbol: string,
  resolution: OrderflowResolution,
  days: number,
  signal?: AbortSignal
): Promise<Array<{ time: number; open: number; high: number; low: number; close: number; volume: number }>> {
  const nowSec = Math.floor(Date.now() / 1000);
  const resSec = RES_SEC[resolution];
  const totalBarsNeeded = Math.ceil((days * 86400) / resSec);
  const chunkBars = 480;
  const numChunks = Math.min(6, Math.ceil(totalBarsNeeded / chunkBars));

  const ranges: Array<{ start: number; end: number }> = [];
  for (let i = 0; i < numChunks; i++) {
    const end = nowSec - i * chunkBars * resSec;
    const start = end - chunkBars * resSec;
    ranges.push({ start, end });
  }

  const bust = `_t=${Date.now()}`;
  const results = await Promise.all(
    ranges.map(({ start, end }) =>
      fetchJson<{ result?: Array<Record<string, unknown>> }>(
        `/history/candles?resolution=${resolution}&symbol=${encodeURIComponent(symbol)}&start=${start}&end=${end}&${bust}`,
        signal
      ).catch(() => ({ result: [] }))
    )
  );

  const seen = new Set<number>();
  const merged: Array<{ time: number; open: number; high: number; low: number; close: number; volume: number }> = [];
  for (const r of results) {
    const arr = Array.isArray(r.result) ? r.result : [];
    for (const c of arr) {
      const time = Number(c.time);
      const close = Number(c.close);
      if (!Number.isFinite(time) || !Number.isFinite(close)) continue;
      if (seen.has(time)) continue;
      seen.add(time);
      merged.push({
        time,
        open: Number(c.open),
        high: Number(c.high),
        low: Number(c.low),
        close,
        volume: Number(c.volume || 0),
      });
    }
  }
  return merged.sort((a, b) => a.time - b.time);
}

export async function fetchOrderflowBundle(
  asset: AssetSymbol,
  resolution: OrderflowResolution = '15m',
  days = 7,
  signal?: AbortSignal
): Promise<{
  candles: CandlePoint[];
  oiCandles: OiCandle[];
  trades: LiveTradePrint[];
  fetchedAt: string;
  latencyMs: number;
}> {
  const cfg = ASSETS[asset];
  const mult = PERP_CONTRACT_VALUE[asset];
  const t0 = performance.now();

  const [candles, oiRaw, tradesRes] = await Promise.all([
    fetchChunkedCandles(cfg.perpSymbol, resolution, days, signal),
    fetchChunkedCandles(`OI:${cfg.perpSymbol}`, resolution, days, signal),
    fetchJson<{ result?: RawTradePrint[] }>(`/trades/${cfg.perpSymbol}?_t=${Date.now()}`, signal).catch(() => ({
      result: [],
    })),
  ]);

  const oiCandles: OiCandle[] = oiRaw.map((c) => ({
    time: c.time,
    open: c.open,
    high: c.high,
    low: c.low,
    close: c.close,
  }));

  const rawTrades = Array.isArray(tradesRes.result) ? tradesRes.result : [];
  const prelim = rawTrades
    .map((t, idx) => {
      const price = Number(t.price || 0);
      const sizeContracts = Number(t.size || 0);
      const sizeCoins = sizeContracts * mult;
      const notionalUsd = sizeCoins * price;
      const side: 'BUY' | 'SELL' = t.buyer_role === 'taker' ? 'BUY' : 'SELL';
      const timeMs = t.timestamp > 1e14 ? Math.floor(t.timestamp / 1000) : t.timestamp;
      return {
        id: `${t.timestamp}-${idx}-${sizeContracts}`,
        timeMs,
        price,
        sizeContracts,
        sizeCoins,
        notionalUsd,
        side,
        isWhale: false,
      };
    })
    .filter((t) => t.price > 0 && t.sizeContracts > 0)
    .sort((a, b) => b.timeMs - a.timeMs);

  const avgNotional = prelim.length
    ? prelim.reduce((s, t) => s + t.notionalUsd, 0) / prelim.length
    : 0;
  const whaleFloor = asset === 'BTC' ? 10000 : asset === 'ETH' ? 7500 : 5000;
  const threshold = Math.max(whaleFloor, avgNotional * 2.5);

  const trades: LiveTradePrint[] = prelim.map((t) => ({
    ...t,
    isWhale: t.notionalUsd >= threshold,
  }));

  return {
    candles,
    oiCandles,
    trades,
    fetchedAt: new Date().toISOString(),
    latencyMs: Math.round(performance.now() - t0),
  };
}
