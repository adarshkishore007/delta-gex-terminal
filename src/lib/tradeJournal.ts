import {
  AssetSymbol,
  CandlePoint,
  GexAnalysis,
  LoggedTrade,
  LoggedTradeStatus,
  TradeSetup,
} from '../types';

const STORAGE_KEY = 'delta_gex_trade_journal_v1';
const DEFAULT_NOTIONAL_USD = 1000;

export function loadJournal(): LoggedTrade[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveJournal(trades: LoggedTrade[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(trades.slice(0, 300)));
  } catch {
    // ignore storage quota errors
  }
}

export function buildLoggedTrade(
  analysis: GexAnalysis,
  setup: TradeSetup,
  source: 'AUTO' | 'MANUAL' = 'MANUAL',
  notionalUsd = DEFAULT_NOTIONAL_USD
): LoggedTrade {
  const entryPrice = (setup.entryLow + setup.entryHigh) / 2;
  return {
    id: `${analysis.asset}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    asset: analysis.asset,
    createdAt: new Date().toISOString(),
    asOf: analysis.asOf,
    source,
    regime: analysis.regime,
    direction: setup.direction,
    tag: setup.tag,
    title: setup.title,
    entryPrice,
    entryLow: setup.entryLow,
    entryHigh: setup.entryHigh,
    stopLoss: setup.stopLoss,
    target1: setup.target1,
    target2: setup.target2,
    confidence: setup.confidence,
    rrPlanned: setup.rr,
    notionalUsd,
    status: 'OPEN',
    exitPrice: null,
    exitAt: null,
    pnlUsd: 0,
    pnlPct: 0,
    rMultiple: 0,
    spotAtCapture: analysis.spot,
    gammaFlipAtCapture: analysis.gammaFlip,
    callWallAtCapture: analysis.callWall?.strike ?? null,
    putWallAtCapture: analysis.putWall?.strike ?? null,
  };
}

// Auto-log primary setup if materially different from the latest open/recent one for this asset
export function maybeAutoLogPrimarySetup(
  journal: LoggedTrade[],
  analysis: GexAnalysis
): { journal: LoggedTrade[]; added: boolean } {
  const primary = analysis.tradeSetups.find((s) => s.isPrimary) ?? analysis.tradeSetups[0];
  if (!primary) return { journal, added: false };

  const entryMid = (primary.entryLow + primary.entryHigh) / 2;
  const recentSame = journal.find((t) => {
    if (t.asset !== analysis.asset) return false;
    const ageMin = (Date.now() - Date.parse(t.createdAt)) / 60_000;
    const sameSetup =
      t.direction === primary.direction &&
      t.tag === primary.tag &&
      Math.abs(t.entryPrice - entryMid) / Math.max(entryMid, 1) < 0.004;
    return sameSetup && (t.status === 'OPEN' || ageMin < 45);
  });

  if (recentSame) return { journal, added: false };

  const next = [buildLoggedTrade(analysis, primary, 'AUTO'), ...journal];
  saveJournal(next);
  return { journal: next, added: true };
}

function calcTradeMetrics(trade: LoggedTrade, markPrice: number): {
  pnlUsd: number;
  pnlPct: number;
  rMultiple: number;
} {
  const entry = trade.entryPrice || trade.spotAtCapture || markPrice;
  if (entry <= 0) return { pnlUsd: 0, pnlPct: 0, rMultiple: 0 };
  const dirSign = trade.direction === 'SHORT' ? -1 : 1;
  const movePct = ((markPrice - entry) / entry) * dirSign;
  const pnlPct = movePct * 100;
  const pnlUsd = trade.notionalUsd * movePct;
  const riskPerUnit = Math.abs(entry - trade.stopLoss);
  const rMultiple =
    riskPerUnit > 0 ? ((markPrice - entry) * dirSign) / riskPerUnit : 0;
  return {
    pnlUsd: Number(pnlUsd.toFixed(2)),
    pnlPct: Number(pnlPct.toFixed(2)),
    rMultiple: Number(rMultiple.toFixed(2)),
  };
}

// Re-evaluate open trades against latest spot + post-capture 15m candles
export function evaluateJournalWithLive(
  journal: LoggedTrade[],
  candlesByAsset: Partial<Record<AssetSymbol, CandlePoint[]>>,
  spotsByAsset: Partial<Record<AssetSymbol, number>>
): LoggedTrade[] {
  let changed = false;
  const updated = journal.map((t) => {
    if (t.status === 'CLOSED' || t.status === 'HIT_T2' || t.status === 'STOPPED') {
      return t;
    }
    const spot = spotsByAsset[t.asset];
    const candles = candlesByAsset[t.asset] || [];
    const createdSec = Math.floor(Date.parse(t.createdAt) / 1000);
    const afterCandles = candles.filter((c) => c.time >= createdSec - 900);

    let newStatus: LoggedTradeStatus = t.status;
    let exitPrice: number | null = t.exitPrice;
    let exitAt: string | null = t.exitAt;

    if (t.direction === 'LONG') {
      for (const c of afterCandles) {
        if (c.low <= t.stopLoss) {
          newStatus = 'STOPPED';
          exitPrice = t.stopLoss;
          exitAt = new Date(c.time * 1000).toISOString();
          break;
        }
        if (c.high >= t.target2) {
          newStatus = 'HIT_T2';
          exitPrice = t.target2;
          exitAt = new Date(c.time * 1000).toISOString();
          break;
        }
        if (c.high >= t.target1 && newStatus === 'OPEN') {
          newStatus = 'HIT_T1';
          exitPrice = t.target1;
          exitAt = new Date(c.time * 1000).toISOString();
        }
      }
    } else if (t.direction === 'SHORT') {
      for (const c of afterCandles) {
        if (c.high >= t.stopLoss) {
          newStatus = 'STOPPED';
          exitPrice = t.stopLoss;
          exitAt = new Date(c.time * 1000).toISOString();
          break;
        }
        if (c.low <= t.target2) {
          newStatus = 'HIT_T2';
          exitPrice = t.target2;
          exitAt = new Date(c.time * 1000).toISOString();
          break;
        }
        if (c.low <= t.target1 && newStatus === 'OPEN') {
          newStatus = 'HIT_T1';
          exitPrice = t.target1;
          exitAt = new Date(c.time * 1000).toISOString();
        }
      }
    }

    const mark =
      newStatus === 'HIT_T2' || newStatus === 'STOPPED'
        ? exitPrice ?? spot ?? t.entryPrice
        : newStatus === 'HIT_T1'
        ? spot ?? exitPrice ?? t.entryPrice
        : spot ?? t.entryPrice;

    const metrics = calcTradeMetrics(t, mark);
    if (
      newStatus !== t.status ||
      Math.abs(metrics.pnlUsd - t.pnlUsd) > 0.01 ||
      exitPrice !== t.exitPrice
    ) {
      changed = true;
      return {
        ...t,
        status: newStatus,
        exitPrice,
        exitAt,
        ...metrics,
      };
    }
    return t;
  });

  if (changed) {
    saveJournal(updated);
  }
  return updated;
}

export function closeTradeManually(
  journal: LoggedTrade[],
  tradeId: string,
  closePrice: number
): LoggedTrade[] {
  const next = journal.map((t) => {
    if (t.id !== tradeId) return t;
    const m = calcTradeMetrics(t, closePrice);
    return {
      ...t,
      status: 'CLOSED' as const,
      exitPrice: closePrice,
      exitAt: new Date().toISOString(),
      ...m,
    };
  });
  saveJournal(next);
  return next;
}

export function deleteTradeFromJournal(journal: LoggedTrade[], tradeId: string): LoggedTrade[] {
  const next = journal.filter((t) => t.id !== tradeId);
  saveJournal(next);
  return next;
}

export function computeJournalStats(trades: LoggedTrade[]) {
  const realizedTrades = trades.filter((t) => t.status !== 'OPEN');
  const openTrades = trades.filter((t) => t.status === 'OPEN');
  const realizedPnl = realizedTrades.reduce((s, t) => s + t.pnlUsd, 0);
  const unrealizedPnl = openTrades.reduce((s, t) => s + t.pnlUsd, 0);
  const totalPnl = realizedPnl + unrealizedPnl;
  const wins = realizedTrades.filter((t) => t.pnlUsd > 0);
  const losses = realizedTrades.filter((t) => t.pnlUsd <= 0);
  const winRate = realizedTrades.length ? (wins.length / realizedTrades.length) * 100 : 0;
  const grossWin = wins.reduce((s, t) => s + t.pnlUsd, 0);
  const grossLoss = Math.abs(losses.reduce((s, t) => s + t.pnlUsd, 0));
  const profitFactor = grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? 9.99 : 0;
  const avgR = trades.length ? trades.reduce((s, t) => s + t.rMultiple, 0) / trades.length : 0;
  const bestTrade = trades.length ? Math.max(...trades.map((t) => t.pnlUsd)) : 0;
  const worstTrade = trades.length ? Math.min(...trades.map((t) => t.pnlUsd)) : 0;

  return {
    totalTrades: trades.length,
    openCount: openTrades.length,
    closedCount: realizedTrades.length,
    wins: wins.length,
    losses: losses.length,
    winRate,
    realizedPnl,
    unrealizedPnl,
    totalPnl,
    profitFactor,
    avgR,
    bestTrade,
    worstTrade,
  };
}

export function exportJournalCsv(trades: LoggedTrade[], label = 'live') {
  const headers = [
    'ID',
    'Asset',
    'Created_UTC',
    'Source',
    'Regime',
    'Direction',
    'Tag',
    'Title',
    'Entry_Price',
    'Stop_Loss',
    'Target_1',
    'Target_2',
    'Status',
    'Exit_Price',
    'Notional_USD',
    'PnL_USD',
    'PnL_Pct',
    'R_Multiple',
    'Confidence',
  ];
  const rows = trades.map((t) => [
    t.id,
    t.asset,
    t.createdAt,
    t.source,
    t.regime,
    t.direction,
    `"${t.tag}"`,
    `"${t.title.replace(/"/g, '""')}"`,
    t.entryPrice.toFixed(2),
    t.stopLoss.toFixed(2),
    t.target1.toFixed(2),
    t.target2.toFixed(2),
    t.status,
    t.exitPrice?.toFixed(2) ?? '',
    t.notionalUsd,
    t.pnlUsd.toFixed(2),
    t.pnlPct.toFixed(2),
    t.rMultiple.toFixed(2),
    t.confidence,
  ]);
  const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `GEX_Primary_Setups_${label}_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
