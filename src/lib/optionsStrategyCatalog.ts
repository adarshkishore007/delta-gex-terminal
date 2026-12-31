export type StrategyCategory =
  | 'income'
  | 'neutral'
  | 'directional'
  | 'volatility'
  | 'hedge'
  | 'perp';

export type StrategyRiskProfile = 'defined' | 'undefined' | 'capped_one_side';

export type StrategyRegime = 'low_iv' | 'high_iv' | 'trending' | 'range' | 'any';

export interface StrategyLegDescriptor {
  side: 'long' | 'short';
  type: 'call' | 'put' | 'perp';
  /** Relative integer lot multiplier (e.g., 1, 2) */
  qty: number;
  /** Target absolute option delta for strike placement (0..1) */
  delta?: number;
  /** Optional relative strike offset from spot (e.g., 0 = ATM, -0.04 = 4% OTM put, +0.05 = 5% OTM call) */
  moneynessPct?: number;
  /** Used by calendar/diagonal/PMCC strategies to distinguish front vs back leg */
  expiryRole?: 'front' | 'back';
  /** Short human-readable leg label shown in Strategy Library cards */
  label: string;
}

export interface Phase1AssetBenchmark {
  expiry: string;
  liveToday: boolean;
  netReturnPct: number;
  annualizedReturnPct?: number;
  maxDrawdownPct: number;
  sharpe: number;
  calmar?: number;
  profitFactor?: number;
  winRatePct?: number;
  oosReturnPct?: number;
  feesUsd?: number;
  note?: string;
}

export interface StrategyCatalogItem {
  id: StrategyId;
  name: string;
  shortName: string;
  category: StrategyCategory;
  riskProfile: StrategyRiskProfile;
  regime: StrategyRegime;
  legs: StrategyLegDescriptor[];
  defaultExpiries: number[];
  liveOnDelta: {
    BTC: boolean;
    XAUT: boolean;
    ETH?: boolean;
  };
  /** Suggested default asset when launching "Live Backtest ->" from Library */
  preferredAsset: 'BTC' | 'XAUT' | 'ETH';
  /** Suggested default DTE when launching from Library */
  preferredExpiry: number;
  /** True if strategy was a top winner in Phase 1 verified audit */
  phase1Winner?: boolean;
  badge?: string;
  famousOrigin: string;
  summary: string;
  whenToUse: string;
  riskNotes: string;
  phase1Benchmark?: {
    BTC?: Phase1AssetBenchmark;
    XAUT?: Phase1AssetBenchmark;
  };
}

export type StrategyId =
  | 'short_strangle_dh'
  | 'short_strangle_sl2x'
  | 'iron_condor'
  | 'regime_iron_condor'
  | 'iron_butterfly'
  | 'regime_credit_spread'
  | 'bull_put_spread'
  | 'bear_call_spread'
  | 'jade_lizard'
  | 'big_lizard'
  | 'broken_wing_butterfly'
  | 'reverse_iron_condor'
  | 'ratio_call_backspread'
  | 'ratio_put_backspread'
  | 'calendar_spread'
  | 'double_diagonal'
  | 'pmcc'
  | 'wheel'
  | 'protective_collar'
  | 'risk_reversal'
  | 'long_straddle'
  | 'long_strangle'
  | 'gamma_scalping'
  | 'batman_double_ratio'
  | 'zebra'
  | 'vol_target_trend_perp'
  | 'buy_and_hold';

export const STRATEGY_CATEGORY_META: Record<
  StrategyCategory,
  { label: string; description: string; colorClass: string }
> = {
  income: {
    label: 'Income / VRP',
    description: 'Premium-selling strategies harvesting volatility risk premium & theta.',
    colorClass: 'text-amber-300 border-amber-500/30 bg-amber-500/10',
  },
  neutral: {
    label: 'Neutral / Range',
    description: 'Market-neutral spreads that profit when spot stays pinned inside a range.',
    colorClass: 'text-cyan-300 border-cyan-500/30 bg-cyan-500/10',
  },
  directional: {
    label: 'Directional',
    description: 'Bullish or bearish option structures with capital efficiency or skewed payoff.',
    colorClass: 'text-emerald-300 border-emerald-500/30 bg-emerald-500/10',
  },
  volatility: {
    label: 'Long Volatility',
    description: 'Convex breakout and gamma plays that benefit from IV expansion or large moves.',
    colorClass: 'text-violet-300 border-violet-500/30 bg-violet-500/10',
  },
  hedge: {
    label: 'Hedge / Yield',
    description: 'Overlay structures protecting spot/perp exposure while trimming cost.',
    colorClass: 'text-indigo-300 border-indigo-500/30 bg-indigo-500/10',
  },
  perp: {
    label: 'Perp / Benchmark',
    description: 'Delta-one perpetual futures trend and buy-and-hold reference benchmarks.',
    colorClass: 'text-slate-300 border-white/20 bg-white/5',
  },
};

/**
 * 27 well-defined options & perp strategies combining all Phase 1 verified
 * Delta Exchange India winners with classic crypto, gold, and index structures.
 *
 * Live Delta India expiries verified 2026-12-31T19:58Z:
 * - BTC: 8 expiries @ 12:00Z (1, 2, 3, 8, 15, 29, 57, 85 DTE) — 657 options, $671.21M OI
 * - XAUT: 2 daily expiries @ 16:00Z (1, 2 DTE ONLY) — 71 options, $48.74M OI
 */
