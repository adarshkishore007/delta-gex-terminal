import {
  AssetSymbol,
  GexAnalysis,
  MarketBundle,
  OptionRecommendation,
  RawOptionTicker,
  SessionWindowStat,
} from '../types';
import { ASSETS, fmtPrice } from './format';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

interface CleanOpt {
  raw: RawOptionTicker;
  type: 'call' | 'put';
  strike: number;
  expiryCode: string;
  expiryDate: string;
  expiryLabel: string;
  dteDays: number;
  markPrice: number;
  ivPct: number;
  delta: number;
  gamma: number;
  theta: number;
  oi: number;
}

function parseCleanOptions(bundle: MarketBundle): CleanOpt[] {
  const cfg = ASSETS[bundle.asset];
  const nowMs = Date.parse(bundle.asOf) || Date.now();
  const out: CleanOpt[] = [];
  for (const raw of bundle.options) {
    const parts = raw.symbol?.split('-') || [];
    const code = parts[parts.length - 1] || '';
    if (!/^\d{6}$/.test(code)) continue;
    const dd = Number(code.slice(0, 2));
    const mm = Number(code.slice(2, 4));
    const yy = 2000 + Number(code.slice(4, 6));
    const expiryDate = `${yy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
    const expiryLabel = `${MONTHS[mm - 1] || mm} ${dd}`;
    const expMs = Date.parse(`${expiryDate}T${String(cfg.settlementHourUtc).padStart(2, '0')}:00:00Z`);
    const dteDays = Math.max((expMs - nowMs) / 86_400_000, 1 / 24);
    const strike = Number(raw.strike_price || parts[2] || 0);
    const markPrice = Number(raw.mark_price || 0);
    const ivPct = Number(raw.mark_vol || raw.quotes?.mark_iv || 0) * 100;
    const delta = Number(raw.greeks?.delta || 0);
    const gamma = Number(raw.greeks?.gamma || 0);
    const theta = Number(raw.greeks?.theta || 0);
    const oi = Number(raw.oi || 0);
    if (!strike || markPrice <= 0) continue;
    out.push({
      raw,
      type: raw.contract_type === 'call_options' ? 'call' : 'put',
      strike,
      expiryCode: code,
      expiryDate,
      expiryLabel,
      dteDays,
      markPrice,
      ivPct,
      delta,
      gamma,
      theta,
      oi,
    });
  }
  return out;
}

export function buildOptionRecommendations(
  bundle: MarketBundle,
  analysis: GexAnalysis
): OptionRecommendation[] {
  const opts = parseCleanOptions(bundle);
  if (!opts.length) return [];

  const spot = analysis.spot;
  const expiries = Array.from(new Set(opts.map((o) => o.expiryDate))).sort();
  // Prefer front-to-weekly expiry (0.5d – 10d DTE) for directional & income plays
  const sweetExpiry =
    opts.find((o) => o.dteDays >= 0.8 && o.dteDays <= 8)?.expiryDate ||
    expiries[1] ||
    expiries[0];
  const frontExpiry = expiries[0];
  const sweetOpts = opts.filter((o) => o.expiryDate === sweetExpiry);
  const frontOpts = opts.filter((o) => o.expiryDate === frontExpiry);

  const recs: OptionRecommendation[] = [];

  // 1. Primary Directional Option Play (aligned with bias / regime)
  const dirIsPut = analysis.bias === 'BEARISH' || analysis.regime === 'NEGATIVE_GAMMA';
  const dirPool = (sweetOpts.length ? sweetOpts : opts).filter(
    (o) => o.type === (dirIsPut ? 'put' : 'call') && o.ivPct > 0
  );
  const targetDelta = dirIsPut ? -0.4 : 0.4;
  const bestDir = dirPool.sort(
    (a, b) => Math.abs(a.delta - targetDelta) - Math.abs(b.delta - targetDelta)
  )[0];

  if (bestDir) {
    const be = dirIsPut ? bestDir.strike - bestDir.markPrice : bestDir.strike + bestDir.markPrice;
    recs.push({
      id: 'opt-directional',
      role: 'PRIMARY_DIRECTIONAL',
      roleLabel: 'Directional Edge',
      action: dirIsPut ? 'BUY PUT' : 'BUY CALL',
      symbol: bestDir.raw.symbol,
      expiryDate: bestDir.expiryDate,
      expiryLabel: bestDir.expiryLabel,
      dteDays: bestDir.dteDays,
      strike: bestDir.strike,
      markPrice: bestDir.markPrice,
      ivPct: bestDir.ivPct,
      delta: bestDir.delta,
      gamma: bestDir.gamma,
      theta: bestDir.theta,
      oiCoins: bestDir.oi,
      breakeven: be,
      bestFor: dirIsPut ? 'Downside break below Gamma Flip' : 'Bounce / grind toward Call Wall',
      rationale: `~${Math.abs(bestDir.delta).toFixed(2)}Δ ${bestDir.expiryLabel} option captures regime move while limiting downside to premium paid (${fmtPrice(bestDir.markPrice, bundle.asset)} per 1 ${bundle.asset}).`,
      riskNote: `Max loss capped at mark premium; theta decay ${fmtPrice(Math.abs(bestDir.theta), bundle.asset)}/day.`,
      score: Math.min(92, Math.max(60, 70 + (analysis.bias !== 'NEUTRAL' ? 10 : 0) + (bestDir.oi > 1 ? 6 : 0))),
    });
  }

  // 2. Wall Income / Theta Seller Play (Short Call at Call Wall or Short Put at Put Wall)
  const sellCallPreferred = analysis.regime === 'POSITIVE_GAMMA' && analysis.callWall != null;
  const wallTarget = sellCallPreferred
    ? analysis.callWall?.strike ?? spot * 1.03
    : analysis.putWall?.strike ?? spot * 0.97;
  const wallType: 'call' | 'put' = sellCallPreferred ? 'call' : 'put';
  const wallPool = (frontOpts.length ? frontOpts : opts).filter((o) => o.type === wallType && o.markPrice > 0);
  const bestWall = wallPool.sort(
    (a, b) => Math.abs(a.strike - wallTarget) - Math.abs(b.strike - wallTarget)
  )[0];

  if (bestWall) {
    const be = wallType === 'call' ? bestWall.strike + bestWall.markPrice : bestWall.strike - bestWall.markPrice;
    recs.push({
      id: 'opt-wall-income',
      role: 'WALL_INCOME',
      roleLabel: 'Wall Theta Harvest',
      action: wallType === 'call' ? 'SELL CALL' : 'SELL PUT',
      symbol: bestWall.raw.symbol,
      expiryDate: bestWall.expiryDate,
      expiryLabel: bestWall.expiryLabel,
      dteDays: bestWall.dteDays,
      strike: bestWall.strike,
      markPrice: bestWall.markPrice,
      ivPct: bestWall.ivPct,
      delta: bestWall.delta,
      gamma: bestWall.gamma,
      theta: bestWall.theta,
      oiCoins: bestWall.oi,
      breakeven: be,
      bestFor:
        wallType === 'call'
          ? 'Positive-γ pin / rejection below Call Wall'
          : 'Support hold above Put Wall',
      rationale: `Sits directly on ${wallType === 'call' ? 'Call Wall resistance' : 'Put Wall support'} (${fmtPrice(bestWall.strike, bundle.asset)}) where dealer hedging dampens breakout momentum. Collects rapid ${bestWall.dteDays.toFixed(1)}d theta.`,
      riskNote: `Always hedge with a higher/lower OTM wing (credit spread) to cap tail risk on wall breach.`,
      score: Math.min(90, Math.max(58, 65 + (analysis.regime === 'POSITIVE_GAMMA' ? 14 : 0) + (analysis.pinRiskScore > 60 ? 7 : 0))),
    });
  }

  // 3. Gamma Flip / Volatility Expansion Straddle Play
  const atmPool = frontOpts.length ? frontOpts : opts;
  const strikes = Array.from(new Set(atmPool.map((o) => o.strike)));
  const atmStrike = strikes.sort((a, b) => Math.abs(a - spot) - Math.abs(b - spot))[0];
  const atmCall = atmPool.find((o) => o.strike === atmStrike && o.type === 'call');
  const atmPut = atmPool.find((o) => o.strike === atmStrike && o.type === 'put');

  if (atmCall && atmPut) {
    const combo = atmCall.markPrice + atmPut.markPrice;
    const isNearFlip = analysis.regime === 'FLIP_TRANSITION';
    recs.push({
      id: 'opt-vol-straddle',
      role: 'BREAKOUT_VOL',
      roleLabel: 'Volatility Breakout',
      action: 'STRADDLE',
      symbol: atmCall.raw.symbol,
      secondarySymbol: atmPut.raw.symbol,
      expiryDate: atmCall.expiryDate,
      expiryLabel: atmCall.expiryLabel,
      dteDays: atmCall.dteDays,
      strike: atmStrike,
      markPrice: combo,
      secondaryMarkPrice: atmPut.markPrice,
      ivPct: (atmCall.ivPct + atmPut.ivPct) / 2,
      delta: atmCall.delta + atmPut.delta,
      gamma: atmCall.gamma + atmPut.gamma,
      theta: atmCall.theta + atmPut.theta,
      oiCoins: atmCall.oi + atmPut.oi,
      breakeven: atmStrike + combo,
      bestFor: `Breakout move > ±${((combo / spot) * 100).toFixed(2)}% (${fmtPrice(atmStrike - combo, bundle.asset)} / ${fmtPrice(atmStrike + combo, bundle.asset)})`,
      rationale: isNearFlip
        ? `Spot is hugging Gamma Flip (${fmtPrice(analysis.gammaFlip, bundle.asset)}) — volatility expansion setup profits whichever side breaks.`
        : `Front-expiry ATM straddle prices a ±${((combo / spot) * 100).toFixed(2)}% move. Best bought only ahead of catalyst / flip breaks.`,
      riskNote: `Heavy combined theta (${fmtPrice(Math.abs(atmCall.theta + atmPut.theta), bundle.asset)}/day); avoid holding into dead range chop.`,
      score: isNearFlip ? 84 : analysis.regime === 'NEGATIVE_GAMMA' ? 74 : 56,
    });
  }

  return recs;
}

// Compute live best-time-to-trade advisory windows from current UTC hour & asset settlement
export function buildBestTimeAdvisory(asset: AssetSymbol, sessionStats: SessionWindowStat[] = []): {
  settlementUtc: string;
  settlementIst: string;
  nextExpiryWindow: string;
  topAdvice: string;
  windows: SessionWindowStat[];
} {
  const isGold = asset === 'XAUT';
  const settlementUtc = isGold ? '16:00 UTC' : '12:00 UTC';
  const settlementIst = isGold ? '21:30 IST' : '17:30 IST';
  const nextExpiryWindow = isGold
    ? '12:00–16:00 UTC (17:30–21:30 IST)'
    : '08:00–12:00 UTC (13:30–17:30 IST)';

  const nowHourUtc = new Date().getUTCHours();

  const fallbackWindows: SessionWindowStat[] = [
    {
      id: 'asia',
      label: 'Asia Session',
      utcWindow: '00:00–08:00 UTC',
      istWindow: '05:30–13:30 IST',
      avgRangePct: isGold ? 0.65 : 1.45,
      avgReturnPct: 0,
      volatilityRank: 'LOW',
      recommendedStyle: 'Mean-Reversion / Sell OTM Walls',
      sampleBars: 0,
      isActiveNow: nowHourUtc >= 0 && nowHourUtc < 8,
    },
    {
      id: 'europe',
      label: 'London / Pre-Expiry Pin',
      utcWindow: '08:00–12:00 UTC',
      istWindow: '13:30–17:30 IST',
      avgRangePct: isGold ? 0.85 : 1.75,
      avgReturnPct: 0,
      volatilityRank: 'MEDIUM',
      recommendedStyle: isGold ? 'Range Scalp & Wall Fade' : '0DTE Pin / Max Pain Magnet',
      sampleBars: 0,
      isActiveNow: nowHourUtc >= 8 && nowHourUtc < 12,
    },
    {
      id: 'overlap',
      label: 'EU / US Overlap (Peak Vol)',
      utcWindow: '12:00–16:00 UTC',
      istWindow: '17:30–21:30 IST',
      avgRangePct: isGold ? 1.25 : 2.35,
      avgReturnPct: 0,
      volatilityRank: 'HIGH',
      recommendedStyle: 'Gamma Flip Breakouts / Long Options',
      sampleBars: 0,
      isActiveNow: nowHourUtc >= 12 && nowHourUtc < 16,
    },
    {
      id: 'us',
      label: 'US Afternoon',
      utcWindow: '16:00–20:00 UTC',
      istWindow: '21:30–01:30 IST',
      avgRangePct: isGold ? 0.95 : 1.9,
      avgReturnPct: 0,
      volatilityRank: 'MEDIUM',
      recommendedStyle: 'Post-Expiry Rebalance / Trend Pullbacks',
      sampleBars: 0,
      isActiveNow: nowHourUtc >= 16 && nowHourUtc < 20,
    },
    {
      id: 'late',
      label: 'Late US / Rollover',
      utcWindow: '20:00–00:00 UTC',
      istWindow: '01:30–05:30 IST',
      avgRangePct: isGold ? 0.55 : 1.25,
      avgReturnPct: 0,
      volatilityRank: 'LOW',
      recommendedStyle: 'Avoid chasing breakouts; low liquidity',
      sampleBars: 0,
      isActiveNow: nowHourUtc >= 20 && nowHourUtc < 24,
    },
  ];

  const windows = sessionStats.length ? sessionStats : fallbackWindows;
  const highest = [...windows].sort((a, b) => b.avgRangePct - a.avgRangePct)[0];
  const lowest = [...windows].sort((a, b) => a.avgRangePct - b.avgRangePct)[0];

  const topAdvice = `For ${asset}, ${highest.label} (${highest.istWindow}) has the widest realized swings (~${highest.avgRangePct.toFixed(2)}%/4h) — ideal for directional buying / flip breakouts. ${lowest.label} (${lowest.istWindow}) is calmest (~${lowest.avgRangePct.toFixed(2)}%/4h) — best for mean-reversion wall fades & theta selling.`;

  return {
    settlementUtc,
    settlementIst,
    nextExpiryWindow,
    topAdvice,
    windows,
  };
}
