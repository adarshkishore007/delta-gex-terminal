import { AssetSymbol, CandlePoint, CandleResolution, MarketBundle, RawOptionTicker, RawPerpTicker } from '../types';
import { ASSETS } from './format';

const PROXY_BASE = '/api/delta/v2';
const DIRECT_BASE = 'https://api.india.delta.exchange/v2';

const RESOLUTION_SECONDS: Record<CandleResolution, number> = {
  '1m': 60,
  '5m': 300,
  '15m': 900,
  '30m': 1800,
  '1h': 3600,
  '4h': 14400,
};

async function tryFetchJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, {
    signal,
    cache: 'no-store',
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`Delta API ${res.status}: ${res.statusText}`);
  }
  const ct = res.headers.get('content-type') || '';
  if (!ct.includes('json')) {
    throw new Error(`Unexpected content-type: ${ct}`);
  }
  const data = await res.json();
  if (data && data.success === false) {
    throw new Error(data.error?.code || 'Delta API returned error');
  }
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

export async function fetchAssetMarketBundle(
  asset: AssetSymbol,
  resolution: CandleResolution = '15m',
  candleCount = 160,
  signal?: AbortSignal
): Promise<MarketBundle> {
  const cfg = ASSETS[asset];
  const t0 = performance.now();
  const nowSec = Math.floor(Date.now() / 1000);
  const resSec = RESOLUTION_SECONDS[resolution];
  const startSec = nowSec - candleCount * resSec;

  const bust = `_t=${Date.now()}`;
  const perpUrl = `/tickers/${cfg.perpSymbol}?${bust}`;
  const optsUrl = `/tickers?contract_types=call_options,put_options&underlying_asset_symbols=${cfg.symbol}&${bust}`;
  const candlesUrl = `/history/candles?resolution=${resolution}&symbol=${cfg.perpSymbol}&start=${startSec}&end=${nowSec}&${bust}`;

  const [perpRes, optsRes, candlesRes] = await Promise.all([
    fetchJson<{ result?: RawPerpTicker }>(perpUrl, signal),
    fetchJson<{ result?: RawOptionTicker[] }>(optsUrl, signal),
    fetchJson<{ result?: CandlePoint[] }>(candlesUrl, signal),
  ]);

  const rawCandles = Array.isArray(candlesRes.result) ? candlesRes.result : [];
  // Sort ascending and deduplicate timestamps (required by Lightweight Charts)
  const seen = new Set<number>();
  const candles: CandlePoint[] = rawCandles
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

  const options = Array.isArray(optsRes.result) ? optsRes.result : [];
  const perp = perpRes.result ?? null;
  const asOf =
    options.find((o) => o.as_of)?.as_of ||
    perp?.as_of ||
    new Date().toISOString();

  return {
    asset,
    perp,
    options,
    candles,
    resolution,
    fetchedAt: new Date().toISOString(),
    asOf,
    latencyMs: Math.round(performance.now() - t0),
  };
}

export async function fetchCandlesOnly(
  asset: AssetSymbol,
  resolution: CandleResolution,
  candleCount = 180,
  signal?: AbortSignal
): Promise<CandlePoint[]> {
  const cfg = ASSETS[asset];
  const nowSec = Math.floor(Date.now() / 1000);
  const startSec = nowSec - candleCount * RESOLUTION_SECONDS[resolution];
  const url = `/history/candles?resolution=${resolution}&symbol=${cfg.perpSymbol}&start=${startSec}&end=${nowSec}&_t=${Date.now()}`;
  const res = await fetchJson<{ result?: CandlePoint[] }>(url, signal);
  const raw = Array.isArray(res.result) ? res.result : [];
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

// Fetch up to 365 days of real 4h candles from Delta Exchange (5 parallel 450-bar chunks)
export async function fetchHistorical4hYear(
  asset: AssetSymbol,
  signal?: AbortSignal
): Promise<CandlePoint[]> {
  const cfg = ASSETS[asset];
  const nowSec = Math.floor(Date.now() / 1000);
  const stepSec = 4 * 3600;
  const chunkBars = 450;
  const chunks = 5; // 2,250 × 4h ≈ 375 days
  const ranges: Array<{ start: number; end: number }> = [];

  for (let i = 0; i < chunks; i++) {
    const end = nowSec - i * chunkBars * stepSec;
    const start = end - chunkBars * stepSec;
    ranges.push({ start, end });
  }

  const responses = await Promise.all(
    ranges.map(({ start, end }) =>
      fetchJson<{ result?: CandlePoint[] }>(
        `/history/candles?resolution=4h&symbol=${cfg.perpSymbol}&start=${start}&end=${end}`,
        signal
      ).catch(() => ({ result: [] }))
    )
  );

  const seen = new Set<number>();
  const all: CandlePoint[] = [];
  for (const r of responses) {
    const arr = Array.isArray(r.result) ? r.result : [];
    for (const c of arr) {
      const time = Number(c.time);
      const close = Number(c.close);
      if (!Number.isFinite(time) || !Number.isFinite(close) || close <= 0) continue;
      if (seen.has(time)) continue;
      seen.add(time);
      all.push({
        time,
        open: Number(c.open),
        high: Number(c.high),
        low: Number(c.low),
        close,
        volume: Number(c.volume || 0),
      });
    }
  }
  return all.sort((a, b) => a.time - b.time);
}
