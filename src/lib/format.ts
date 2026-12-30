import { AssetConfig, AssetSymbol } from '../types';

export const ASSETS: Record<AssetSymbol, AssetConfig> = {
  BTC: {
    symbol: 'BTC',
    perpSymbol: 'BTCUSD',
    name: 'Bitcoin',
    deskTitle: 'BTC Gamma Terminal',
    deskSubtitle: 'Institutional options wall structure, 0DTE pin risk & dealer hedging flow',
    settlementHourUtc: 12,
    priceDecimals: 0,
    strikeStepHint: 200,
    accentHex: '#F7931A',
    accentSoft: 'rgba(247, 147, 26, 0.16)',
    accentBgClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    cardClass: 'desk-card',
    gridClass: 'bg-[#090C10] terminal-grid',
    coinUnit: 'BTC',
  },
  ETH: {
    symbol: 'ETH',
    perpSymbol: 'ETHUSD',
    name: 'Ethereum',
    deskTitle: 'ETH Volatility & Skew Lab',
    deskSubtitle: 'Implied volatility smile, 25D skew regime & dynamic gamma hedging matrix',
    settlementHourUtc: 12,
    priceDecimals: 2,
    strikeStepHint: 20,
    accentHex: '#627EEA',
    accentSoft: 'rgba(98, 126, 234, 0.18)',
    accentBgClass: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
    cardClass: 'desk-card-eth',
    gridClass: 'bg-[#080B14] terminal-grid-eth',
    coinUnit: 'ETH',
  },
  XAUT: {
    symbol: 'XAUT',
    perpSymbol: 'XAUTUSD',
    name: 'Tether Gold',
    deskTitle: 'XAUT Gold Gamma Vault',
    deskSubtitle: 'Safe-haven channel pinning, bullion volatility levels & mean-reversion triggers',
    settlementHourUtc: 16,
    priceDecimals: 2,
    strikeStepHint: 10,
    accentHex: '#E5B84B',
    accentSoft: 'rgba(229, 184, 75, 0.18)',
    accentBgClass: 'bg-yellow-500/15 text-yellow-200 border-yellow-500/30',
    cardClass: 'desk-card-xaut',
    gridClass: 'bg-[#0C0A08] terminal-grid-gold',
    coinUnit: 'XAUT',
  },
};

export const ASSET_ORDER: AssetSymbol[] = ['BTC', 'ETH', 'XAUT'];

export function fmtPrice(val: number | null | undefined, asset: AssetSymbol): string {
  if (val == null || !Number.isFinite(val)) return '—';
  const decimals = ASSETS[asset].priceDecimals;
  return '$' + val.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function fmtStrike(val: number, asset: AssetSymbol): string {
  const decimals = asset === 'BTC' ? 0 : val % 1 === 0 ? 0 : 2;
  return '$' + val.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function fmtUsdCompact(val: number | null | undefined, signed = false): string {
  if (val == null || !Number.isFinite(val)) return '—';
  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : signed && val > 0 ? '+' : '';
  if (abs >= 1_000_000_000) return `${sign}$${(abs / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `${sign}$${(abs / 1_000).toFixed(1)}K`;
  return `${sign}$${abs.toFixed(0)}`;
}

export function fmtCoins(val: number | null | undefined, asset: AssetSymbol): string {
  if (val == null || !Number.isFinite(val)) return '—';
  const decimals = asset === 'BTC' ? 2 : 1;
  return `${val.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })} ${asset}`;
}

export function fmtPct(val: number | null | undefined, digits = 2, signed = true): string {
  if (val == null || !Number.isFinite(val)) return '—';
  const sign = signed && val > 0 ? '+' : '';
  return `${sign}${val.toFixed(digits)}%`;
}

export function fmtTimeShort(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export function fmtUtcStamp(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
}
