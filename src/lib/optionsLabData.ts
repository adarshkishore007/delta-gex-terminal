/**
 * Live Delta Exchange India data fetcher for Options Lab.
 * Uses the app's `/api/delta/v2` proxy first (configured in vite.config.ts & server.mjs)
 * with an automatic direct fallback to `https://api.india.delta.exchange/v2`.
 */

import type { AssetSymbol, CandlePoint, RawOptionTicker, RawPerpTicker } from '../types';

export type LabAsset = AssetSymbol; // 'BTC' | 'ETH' | 'XAUT'
export type LabResolution = '1h' | '1d';

export interface LiveAssetSpec {
  asset: LabAsset;
  perpSymbol: string;
  contractValue: number; // underlying coins per 1 option contract
  strikeStep: number;
  perpTakerRate: number;
  perpMakerRate: number;
  settlementHourUtc: number;
  liveExpiriesAvailable: boolean;
}

export const DEFAULT_SPECS: Record<LabAsset, LiveAssetSpec> = {
  BTC: {
    asset: 'BTC',
    perpSymbol: 'BTCUSD',
    contractValue: 0.001,
    strikeStep: 500,
    perpTakerRate: 0.0005,
    perpMakerRate: 0.0002,
    settlementHourUtc: 12,
    liveExpiriesAvailable: true,
  },
  ETH: {
    asset: 'ETH',
    perpSymbol: 'ETHUSD',
    contractValue: 0.01,
    strikeStep: 25,
    perpTakerRate: 0.0005,
    perpMakerRate: 0.0002,
    settlementHourUtc: 12,
    liveExpiriesAvailable: true,
  },
  XAUT: {
    asset: 'XAUT',
    perpSymbol: 'XAUTUSD',
    contractValue: 0.001,
    strikeStep: 10,
    perpTakerRate: 0.0001,
    perpMakerRate: 0.0001,
    settlementHourUtc: 16,
    liveExpiriesAvailable: true,
  },
};

export interface LiveOptionsSnapshot {
  asset: LabAsset;
  perpSymbol: string;
  contractValue: number;
  strikeStep: number;
  perpTakerRate: number;
  perpMakerRate: number;
  optionApiTakerRate: number;
  optionApiMakerRate: number;
  optionFeeCapPct: number; // 0.035 = 3.5% of premium
  liveSpot: number;
  liveAtmIv: number; // decimal e.g. 0.48
  liveMedianSpreadPct: number; // full bid-ask spread % of mid e.g. 1.24
  liveAtmSpreadPct: number; // near-ATM full spread % of mid
  liveExpiries: string[]; // ISO dates YYYY-MM-DD sorted ascending
  liveExpiryDtes: number[]; // approximate DTE days
  totalLiveOptions: number;
  totalOiUsd: number;
  totalTurnoverUsd: number;
  candles: CandlePoint[];
  resolution: LabResolution;
  candleCount: number;
  dateRangeStart: string;
  dateRangeEnd: string;
  dataSource: 'proxy' | 'direct';
  fetchedAt: string;
  latencyMs: number;
}

const PROXY_BASE = '/api/delta/v2';
const DIRECT_BASE = 'https://api.india.delta.exchange/v2';
const CACHE_TTL_MS = 60_000;

const cache = new Map<string, { ts: number; data: LiveOptionsSnapshot }>();

function cacheKey(asset: LabAsset, resolution: LabResolution): string {
  return `${asset}:${resolution}`;
}

