import { AssetSymbol, GexAnalysis, GexSnapshot } from '../types';

const KEY_PREFIX = 'delta_gex_snapshots_v1_';
const MAX_SNAPSHOTS = 20;

export function loadSnapshots(asset: AssetSymbol): GexSnapshot[] {
  try {
    const raw = localStorage.getItem(KEY_PREFIX + asset);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export function saveSnapshot(analysis: GexAnalysis): GexSnapshot[] {
  const existing = loadSnapshots(analysis.asset);
  const last = existing[existing.length - 1];
  // Avoid duplicating exact same snapshot timestamp if spot & netGex didn't change
  if (last && last.asOf === analysis.asOf && Math.abs(last.netGex - analysis.totalNetGex) < 1) {
    return existing;
  }
  const snap: GexSnapshot = {
    timestamp: Date.now(),
    asOf: analysis.asOf,
    spot: analysis.spot,
    netGex: analysis.totalNetGex,
    callWall: analysis.callWall?.strike ?? null,
    putWall: analysis.putWall?.strike ?? null,
    gammaFlip: analysis.gammaFlip,
    regime: analysis.regime,
  };
  const next = [...existing, snap].slice(-MAX_SNAPSHOTS);
  try {
    localStorage.setItem(KEY_PREFIX + analysis.asset, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}

export function exportGexCsv(analysis: GexAnalysis) {
  const headers = [
    'Strike',
    'Call_GEX_USD_1pct',
    'Put_GEX_USD_1pct',
    'Net_GEX_USD_1pct',
    'Cum_Net_GEX_USD',
    'Call_OI',
    'Put_OI',
    'Call_Vol',
    'Put_Vol',
    'Call_IV_pct',
    'Put_IV_pct',
  ];
  const rows = analysis.byStrike.map((r) => [
    r.strike,
    r.callGex.toFixed(2),
    r.putGex.toFixed(2),
    r.netGex.toFixed(2),
    r.cumNetGex.toFixed(2),
    r.callOi.toFixed(4),
    r.putOi.toFixed(4),
    r.callVol.toFixed(4),
    r.putVol.toFixed(4),
    r.callIv?.toFixed(2) ?? '',
    r.putIv?.toFixed(2) ?? '',
  ]);
  const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${analysis.asset}_GEX_${analysis.selectedExpiry}_${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