export const OPTIONS_STRATEGY_CATALOG: StrategyCatalogItem[] = [
  // ── PHASE 1 WINNERS & CORE INCOME / NEUTRAL ───────────────────────────────
  {
    id: 'short_strangle_dh',
    name: 'Short Strangle (20Δ Delta-Hedged)',
    shortName: 'Strangle DH',
    category: 'income',
    riskProfile: 'undefined',
    regime: 'high_iv',
    legs: [
      { side: 'short', type: 'put', qty: 1, delta: 0.2, moneynessPct: -0.035, expiryRole: 'front', label: 'Short 20Δ Put' },
      { side: 'short', type: 'call', qty: 1, delta: 0.2, moneynessPct: 0.035, expiryRole: 'front', label: 'Short 20Δ Call' },
      { side: 'long', type: 'perp', qty: 1, moneynessPct: 0, label: 'Dynamic Δ Hedge' },
    ],
    defaultExpiries: [1, 3, 7, 14],
    liveOnDelta: { BTC: true, XAUT: true, ETH: true },
    preferredAsset: 'BTC',
    preferredExpiry: 3,
    phase1Winner: true,
    badge: 'Phase 1 BTC #1',
    famousOrigin: 'Institutional Vol-Desk Variance Harvesting',
    summary: 'Sells 20Δ put & 20Δ call while continuously delta-hedging with the underlying perp to isolate pure IV−RV volatility risk premium.',
    whenToUse: 'High IV/RV spread (>1.10) on liquid expiries with automated perp hedging (3DTE BTC sweet spot).',
    riskNotes: 'Short gamma tail risk during instant flash-crashes or gap moves; simulated IV omits panic vol spikes. Keep notional ≤ 0.30×.',
    phase1Benchmark: {
      BTC: {
        expiry: '3DTE',
        liveToday: true,
        netReturnPct: 56.79,
        annualizedReturnPct: 17.19,
        maxDrawdownPct: -1.74,
        sharpe: 6.26,
        calmar: 9.88,
        profitFactor: 3.49,
        winRatePct: 78.6,
        oosReturnPct: 20.49,
        feesUsd: 1406,
        note: 'Realistic live Sharpe ~1.5–3.0 accounting for flash-crash IV spikes.',
      },
    },
  },
  {
    id: 'short_strangle_sl2x',
    name: 'Short Strangle (15Δ, 2× Stop-Loss)',
    shortName: 'Strangle SL2×',
    category: 'income',
    riskProfile: 'undefined',
    regime: 'high_iv',
    legs: [
      { side: 'short', type: 'put', qty: 1, delta: 0.15, moneynessPct: -0.045, expiryRole: 'front', label: 'Short 15Δ Put' },
      { side: 'short', type: 'call', qty: 1, delta: 0.15, moneynessPct: 0.045, expiryRole: 'front', label: 'Short 15Δ Call' },
    ],
    defaultExpiries: [1, 3, 7, 14],
    liveOnDelta: { BTC: true, XAUT: true, ETH: true },
    preferredAsset: 'BTC',
    preferredExpiry: 1,
    phase1Winner: true,
    badge: 'Phase 1 High Return',
    famousOrigin: 'tastylive / Retail Systematic Theta Mechanics',
    summary: 'Sells 15Δ OTM strangle with an automated 2× credit stop-loss evaluated every bar to cap runaway directional losses.',
    whenToUse: 'Elevated IV rank and orderly mean-reverting sessions where 2× credit SL limits tail damage without over-hedging.',
    riskNotes: 'Gap risk through the 2× stop-loss during violent news candles. 3DTE cuts fee drag by ~67% vs 1DTE.',
    phase1Benchmark: {
      BTC: {
        expiry: '1DTE',
        liveToday: true,
        netReturnPct: 100.1,
        annualizedReturnPct: 27.71,
        maxDrawdownPct: -3.65,
        sharpe: 5.94,
        calmar: 7.59,
        profitFactor: 2.01,
        winRatePct: 78.0,
        oosReturnPct: 32.84,
        feesUsd: 1102,
        note: '3DTE variant: +55.88% net, -2.24% DD, $360 fees, OOS +18.99%.',
      },
    },
  },
  {
    id: 'iron_condor',
    name: 'Iron Condor (15Δ / 7Δ, 2× SL)',
    shortName: 'Iron Condor',
    category: 'neutral',
    riskProfile: 'defined',
    regime: 'range',
    legs: [
      { side: 'long', type: 'put', qty: 1, delta: 0.07, moneynessPct: -0.075, expiryRole: 'front', label: 'Long 7Δ Put' },
      { side: 'short', type: 'put', qty: 1, delta: 0.15, moneynessPct: -0.04, expiryRole: 'front', label: 'Short 15Δ Put' },
      { side: 'short', type: 'call', qty: 1, delta: 0.15, moneynessPct: 0.04, expiryRole: 'front', label: 'Short 15Δ Call' },
      { side: 'long', type: 'call', qty: 1, delta: 0.07, moneynessPct: 0.075, expiryRole: 'front', label: 'Long 7Δ Call' },
    ],
    defaultExpiries: [3, 7, 14, 30],
    liveOnDelta: { BTC: true, XAUT: true, ETH: true },
    preferredAsset: 'BTC',
    preferredExpiry: 7,
    phase1Winner: true,
    badge: 'Best Defined-Risk BTC',
    famousOrigin: 'Classic Index & Crypto Range Income (CBOE / SPX)',
    summary: 'Four-leg defined-risk range trade: short 15Δ strangle capped by protective 7Δ wings plus a 2× credit stop-loss.',
    whenToUse: 'Positive gamma / range-bound regimes on liquid BTC 7DTE–14DTE expiries where wing spreads stay tight.',
    riskNotes: 'Avoid 1DTE 4-leg condors (fee churn ~$24k vs $1.2k at 7DTE). On XAUT, wide OTM wing spreads (10%–18%) eat edge.',
    phase1Benchmark: {
      BTC: {
        expiry: '7DTE',
        liveToday: true,
        netReturnPct: 25.13,
        maxDrawdownPct: -9.47,
        sharpe: 1.07,
        calmar: 0.87,
        profitFactor: 1.32,
        winRatePct: 68.9,
        oosReturnPct: 10.62,
        feesUsd: 1242,
        note: '95% lower fee churn than 1DTE ($24,194 fees).',
      },
    },
  },
  {
    id: 'regime_iron_condor',
    name: 'Regime-Filtered Iron Condor (15Δ)',
    shortName: 'Regime IC',
    category: 'neutral',
    riskProfile: 'defined',
    regime: 'high_iv',
    legs: [
      { side: 'long', type: 'put', qty: 1, delta: 0.07, moneynessPct: -0.075, expiryRole: 'front', label: 'Long 7Δ Put' },
      { side: 'short', type: 'put', qty: 1, delta: 0.15, moneynessPct: -0.04, expiryRole: 'front', label: 'Short 15Δ Put' },
      { side: 'short', type: 'call', qty: 1, delta: 0.15, moneynessPct: 0.04, expiryRole: 'front', label: 'Short 15Δ Call' },
      { side: 'long', type: 'call', qty: 1, delta: 0.07, moneynessPct: 0.075, expiryRole: 'front', label: 'Long 7Δ Call' },
    ],
    defaultExpiries: [7, 14, 30],
    liveOnDelta: { BTC: true, XAUT: false, ETH: true },
    preferredAsset: 'BTC',
    preferredExpiry: 14,
    phase1Winner: true,
    badge: 'Lowest DD BTC Defined',
    famousOrigin: 'Systematic Volatility Regime Gating',
    summary: 'Only deploys a defined-risk 15Δ/7Δ Iron Condor when IV exceeds realized volatility and trend strength is muted.',
    whenToUse: 'Conservative income sleeves seeking high win rates (>80%) while sitting in cash during low-IV breakouts.',
    riskNotes: 'Fewer trades per year; requires patience during strong trends.',
    phase1Benchmark: {
      BTC: {
        expiry: '14DTE',
        liveToday: true,
        netReturnPct: 4.52,
        maxDrawdownPct: -3.28,
        sharpe: 0.51,
        calmar: 0.48,
        profitFactor: 1.28,
        winRatePct: 82.8,
        oosReturnPct: 0.08,
        feesUsd: 496,
      },
    },
  },
  {
    id: 'iron_butterfly',
    name: 'Iron Butterfly (ATM 0–1DTE Fly)',
    shortName: 'Iron Butterfly',
    category: 'neutral',
    riskProfile: 'defined',
    regime: 'range',
    legs: [
      { side: 'long', type: 'put', qty: 1, delta: 0.15, moneynessPct: -0.025, expiryRole: 'front', label: 'Long OTM Put Wing' },
      { side: 'short', type: 'put', qty: 1, delta: 0.5, moneynessPct: 0, expiryRole: 'front', label: 'Short ATM Put' },
      { side: 'short', type: 'call', qty: 1, delta: 0.5, moneynessPct: 0, expiryRole: 'front', label: 'Short ATM Call' },
      { side: 'long', type: 'call', qty: 1, delta: 0.15, moneynessPct: 0.025, expiryRole: 'front', label: 'Long OTM Call Wing' },
    ],
    defaultExpiries: [1, 2, 3, 7],
    liveOnDelta: { BTC: true, XAUT: true, ETH: true },
    preferredAsset: 'XAUT',
    preferredExpiry: 1,
    phase1Winner: true,
    badge: 'Phase 1 XAUT #1 Live',
    famousOrigin: 'SPX 0DTE/1DTE Pin Trading & Dealer Gamma Desks',
    summary: 'Sells the ATM straddle for maximum premium while capping both sides with defined wings. Excels when ATM spreads are tightest.',
    whenToUse: 'Best live XAUT options strategy on Delta India today (ATM spread 3.41% vs 10%–18% on OTM wings).',
    riskNotes: 'High pin sensitivity; modest raw % return under conservative 5% max-loss sizing, so scale lots carefully.',
    phase1Benchmark: {
      XAUT: {
        expiry: '1DTE',
        liveToday: true,
        netReturnPct: 0.66,
        annualizedReturnPct: 1.06,
        maxDrawdownPct: -0.28,
        sharpe: 2.13,
        calmar: 3.79,
        profitFactor: 1.29,
        winRatePct: 55.7,
        oosReturnPct: 0.13,
        feesUsd: 51,
        note: '3Y Supp: +3.61% net, -0.28% MTM MDD, Sharpe 2.65, OOS +1.80%.',
      },
    },
  },
  {
    id: 'regime_credit_spread',
    name: 'Regime-Filtered Credit Spread',
    shortName: 'Regime Spread',
    category: 'income',
    riskProfile: 'defined',
    regime: 'high_iv',
    legs: [
      { side: 'short', type: 'put', qty: 1, delta: 0.2, moneynessPct: -0.03, expiryRole: 'front', label: 'Short 20Δ Trend Side' },
      { side: 'long', type: 'put', qty: 1, delta: 0.08, moneynessPct: -0.06, expiryRole: 'front', label: 'Long 8Δ Hedge Wing' },
    ],
    defaultExpiries: [1, 3, 7, 14],
    liveOnDelta: { BTC: true, XAUT: false, ETH: true },
    preferredAsset: 'XAUT',
    preferredExpiry: 7,
    phase1Winner: true,
    badge: 'Best XAUT 7DTE (Th.)',
    famousOrigin: 'Trend-Aligned Vertical Credit Spreads',
    summary: 'Sells a bull put spread in uptrends or a bear call spread in downtrends only when short-term IV supports edge.',
    whenToUse: 'Theoretical winner for XAUT if/when Delta India lists 7DTE weekly expiries; also strong on BTC 3DTE–7DTE.',
    riskNotes: 'On XAUT, 7DTE is NOT live today (only 1DTE/2DTE). Re-check wing spread width before trading.',
    phase1Benchmark: {
      XAUT: {
        expiry: '7DTE',
        liveToday: false,
        netReturnPct: 0.15,
        maxDrawdownPct: -0.08,
        sharpe: 2.41,
        calmar: 3.0,
        profitFactor: 2.66,
        winRatePct: 93.1,
        oosReturnPct: 0.06,
        feesUsd: 3,
        note: '3Y Supp: +0.47% net, -0.13% MDD, Sharpe 1.41, OOS +0.26%. Theoretical (7DTE not yet listed).',
      },
    },
  },

  // ── DIRECTIONAL & CREDIT SPREADS ──────────────────────────────────────────
  {
    id: 'bull_put_spread',
    name: 'Bull Put Credit Spread',
    shortName: 'Bull Put',
    category: 'directional',
    riskProfile: 'defined',
    regime: 'high_iv',
    legs: [
      { side: 'short', type: 'put', qty: 1, delta: 0.25, moneynessPct: -0.025, expiryRole: 'front', label: 'Short 25Δ Put' },
      { side: 'long', type: 'put', qty: 1, delta: 0.1, moneynessPct: -0.06, expiryRole: 'front', label: 'Long 10Δ Put' },
    ],
    defaultExpiries: [1, 3, 7, 14, 30],
    liveOnDelta: { BTC: true, XAUT: true, ETH: true },
    preferredAsset: 'BTC',
    preferredExpiry: 7,
    famousOrigin: 'Classic Vertical Credit Spread',
    summary: 'Mildly bullish defined-risk trade collecting net credit when spot stays above the short put strike.',
    whenToUse: 'Above key put walls or positive gamma support when downside IV skew is rich.',
    riskNotes: 'Max loss equals wing width minus credit received; rapid sell-offs quickly test the short put.',
  },
  {
    id: 'bear_call_spread',
    name: 'Bear Call Credit Spread',
    shortName: 'Bear Call',
    category: 'directional',
    riskProfile: 'defined',
    regime: 'high_iv',
    legs: [
      { side: 'short', type: 'call', qty: 1, delta: 0.25, moneynessPct: 0.025, expiryRole: 'front', label: 'Short 25Δ Call' },
      { side: 'long', type: 'call', qty: 1, delta: 0.1, moneynessPct: 0.06, expiryRole: 'front', label: 'Long 10Δ Call' },
    ],
    defaultExpiries: [1, 3, 7, 14, 30],
    liveOnDelta: { BTC: true, XAUT: true, ETH: true },
    preferredAsset: 'BTC',
    preferredExpiry: 7,
    famousOrigin: 'Classic Vertical Credit Spread',
    summary: 'Mildly bearish defined-risk trade profiting from time decay and rejection below a call wall.',
    whenToUse: 'Into resistance or negative-momentum rallies where call IV is elevated.',
    riskNotes: 'Violent short-squeezes in BTC can hit max loss fast; size to 2–5% account risk.',
  },
  {
    id: 'jade_lizard',
    name: 'Jade Lizard (No Upside Risk)',
    shortName: 'Jade Lizard',
    category: 'income',
    riskProfile: 'capped_one_side',
    regime: 'high_iv',
    legs: [
      { side: 'short', type: 'put', qty: 1, delta: 0.22, moneynessPct: -0.035, expiryRole: 'front', label: 'Short 22Δ Put' },
      { side: 'short', type: 'call', qty: 1, delta: 0.22, moneynessPct: 0.03, expiryRole: 'front', label: 'Short 22Δ Call' },
      { side: 'long', type: 'call', qty: 1, delta: 0.1, moneynessPct: 0.06, expiryRole: 'front', label: 'Long 10Δ Call' },
    ],
    defaultExpiries: [1, 3, 7, 14],
    liveOnDelta: { BTC: true, XAUT: true, ETH: true },
    preferredAsset: 'BTC',
    preferredExpiry: 1,
    badge: 'No Upside Risk',
    famousOrigin: 'tastylive High-IV Skew Structure',
    summary: 'Short put + bear call credit spread sized so total credit ≥ call spread width, eliminating upside blowout risk.',
    whenToUse: 'Neutral-to-bullish high-IV environments when you want protection against crypto short-squeezes.',
    riskNotes: 'Downside remains undefined via the naked short put; Phase 1 BTC 1DTE scored +41.59% net, -6.20% DD.',
    phase1Benchmark: {
      BTC: {
        expiry: '1DTE',
        liveToday: true,
        netReturnPct: 41.59,
        maxDrawdownPct: -6.2,
        sharpe: 0,
        calmar: 2.11,
        note: 'Mentioned in BTC summary as top secondary income performer.',
      },
    },
  },
  {
    id: 'big_lizard',
    name: 'Big Lizard (ATM Straddle + Wing)',
    shortName: 'Big Lizard',
    category: 'income',
    riskProfile: 'capped_one_side',
    regime: 'high_iv',
    legs: [
      { side: 'short', type: 'put', qty: 1, delta: 0.5, moneynessPct: 0, expiryRole: 'front', label: 'Short ATM Put' },
      { side: 'short', type: 'call', qty: 1, delta: 0.5, moneynessPct: 0, expiryRole: 'front', label: 'Short ATM Call' },
      { side: 'long', type: 'call', qty: 1, delta: 0.18, moneynessPct: 0.04, expiryRole: 'front', label: 'Long OTM Call' },
    ],
    defaultExpiries: [1, 3, 7, 14],
    liveOnDelta: { BTC: true, XAUT: true, ETH: true },
    preferredAsset: 'BTC',
    preferredExpiry: 3,
    famousOrigin: 'tastylive / SPX High-Credit Variation',
    summary: 'Replaces the Jade Lizard short strangle with a short ATM straddle plus a protective OTM call for maximum credit.',
    whenToUse: 'Elevated ATM IV when you expect spot to hold steady or drift slightly higher without upside risk.',
    riskNotes: 'Large undefined downside exposure; requires disciplined stop-loss management.',
  },
  {
    id: 'broken_wing_butterfly',
    name: 'Broken Wing Butterfly (Put BWB)',
    shortName: 'Put BWB',
    category: 'neutral',
    riskProfile: 'defined',
    regime: 'high_iv',
    legs: [
      { side: 'long', type: 'put', qty: 1, delta: 0.35, moneynessPct: -0.015, expiryRole: 'front', label: 'Long 1× Upper Put' },
      { side: 'short', type: 'put', qty: 2, delta: 0.22, moneynessPct: -0.035, expiryRole: 'front', label: 'Short 2× Body Put' },
      { side: 'long', type: 'put', qty: 1, delta: 0.08, moneynessPct: -0.075, expiryRole: 'front', label: 'Long 1× Wide Put' },
    ],
    defaultExpiries: [3, 7, 14, 30],
    liveOnDelta: { BTC: true, XAUT: false, ETH: true },
    preferredAsset: 'BTC',
    preferredExpiry: 7,
    famousOrigin: 'SPX Institutional Income Desks',
    summary: 'Asymmetric butterfly with a wider lower wing so it can enter for a net credit — zero upside risk with a profitable pin zone.',
    whenToUse: 'Neutral-to-bullish high-IV markets where you want a cheap or credit-funded upside cushion.',
    riskNotes: 'Wider lower wing creates elevated downside risk compared to a standard butterfly.',
  },
  {
    id: 'batman_double_ratio',
    name: 'Batman (Double Ratio Spread)',
    shortName: 'Batman',
    category: 'neutral',
    riskProfile: 'undefined',
    regime: 'range',
    legs: [
      { side: 'long', type: 'put', qty: 1, delta: 0.3, moneynessPct: -0.02, expiryRole: 'front', label: 'Long 1× Put' },
      { side: 'short', type: 'put', qty: 2, delta: 0.16, moneynessPct: -0.045, expiryRole: 'front', label: 'Short 2× Put' },
      { side: 'long', type: 'call', qty: 1, delta: 0.3, moneynessPct: 0.02, expiryRole: 'front', label: 'Long 1× Call' },
      { side: 'short', type: 'call', qty: 2, delta: 0.16, moneynessPct: 0.045, expiryRole: 'front', label: 'Short 2× Call' },
    ],
    defaultExpiries: [7, 14, 30],
    liveOnDelta: { BTC: true, XAUT: false, ETH: true },
    preferredAsset: 'BTC',
    preferredExpiry: 7,
    famousOrigin: 'Indian NIFTY / Index Options Trading Community',
    summary: 'Combines a put ratio spread and call ratio spread to form two profit peaks flanking the current price (Batman silhouette).',
    whenToUse: 'Range-bound chop with elevated wing IV and low expected breakout probability.',
    riskNotes: 'Extra short leg on each side produces unlimited risk beyond the outer breakevens.',
  },
  {
    id: 'zebra',
    name: 'ZEBRA (Zero Extrinsic Back Ratio)',
    shortName: 'ZEBRA',
    category: 'directional',
    riskProfile: 'defined',
    regime: 'trending',
    legs: [
      { side: 'long', type: 'call', qty: 2, delta: 0.7, moneynessPct: -0.025, expiryRole: 'front', label: 'Long 2× 70Δ Call' },
      { side: 'short', type: 'call', qty: 1, delta: 0.45, moneynessPct: 0.005, expiryRole: 'front', label: 'Short 1× ATM Call' },
    ],
    defaultExpiries: [7, 14, 30],
    liveOnDelta: { BTC: true, XAUT: false, ETH: true },
    preferredAsset: 'BTC',
    preferredExpiry: 14,
    famousOrigin: 'tastylive Capital-Efficient Stock Replacement',
    summary: 'Buys 2 ITM calls and sells 1 ATM call so extrinsic value offsets, mimicking ~100Δ long exposure with capped downside.',
    whenToUse: 'Strong bullish trends when you want perp-like delta with minimal theta drag and no liquidation wick.',
    riskNotes: 'Costs substantial debit up front; loses value quickly if spot reverses below the ITM strikes.',
  },
  {
    id: 'risk_reversal',
    name: 'Risk Reversal (Skew Trade)',
    shortName: 'Risk Reversal',
    category: 'directional',
    riskProfile: 'undefined',
    regime: 'trending',
    legs: [
      { side: 'short', type: 'put', qty: 1, delta: 0.25, moneynessPct: -0.035, expiryRole: 'front', label: 'Short 25Δ Put' },
      { side: 'long', type: 'call', qty: 1, delta: 0.25, moneynessPct: 0.035, expiryRole: 'front', label: 'Long 25Δ Call' },
    ],
    defaultExpiries: [7, 14, 30],
    liveOnDelta: { BTC: true, XAUT: true, ETH: true },
    preferredAsset: 'BTC',
    preferredExpiry: 7,
    famousOrigin: 'FX & Crypto Institutional Skew Desks',
    summary: 'Sells an OTM put to finance buying an OTM call, capturing upside convexity and negative put-call skew cheaply.',
    whenToUse: 'High-conviction bullish breakouts when put skew trades rich relative to calls.',
    riskNotes: 'Carries full downside exposure below the short put strike like leveraged long exposure.',
  },

  // ── VOLATILITY / BREAKOUT / RATIO BACKSPREADS ─────────────────────────────
  {
    id: 'long_straddle',
    name: 'Long Straddle (ATM Breakout)',
    shortName: 'Long Straddle',
    category: 'volatility',
    riskProfile: 'defined',
    regime: 'low_iv',
    legs: [
      { side: 'long', type: 'put', qty: 1, delta: 0.5, moneynessPct: 0, expiryRole: 'front', label: 'Long ATM Put' },
      { side: 'long', type: 'call', qty: 1, delta: 0.5, moneynessPct: 0, expiryRole: 'front', label: 'Long ATM Call' },
    ],
    defaultExpiries: [1, 3, 7, 14],
    liveOnDelta: { BTC: true, XAUT: true, ETH: true },
    preferredAsset: 'BTC',
    preferredExpiry: 7,
    famousOrigin: 'Classic Event / Volatility Expansion Trade',
    summary: 'Buys both ATM call and ATM put to profit from explosive moves in either direction or surging implied volatility.',
    whenToUse: 'Compressed IV (IV/RV < 0.90) ahead of macro catalysts (CPI, FOMC, halving, ETF flows).',
    riskNotes: 'Suffers rapid theta decay if spot chops near ATM; max loss is total premium paid.',
  },
  {
    id: 'long_strangle',
    name: 'Long Strangle (OTM Gamma Play)',
    shortName: 'Long Strangle',
    category: 'volatility',
    riskProfile: 'defined',
    regime: 'low_iv',
    legs: [
      { side: 'long', type: 'put', qty: 1, delta: 0.25, moneynessPct: -0.035, expiryRole: 'front', label: 'Long 25Δ Put' },
      { side: 'long', type: 'call', qty: 1, delta: 0.25, moneynessPct: 0.035, expiryRole: 'front', label: 'Long 25Δ Call' },
    ],
    defaultExpiries: [1, 3, 7, 14],
    liveOnDelta: { BTC: true, XAUT: true, ETH: true },
    preferredAsset: 'BTC',
    preferredExpiry: 7,
    famousOrigin: 'Classic Tail-Risk & Breakout Convexity',
    summary: 'Lower-cost alternative to the long straddle that buys OTM puts and calls for asymmetric breakout payoffs.',
    whenToUse: 'Multi-week low-volatility squeezes before large directional expansions.',
    riskNotes: 'Requires a larger spot move to break even than a straddle; wide wing spreads hurt entry.',
  },
  {
    id: 'reverse_iron_condor',
    name: 'Reverse Iron Condor (Long Vol Wings)',
    shortName: 'Rev. Condor',
    category: 'volatility',
    riskProfile: 'defined',
    regime: 'low_iv',
    legs: [
      { side: 'short', type: 'put', qty: 1, delta: 0.08, moneynessPct: -0.065, expiryRole: 'front', label: 'Short 8Δ Put' },
      { side: 'long', type: 'put', qty: 1, delta: 0.2, moneynessPct: -0.03, expiryRole: 'front', label: 'Long 20Δ Put' },
      { side: 'long', type: 'call', qty: 1, delta: 0.2, moneynessPct: 0.03, expiryRole: 'front', label: 'Long 20Δ Call' },
      { side: 'short', type: 'call', qty: 1, delta: 0.08, moneynessPct: 0.065, expiryRole: 'front', label: 'Short 8Δ Call' },
    ],
    defaultExpiries: [3, 7, 14],
    liveOnDelta: { BTC: true, XAUT: false, ETH: true },
    preferredAsset: 'BTC',
    preferredExpiry: 7,
    famousOrigin: 'Defined-Cost Breakout Debit Structure',
    summary: 'Inverts the Iron Condor to bet on a clean breakout out of a tight range while capping premium outlay with short outer wings.',
    whenToUse: 'Coiled Bollinger Band squeezes with low IV rank and clear catalyst timing.',
    riskNotes: '4-leg fee drag adds up on short expiries; profits are capped at the outer wings.',
  },
  {
    id: 'gamma_scalping',
    name: 'Gamma Scalping (Long Straddle + Δ Hedge)',
    shortName: 'Gamma Scalp',
    category: 'volatility',
    riskProfile: 'defined',
    regime: 'low_iv',
    legs: [
      { side: 'long', type: 'put', qty: 1, delta: 0.5, moneynessPct: 0, expiryRole: 'front', label: 'Long ATM Put' },
      { side: 'long', type: 'call', qty: 1, delta: 0.5, moneynessPct: 0, expiryRole: 'front', label: 'Long ATM Call' },
      { side: 'short', type: 'perp', qty: 1, moneynessPct: 0, label: 'Hourly Δ Hedge' },
    ],
    defaultExpiries: [3, 7, 14],
    liveOnDelta: { BTC: true, XAUT: true, ETH: true },
    preferredAsset: 'BTC',
    preferredExpiry: 7,
    famousOrigin: 'Market-Maker Long Gamma Replication (Euan Sinclair / Natenberg)',
    summary: 'Buys ATM gamma and systematically hedges delta as spot oscillates — buying dips and selling rips to out-earn theta decay.',
    whenToUse: 'When realized intraday volatility exceeds implied volatility (RV > IV).',
    riskNotes: 'Loses steadily to theta when IV > RV; perp hedge commissions can eat realized gamma.',
  },
  {
    id: 'ratio_call_backspread',
    name: 'Ratio Call Backspread (1×2)',
    shortName: 'Call Backspread',
    category: 'volatility',
    riskProfile: 'defined',
    regime: 'low_iv',
    legs: [
      { side: 'short', type: 'call', qty: 1, delta: 0.45, moneynessPct: 0.005, expiryRole: 'front', label: 'Short 1× ATM Call' },
      { side: 'long', type: 'call', qty: 2, delta: 0.25, moneynessPct: 0.035, expiryRole: 'front', label: 'Long 2× OTM Call' },
    ],
    defaultExpiries: [7, 14, 30],
    liveOnDelta: { BTC: true, XAUT: false, ETH: true },
    preferredAsset: 'BTC',
    preferredExpiry: 14,
    famousOrigin: 'Bullish Crash-Up / Momentum Convexity',
    summary: 'Sells 1 near-ATM call to fund 2 OTM calls — uncapped upside profit on violent rallies with limited downside if flat.',
    whenToUse: 'Low-IV consolidation ahead of bullish breakout triggers.',
    riskNotes: 'Dead-zone max loss sits right at the long call strike on expiry.',
  },
  {
    id: 'ratio_put_backspread',
    name: 'Ratio Put Backspread (1×2)',
    shortName: 'Put Backspread',
    category: 'volatility',
    riskProfile: 'defined',
    regime: 'low_iv',
    legs: [
      { side: 'short', type: 'put', qty: 1, delta: 0.45, moneynessPct: -0.005, expiryRole: 'front', label: 'Short 1× ATM Put' },
      { side: 'long', type: 'put', qty: 2, delta: 0.25, moneynessPct: -0.035, expiryRole: 'front', label: 'Long 2× OTM Put' },
    ],
    defaultExpiries: [7, 14, 30],
    liveOnDelta: { BTC: true, XAUT: false, ETH: true },
    preferredAsset: 'BTC',
    preferredExpiry: 14,
    famousOrigin: 'Crisis Alpha / Crash-Protection Ratio',
    summary: 'Sells 1 ATM put to buy 2 OTM puts, delivering convex windfall profits during sharp liquidation cascades.',
    whenToUse: 'Complacent bull markets when put skew is cheap relative to macro tail risks.',
    riskNotes: 'Dead-zone max loss occurs if spot drifts moderately to the long put strike and pins.',
  },

  // ── TIME / DIAGONAL SPREADS ───────────────────────────────────────────────
  {
    id: 'calendar_spread',
    name: 'Calendar Spread (Time Decay)',
    shortName: 'Calendar',
    category: 'neutral',
    riskProfile: 'defined',
    regime: 'low_iv',
    legs: [
      { side: 'short', type: 'call', qty: 1, delta: 0.5, moneynessPct: 0, expiryRole: 'front', label: 'Short Front ATM Call' },
      { side: 'long', type: 'call', qty: 1, delta: 0.5, moneynessPct: 0, expiryRole: 'back', label: 'Long Back ATM Call' },
    ],
    defaultExpiries: [3, 7, 14],
    liveOnDelta: { BTC: true, XAUT: false, ETH: true },
    preferredAsset: 'BTC',
    preferredExpiry: 7,
    famousOrigin: 'Term-Structure Vega & Theta Harvesting',
    summary: 'Sells a near-term ATM option and buys a longer-dated ATM option at the same strike to capture faster front-end theta decay.',
    whenToUse: 'Flat term structure with low back-month IV and range-bound spot expectations.',
    riskNotes: 'Requires multi-expiry liquidity (BTC has 8 live expiries; XAUT only has 1DTE/2DTE).',
  },
  {
    id: 'double_diagonal',
    name: 'Double Diagonal Spread',
    shortName: 'Dbl Diagonal',
    category: 'neutral',
    riskProfile: 'defined',
    regime: 'low_iv',
    legs: [
      { side: 'short', type: 'put', qty: 1, delta: 0.22, moneynessPct: -0.03, expiryRole: 'front', label: 'Short Front Put' },
      { side: 'long', type: 'put', qty: 1, delta: 0.12, moneynessPct: -0.055, expiryRole: 'back', label: 'Long Back Put' },
      { side: 'short', type: 'call', qty: 1, delta: 0.22, moneynessPct: 0.03, expiryRole: 'front', label: 'Short Front Call' },
      { side: 'long', type: 'call', qty: 1, delta: 0.12, moneynessPct: 0.055, expiryRole: 'back', label: 'Long Back Call' },
    ],
    defaultExpiries: [3, 7, 14],
    liveOnDelta: { BTC: true, XAUT: false, ETH: true },
    preferredAsset: 'BTC',
    preferredExpiry: 7,
    famousOrigin: 'Retail & Hedge-Fund Term-Structure Income',
    summary: 'Combines an OTM put diagonal and call diagonal so front short legs decay faster while back wings hold positive vega.',
    whenToUse: 'Gentle range-bound markets where you expect a slight rise in longer-dated IV.',
    riskNotes: 'Higher commission load (4 legs across 2 expiries); sensitive to sharp trend shifts.',
  },
  {
    id: 'pmcc',
    name: "Poor Man's Covered Call (PMCC)",
    shortName: 'PMCC',
    category: 'directional',
    riskProfile: 'defined',
    regime: 'trending',
    legs: [
      { side: 'long', type: 'call', qty: 1, delta: 0.8, moneynessPct: -0.06, expiryRole: 'back', label: 'Long Back 80Δ Call' },
      { side: 'short', type: 'call', qty: 1, delta: 0.25, moneynessPct: 0.04, expiryRole: 'front', label: 'Short Front 25Δ Call' },
    ],
    defaultExpiries: [7, 14, 30],
    liveOnDelta: { BTC: true, XAUT: false, ETH: true },
    preferredAsset: 'BTC',
    preferredExpiry: 7,
    famousOrigin: 'Long Diagonal Debit Spread / LEAPS Income',
    summary: 'Replaces spot holding with a deep-ITM long-dated call and sells short-dated OTM calls against it for rolling income.',
    whenToUse: 'Steady bullish trend with lower capital lockup than spot or unhedged perpetuals.',
    riskNotes: 'Sharp rallies can push the short call ITM faster than the long call gains delta.',
  },

  // ── HEDGE / OVERLAY / WHEEL ───────────────────────────────────────────────
  {
    id: 'wheel',
    name: 'The Wheel (Short Put → Covered Call)',
    shortName: 'The Wheel',
    category: 'hedge',
    riskProfile: 'undefined',
    regime: 'high_iv',
    legs: [
      { side: 'short', type: 'put', qty: 1, delta: 0.25, moneynessPct: -0.03, expiryRole: 'front', label: 'Cycle A: Short Put' },
      { side: 'short', type: 'call', qty: 1, delta: 0.25, moneynessPct: 0.03, expiryRole: 'front', label: 'Cycle B: Covered Call' },
    ],
    defaultExpiries: [1, 3, 7, 14],
    liveOnDelta: { BTC: true, XAUT: true, ETH: true },
    preferredAsset: 'BTC',
    preferredExpiry: 7,
    famousOrigin: 'Classic Cash-Flow Stock Acquisition Cycle (OIC)',
    summary: 'Systematically sells cash-secured puts until assigned, switches to covered calls until called away, and repeats.',
    whenToUse: 'Assets you are willing to accumulate on dips during sideways-to-bullish regimes.',
    riskNotes: 'Substantial mark-to-market drawdown during prolonged crypto bear markets.',
  },
  {
    id: 'protective_collar',
    name: 'Protective Collar (Perp + Put − Call)',
    shortName: 'Collar',
    category: 'hedge',
    riskProfile: 'defined',
    regime: 'any',
    legs: [
      { side: 'long', type: 'perp', qty: 1, moneynessPct: 0, label: 'Long Underlying' },
      { side: 'long', type: 'put', qty: 1, delta: 0.2, moneynessPct: -0.04, expiryRole: 'front', label: 'Long 20Δ Put Floor' },
      { side: 'short', type: 'call', qty: 1, delta: 0.2, moneynessPct: 0.04, expiryRole: 'front', label: 'Short 20Δ Call Cap' },
    ],
    defaultExpiries: [7, 14, 30],
    liveOnDelta: { BTC: true, XAUT: true, ETH: true },
    preferredAsset: 'BTC',
    preferredExpiry: 7,
    famousOrigin: 'Corporate Treasury & Sovereign Gold Hedging',
    summary: 'Protects a long core position with an OTM put floor funded by selling an OTM call cap — zero-cost band hedging.',
    whenToUse: 'Preserving unrealized gains during uncertain macro windows without liquidating core holdings.',
    riskNotes: 'Caps upside during explosive bull runs; perp funding applies to the underlying leg.',
  },

  // ── PERPETUAL / BENCHMARK ─────────────────────────────────────────────────
  {
    id: 'vol_target_trend_perp',
    name: 'Vol-Targeted Trend Perp (SMA10/30 L/S)',
    shortName: 'VolTrend Perp',
    category: 'perp',
    riskProfile: 'undefined',
    regime: 'trending',
    legs: [
      { side: 'long', type: 'perp', qty: 1, moneynessPct: 0, label: 'Dynamic L/S Perp (15% VT)' },
    ],
    defaultExpiries: [1, 7, 30],
    liveOnDelta: { BTC: true, XAUT: true, ETH: true },
    preferredAsset: 'XAUT',
    preferredExpiry: 1,
    phase1Winner: true,
    badge: 'Phase 1 XAUT Perp #1',
    famousOrigin: 'CTA Managed Futures / Trend Following',
    summary: 'Goes long/short based on SMA10 vs SMA30 trend crossover, volatility-scaled to a 15% annualized target (max 1.5× leverage).',
    whenToUse: 'Best live XAUT directional sleeve on Delta India — generates crisis alpha in both bull and bear regimes.',
    riskNotes: 'Whipsaws during choppy sideways markets; long perp funding drag applies (~3%/yr modeled on XAUT).',
    phase1Benchmark: {
      XAUT: {
        expiry: 'PERP',
        liveToday: true,
        netReturnPct: 125.8,
        annualizedReturnPct: 32.16,
        maxDrawdownPct: -12.6,
        sharpe: 1.71,
        calmar: 2.55,
        profitFactor: 3.82,
        winRatePct: 40.0,
        oosReturnPct: 26.16,
        feesUsd: 466,
        note: '3Y Supp shown. Delta 259d bear market: +20.58% net, -5.85% MDD, Sharpe 1.90, OOS +9.68%.',
      },
    },
  },
  {
    id: 'buy_and_hold',
    name: 'Buy & Hold Benchmark (0.5× Spot Proxy)',
    shortName: 'Buy & Hold',
    category: 'perp',
    riskProfile: 'undefined',
    regime: 'any',
    legs: [
      { side: 'long', type: 'perp', qty: 1, moneynessPct: 0, label: 'Passive 0.5× Long' },
    ],
    defaultExpiries: [1, 7, 30],
    liveOnDelta: { BTC: true, XAUT: true, ETH: true },
    preferredAsset: 'BTC',
    preferredExpiry: 7,
    famousOrigin: 'Passive Market Benchmark',
    summary: 'Static passive long exposure used to benchmark every active options and trend strategy on risk-adjusted return.',
    whenToUse: 'Reference baseline only — compare Net Return, Max DD, and Sharpe against passive holding.',
    riskNotes: 'Full unhedged drawdown during bear markets (-44.88% BTC Phase 1).',
    phase1Benchmark: {
      BTC: {
        expiry: 'PERP',
        liveToday: true,
        netReturnPct: -9.05,
        maxDrawdownPct: -44.88,
        sharpe: 0.52,
        calmar: -0.07,
        oosReturnPct: -34.16,
        feesUsd: 2.94,
      },
      XAUT: {
        expiry: 'PERP',
        liveToday: true,
        netReturnPct: -22.85,
        maxDrawdownPct: -25.34,
        sharpe: -1.61,
        oosReturnPct: -15.1,
        note: 'Delta 259d bear market. 3Y Supp: +60.22%, -38.09% MDD, Sharpe 0.84.',
      },
    },
  },
];

export const STRATEGY_BY_ID: Record<StrategyId, StrategyCatalogItem> = OPTIONS_STRATEGY_CATALOG.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<StrategyId, StrategyCatalogItem>,
);

export const ALL_STRATEGY_IDS: StrategyId[] = OPTIONS_STRATEGY_CATALOG.map((s) => s.id);