async function fetchJsonWithFallback<T>(
  path: string,
  signal?: AbortSignal
): Promise<{ json: T; source: 'proxy' | 'direct' }> {
  const tryUrl = async (base: string) => {
    const res = await fetch(`${base}${path}`, {
      signal,
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      throw new Error(`Delta API ${res.status}: ${res.statusText}`);
    }
    const json = await res.json();
    if (json && json.success === false) {
      throw new Error(json.error?.code || 'Delta API returned error');
    }
    return json as T;
  };

  try {
    const json = await tryUrl(PROXY_BASE);
    return { json, source: 'proxy' };
  } catch (err) {
    if (signal?.aborted) throw err;
    const json = await tryUrl(DIRECT_BASE);
    return { json, source: 'direct' };
  }
}

function parseExpiryFromSymbol(symbol: string): string | null {
  // Format: C-BTC-51000-030127 (DDMMYY)
  const parts = symbol.split('-');
  if (parts.length < 4) return null;
  const code = parts[3];
  if (!/^\d{6}$/.test(code)) return null;
  const dd = code.slice(0, 2);
  const mm = code.slice(2, 4);
  const yy = code.slice(4, 6);
  return `20${yy}-${mm}-${dd}`;
}

function median(vals: number[]): number {
  if (!vals.length) return 0;
  const s = [...vals].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 === 0 ? (s[m - 1] + s[m]) / 2 : s[m];
}

function cleanCandles(raw: CandlePoint[]): CandlePoint[] {
  const seen = new Set<number>();
  return raw
    .map((c) => ({
      time: Number(c.time),
      open: Number(c.open),
      high: Number(c.high),
      low: Number(c.low),
      close: Number(c.close),
      volume: Number(c.volume || 0),
    }))
    .filter((c) => Number.isFinite(c.time) && Number.isFinite(c.close) && c.close > 0)
    .sort((a, b) => a.time - b.time)
    .filter((c) => {
      if (seen.has(c.time)) return false;
      seen.add(c.time);
      return true;
    });
}

async function fetchCandlesChunked(
  perpSymbol: string,
  resolution: LabResolution,
  signal?: AbortSignal
): Promise<{ candles: CandlePoint[]; source: 'proxy' | 'direct' }> {
  const nowSec = Math.floor(Date.now() / 1000);
  const stepSec = resolution === '1h' ? 3600 : 86400;
  // 1d: 2 chunks x 600 bars (~3.3 years); 1h: 5 chunks x 1000 bars (~208 days)
  const chunkBars = resolution === '1h' ? 1000 : 600;
  const numChunks = resolution === '1h' ? 5 : 2;
  let sourceUsed: 'proxy' | 'direct' = 'proxy';

  const ranges: Array<{ start: number; end: number }> = [];
  for (let i = 0; i < numChunks; i++) {
    const end = nowSec - i * chunkBars * stepSec;
    const start = end - chunkBars * stepSec;
    ranges.push({ start, end });
  }

  const responses = await Promise.all(
    ranges.map(async ({ start, end }) => {
      try {
        const { json, source } = await fetchJsonWithFallback<{ result?: CandlePoint[] }>(
          `/history/candles?resolution=${resolution}&symbol=${perpSymbol}&start=${start}&end=${end}`,
          signal
        );
        sourceUsed = source;
        return Array.isArray(json.result) ? json.result : [];
      } catch {
        return [];
      }
    })
  );

  const flat = responses.flat();
  const cleaned = cleanCandles(flat);
  // Drop inactive pre-launch flat zero-volume bars at the very start
  const firstActive = cleaned.findIndex((c) => c.volume > 0);
  const active = firstActive >= 0 ? cleaned.slice(firstActive) : cleaned;
  return { candles: active, source: sourceUsed };
}

export function getCachedSnapshot(asset: LabAsset, resolution: LabResolution = '1d'): LiveOptionsSnapshot | null {
  const hit = cache.get(cacheKey(asset, resolution));
  return hit ? hit.data : null;
}

export function clearLiveDataCache(): void {
  cache.clear();
}

export async function fetchLiveOptionsData(
  asset: LabAsset,
  resolution: LabResolution = '1d',
  forceRefresh = false,
  signal?: AbortSignal
): Promise<LiveOptionsSnapshot> {
  const key = cacheKey(asset, resolution);
  if (!forceRefresh) {
    const hit = cache.get(key);
    if (hit && Date.now() - hit.ts < CACHE_TTL_MS) {
      return hit.data;
    }
  }

  const t0 = performance.now();
  const spec = DEFAULT_SPECS[asset];
  const bust = `_t=${Date.now()}`;

  const [perpResp, optsResp, candleResp, prodResp] = await Promise.all([
    fetchJsonWithFallback<{ result?: RawPerpTicker }>(`/tickers/${spec.perpSymbol}?${bust}`, signal),
    fetchJsonWithFallback<{ result?: RawOptionTicker[] }>(
      `/tickers?contract_types=call_options,put_options&underlying_asset_symbols=${asset}&${bust}`,
      signal
    ),
    fetchCandlesChunked(spec.perpSymbol, resolution, signal),
    fetchJsonWithFallback<{
      result?: Array<{
        symbol?: string;
        contract_type?: string;
        contract_value?: string;
        taker_commission_rate?: string;
        maker_commission_rate?: string;
        product_specs?: { premium_commission_rate?: number };
      }>;
    }>(`/products?contract_types=call_options&underlying_asset_symbols=${asset}&${bust}`, signal).catch(() => ({
      json: { result: [] },
      source: candleRespFallbackSource(),
    })),
  ]);

  function candleRespFallbackSource(): 'proxy' | 'direct' {
    return 'proxy';
  }

  const perp = perpResp.json.result ?? null;
  const options = Array.isArray(optsResp.json.result) ? optsResp.json.result : [];
  const candles = candleResp.candles;

  const liveSpot =
    Number(perp?.spot_price) ||
    Number(perp?.mark_price) ||
    Number(perp?.close) ||
    (candles.length ? candles[candles.length - 1].close : 0);

  // Extract contract value & fee rates from live product metadata if available
  const sampleProd = prodResp.json.result?.[0];
  const contractValue = Number(sampleProd?.contract_value) || spec.contractValue;
  const optionApiTakerRate = Number(sampleProd?.taker_commission_rate) || 0.0001;
  const optionApiMakerRate = Number(sampleProd?.maker_commission_rate) || 0.0001;
  const optionFeeCapPct = Number(sampleProd?.product_specs?.premium_commission_rate) || 0.035;

  // Analyze live chain spreads, IV, OI, turnover, and expiries
  const spreadsAll: number[] = [];
  const spreadsAtm: number[] = [];
  const ivsAtm: number[] = [];
  const expirySet = new Set<string>();
  let totalOiUsd = 0;
  let totalTurnoverUsd = 0;

  for (const o of options) {
    const exp = parseExpiryFromSymbol(o.symbol);
    if (exp) expirySet.add(exp);
    totalOiUsd += Number(o.oi_value_usd || 0);
    totalTurnoverUsd += Number(o.turnover_usd || 0);

    const bid = Number(o.quotes?.best_bid || 0);
    const ask = Number(o.quotes?.best_ask || 0);
    const mid = bid > 0 && ask > 0 ? (bid + ask) / 2 : 0;
    const spreadPct = mid > 0 && ask >= bid ? ((ask - bid) / mid) * 100 : 0;
    const absDelta = Math.abs(Number(o.greeks?.delta || 0));
    const iv = Number(o.quotes?.mark_iv || o.mark_vol || 0);

    if (spreadPct > 0 && spreadPct < 150) {
      spreadsAll.push(spreadPct);
      if (absDelta >= 0.35 && absDelta <= 0.65) {
        spreadsAtm.push(spreadPct);
      }
    }
    if (iv > 0.05 && iv < 3.0 && absDelta >= 0.35 && absDelta <= 0.65) {
      ivsAtm.push(iv);
    }
  }

  const liveExpiries = [...expirySet].sort();
  const nowMs = Date.now();
  const liveExpiryDtes = liveExpiries.map((iso) => {
    const target = new Date(`${iso}T${String(spec.settlementHourUtc).padStart(2, '0')}:00:00Z`).getTime();
    return Math.max(0.1, Number(((target - nowMs) / 86_400_000).toFixed(2)));
  });

  const defaultIv = asset === 'XAUT' ? 0.22 : asset === 'ETH' ? 0.58 : 0.48;
  const liveAtmIv = ivsAtm.length ? median(ivsAtm) : defaultIv;
  const liveMedianSpreadPct = spreadsAll.length ? median(spreadsAll) : asset === 'XAUT' ? 4.1 : 1.5;
  const liveAtmSpreadPct = spreadsAtm.length ? median(spreadsAtm) : asset === 'XAUT' ? 2.5 : 0.9;

  const dateRangeStart = candles.length ? new Date(candles[0].time * 1000).toISOString().slice(0, 10) : '';
  const dateRangeEnd = candles.length ? new Date(candles[candles.length - 1].time * 1000).toISOString().slice(0, 10) : '';

  const snapshot: LiveOptionsSnapshot = {
    asset,
    perpSymbol: spec.perpSymbol,
    contractValue,
    strikeStep: spec.strikeStep,
    perpTakerRate: spec.perpTakerRate,
    perpMakerRate: spec.perpMakerRate,
    optionApiTakerRate,
    optionApiMakerRate,
    optionFeeCapPct,
    liveSpot,
    liveAtmIv,
    liveMedianSpreadPct,
    liveAtmSpreadPct,
    liveExpiries,
    liveExpiryDtes,
    totalLiveOptions: options.length,
    totalOiUsd,
    totalTurnoverUsd,
    candles,
    resolution,
    candleCount: candles.length,
    dateRangeStart,
    dateRangeEnd,
    dataSource: perpResp.source === 'direct' || optsResp.source === 'direct' || candleResp.source === 'direct' ? 'direct' : 'proxy',
    fetchedAt: new Date().toISOString(),
    latencyMs: Math.round(performance.now() - t0),
  };

  cache.set(key, { ts: Date.now(), data: snapshot });
  return snapshot;
}
