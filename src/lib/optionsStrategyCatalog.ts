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
  /** 2–3 crisp plain-English sentences: what it is, Greek driver, and BTC/XAUT edge */
  fullDescription: string;
  /** Exact entry trigger, strike/delta/DTE selection, and sizing cue */
  entryRule: string;
  /** 3–4 step-by-step bullets: Setup → Dynamics → Management → Exit */
  howItWorks: string[];
  /** Specific Take Profit rule (e.g. % of credit, R:R, or OTM expiry hold) */
  takeProfitRule: string;
  /** Specific Stop Loss rule (e.g. 2× credit, invalidation, or delta exit) */
  stopLossRule: string;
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
  | 'buy_and_hold'
  | 'long_call_butterfly'
  | 'long_put_butterfly'
  | 'call_christmas_tree'
  | 'put_christmas_tree'
  | 'strap_vol_bull'
  | 'strip_vol_bear'
  | 'short_guts'
  | 'synthetic_long';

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
 * 35 well-defined options & perp strategies combining all Phase 1 verified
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
    fullDescription: 'The Delta-Hedged Short Strangle is the premier institutional variance-harvesting engine on Delta Exchange India. By selling 20Δ OTM puts and calls and continuously neutralizing net delta with the perpetual future, it isolates pure implied-minus-realized volatility (VRP) while stripping out directional market drift.',
    entryRule: 'Enter on liquid BTC 3DTE (12:00Z) or XAUT 1DTE (16:00Z) when IV/RV30 > 1.10. Sell 20Δ put + 20Δ call with contract notional ≤ 0.30× equity and enable automated perp delta-hedging when |net Δ| exceeds 0.15× qty.',
    howItWorks: [
      'Setup: Sell equal lots of 20Δ put and 20Δ call; record initial credit and keep perp hedge flat at entry.',
      'Time decay & hedging: As spot oscillates inside the strikes, theta decays both legs; if spot trends, buy/sell perp increments to flatten delta.',
      'Management: Pause new entries when IV/RV compresses below 1.00 or ahead of scheduled FOMC/CPI spikes.',
      'Exit: Close early at 60%–75% of credit or let OTM legs expire worthless at settlement for $0.00 Delta India settlement fee.',
    ],
    takeProfitRule: 'Close at 60%–75% of net credit received (or hold OTM legs into expiry for $0 settlement fee and flatten the perp hedge).',
    stopLossRule: 'Exit the entire package if realized + MTM loss hits 1.5×–2.0× initial credit, or if a flash-crash pushes IV > 1.6× entry IV.',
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
    fullDescription: 'A systematic, rules-based theta income strategy popularized by retail options desks that sells 15Δ OTM puts and calls without active perp delta-hedging. Its edge comes from elevated crypto/gold implied volatility overpricing normal daily ranges while a strict 2× credit stop-loss prevents runaway losses.',
    entryRule: 'Sell 15Δ put + 15Δ call on BTC 1DTE–3DTE (12:00Z) or XAUT 1DTE (16:00Z) when IV/RV > 1.05. Size total short notional ≤ 0.30× capital so a stopped-out cycle costs ≤ 2%–3% of equity.',
    howItWorks: [
      'Setup: Sell 15Δ OTM put and 15Δ OTM call simultaneously, collecting net credit capped by Delta India’s 3.5% premium fee cap.',
      'Decay phase: Spot stays inside the ~1.0–1.5σ expected move and rapid short-dated theta erodes both options toward zero.',
      'Management: Monitor mark price continuously (hourly checks minimum); do not widen strikes after entry.',
      'Exit: Take profits at 50%–70% of credit, let OTM contracts expire worthless ($0 fee), or buy back the tested side on a 2× credit stop.',
    ],
    takeProfitRule: 'Buy back at 50%–70% of initial credit received, or hold clearly OTM contracts to expiry for $0.00 settlement fee.',
    stopLossRule: 'Hard stop when combined mark-to-market loss reaches 2× initial credit received (1× net loss beyond credit) or short strike delta hits 45Δ.',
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
    fullDescription: 'The Iron Condor is the gold standard defined-risk range strategy: it pairs a short 15Δ strangle with protective long 7Δ wings on both sides. Your maximum loss is strictly capped from entry, eliminating naked liquidation risk during crypto flash crashes while harvesting theta and positive gamma pinning.',
    entryRule: 'Enter on BTC 7DTE–14DTE (avoid 1DTE fee churn) during range-bound or positive-gamma regimes. Sell 15Δ put & call, buy 7Δ put & call wings, and risk ≤ 3%–5% of account equity per cycle.',
    howItWorks: [
      'Setup: Open all 4 legs as a net credit; confirm credit is at least 18%–25% of wing width after Delta India fees (incl. 18% GST).',
      'Range decay: Both short strikes lose extrinsic value fastest when spot stays between the short put and short call.',
      'Management: Keep trades small and let the protective wings eliminate panic margin spikes; optionally cut only on the 2× credit SL.',
      'Exit: Close at 50% of max credit to free margin early, or let all 4 OTM legs expire worthless for $0 settlement fee.',
    ],
    takeProfitRule: 'Close entire condor at 50%–65% of max credit received (or hold all 4 OTM legs to expiry for $0 settlement fee).',
    stopLossRule: 'Close when spread mark loss hits 2× initial credit received (or automatically cap loss at wing width − credit received).',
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
    fullDescription: 'An upgraded Iron Condor that only deploys capital when statistical market conditions favor sellers—specifically elevated IV relative to realized volatility and muted trend efficiency. By stepping aside during low-IV breakouts, it achieved the lowest defined-risk drawdown (-3.28%) in our Phase 1 BTC study.',
    entryRule: 'Deploy 15Δ/7Δ Iron Condor on BTC 7DTE–14DTE ONLY when IV/RV30 > 1.05 and ADX/trend-strength filter signals range-bound conditions. Risk 2%–4% max loss per trade.',
    howItWorks: [
      'Setup: Check volatility regime gate first; if IV is cheap or momentum is strong, stay in cash.',
      'Active cycle: Once triggered, sell 15Δ strangle with 7Δ protective wings for a net credit and let theta work.',
      'Management: Because you skip trending chop, fewer adjustments are needed; avoid averaging down.',
      'Exit: Bank profits at 50%–65% of credit or hold OTM legs to expiry ($0 fee) before re-checking the regime gate.',
    ],
    takeProfitRule: 'Take profit at 50%–65% of credit received, or let OTM options expire worthless at 12:00Z settlement ($0 fee).',
    stopLossRule: 'Close if mark loss reaches 1.75×–2.0× credit received, or if the underlying closes cleanly beyond either short strike.',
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
    fullDescription: 'The Iron Butterfly sells the ATM call and put at the exact same strike for maximum extrinsic premium, then caps both sides with symmetric OTM wings. On Delta Exchange India, it is the #1 live XAUT options strategy because ATM spreads (~3.4%) are 3×–5× tighter than far-OTM wing spreads.',
    entryRule: 'Enter at ATM strike on XAUT 1DTE (16:00Z) or BTC 1DTE–3DTE (12:00Z) when spot sits near Max Pain or inside a tight range. Buy wings ~15Δ (±2%–3% on XAUT) with max risk 2%–5% of equity.',
    howItWorks: [
      'Setup: Sell ATM call + ATM put and buy equal-distance OTM call + put wings to lock in maximum risk and a large net credit.',
      'Theta peak: ATM options carry maximum time decay and vega; any spot pinning near the short strike accelerates profit.',
      'Management: Evaluate mark-to-market loss closely on breakout candles because ATM gamma ramps sharply near expiry.',
      'Exit: Close quickly at 25%–45% of max credit (flies rarely need to pin exact ATM) or hold into settlement if spot stays centered.',
    ],
    takeProfitRule: 'Close at 25%–45% of max credit received (higher hit rate than waiting for exact ATM pin at expiry).',
    stopLossRule: 'Exit if unrealized loss hits 35%–50% of max risk (wing width − credit) or spot breaches the wing breakeven.',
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
    fullDescription: 'Instead of betting blindly on both sides staying flat, the Regime-Filtered Credit Spread aligns a single defined-risk vertical credit spread with the active trend direction—selling bull puts in uptrends and bear calls in downtrends only when short-term IV is favorable.',
    entryRule: 'Confirm trend (e.g. spot vs SMA20) and IV/RV > 1.00. Sell a 20Δ credit spread on the trend side with an 8Δ protective wing on BTC 3DTE–7DTE (or XAUT 7DTE once listed). Risk 2%–4% per trade.',
    howItWorks: [
      'Setup: In uptrends, sell 20Δ put + buy 8Δ put; in downtrends, sell 20Δ call + buy 8Δ call.',
      'Edge: Both directional drift and theta work in your favor simultaneously, requiring only 2 legs instead of 4 (half the fees).',
      'Management: Skip counter-trend entries and hold steady while price respects the trend moving average.',
      'Exit: Close at 50%–65% of credit or let both OTM legs expire worthless for $0 settlement fee.',
    ],
    takeProfitRule: 'Close at 50%–65% of credit received, or hold both legs OTM to expiry ($0.00 Delta India settlement fee).',
    stopLossRule: 'Close when spread mark loss hits 2× credit received or if price closes cleanly on the wrong side of the trend filter.',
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
    fullDescription: 'A classic defined-risk bullish income spread that sells a higher-strike OTM put and buys a lower-strike OTM put for protection. It profits if the underlying rises, trades sideways, or even dips slightly—as long as spot finishes above the short put strike.',
    entryRule: 'Enter on BTC/XAUT 3DTE–14DTE above strong put walls or rising support. Sell 25Δ put, buy 10Δ put wing; target net credit ≥ 25%–33% of wing width after fees and GST.',
    howItWorks: [
      'Setup: Sell 25Δ put and buy 10Δ put at the same expiry to define max loss and reduce margin requirement.',
      'Profit engine: Positive theta decays the short put faster than the long wing, while bullish delta boosts value on bounces.',
      'Management: Avoid adding size if spot slices through the put wall; let the long 10Δ put cap tail damage.',
      'Exit: Close early at 50% of max credit or hold both puts OTM to expiry for $0 settlement fee.',
    ],
    takeProfitRule: 'Close at 50%–65% of credit received (or hold both puts OTM to expiry for $0 settlement fee).',
    stopLossRule: 'Close if mark loss hits 2× credit received or if spot breaks decisively below the short put strike.',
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
    fullDescription: 'The bearish mirror of the bull put spread: it sells an OTM call below resistance (or a Call Wall) and buys a further-OTM call wing to strictly cap upside risk. Ideal for harvesting premium in downtrends, distribution ranges, or fading overextended rallies.',
    entryRule: 'Enter on BTC/XAUT 3DTE–14DTE near resistance or negative-gamma call walls when call IV is elevated. Sell 25Δ call and buy 10Δ call; target credit ≥ 25% of wing width.',
    howItWorks: [
      'Setup: Sell 25Δ call + buy 10Δ call for a net credit with strictly bounded upside risk.',
      'Profit engine: Time decay and falling/sideways prices erode the short call faster than the protective upper wing.',
      'Management: Never remove the long call wing during a short squeeze; size risk at 2%–4% of capital.',
      'Exit: Close at 50% of max credit or let both calls expire worthless at settlement ($0 fee).',
    ],
    takeProfitRule: 'Close at 50%–65% of credit received, or hold both calls OTM to expiry for $0 settlement fee.',
    stopLossRule: 'Close if spread mark loss hits 2× credit received or on a high-volume breakout above the short call strike.',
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
    fullDescription: 'Popularized by tastylive, the Jade Lizard combines a naked short put with a bear call credit spread in a way that collects total credit greater than or equal to the call spread width. That gives you literally zero upside loss risk—making it uniquely suited to crypto short-squeezes.',
    entryRule: 'Enter in high-IV neutral-to-bullish regimes (BTC 1DTE–7DTE, XAUT 1DTE). Sell 22Δ put, sell 22Δ call, and buy 10Δ call; verify total credit ≥ call spread width.',
    howItWorks: [
      'Setup: Open the short put and bear call spread together; confirm net credit covers the entire call wing width.',
      'Upside immunity: If BTC squeezes violently upward, the call spread loses width but total credit keeps PnL ≥ $0.',
      'Downside risk: If spot drops sharply, the naked short put takes mark-to-market losses just like a cash-secured put.',
      'Exit: Close all 3 legs at 50% of initial credit or cut immediately if the downside put breaks your risk stop.',
    ],
    takeProfitRule: 'Close all 3 legs at 50%–60% of total credit received (or keep credit if spot rallies well above the call spread).',
    stopLossRule: 'Close the trade if downside mark loss hits 2× initial credit received, since the put side carries undefined risk.',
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
    fullDescription: 'The Big Lizard supercharges the Jade Lizard by replacing the OTM short strangle with a short ATM straddle while still capping upside risk via a long OTM call wing. It collects massive upfront credit for aggressive theta decay when you expect spot to hold steady or grind higher.',
    entryRule: 'Enter when ATM IV is elevated on BTC 1DTE–7DTE or XAUT 1DTE. Sell ATM put + ATM call and buy a 18Δ OTM call wing; ensure total credit covers most or all of the call wing width.',
    howItWorks: [
      'Setup: Sell the ATM straddle and pair it with an OTM long call so upside blowouts are strictly capped.',
      'Decay phase: Because short legs sit at ATM, theta decay is steep and peaks rapidly near expiry.',
      'Management: Watch downside support closely—the naked ATM put loses ~1× delta on sharp sell-offs.',
      'Exit: Book quick profits at 25%–40% of total credit or exit promptly on a breach of your downside stop.',
    ],
    takeProfitRule: 'Close at 25%–40% of initial credit received (or capture full call-wing-protected profit on mild upside drift).',
    stopLossRule: 'Hard stop at 1.0×–1.5× initial credit received in mark loss (tighter than strangles due to ATM gamma).',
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
    fullDescription: 'A Broken Wing Butterfly (Put BWB) is an asymmetric 1×2×1 butterfly where the lower protective wing is pushed further out than the upper wing. This lets you open the trade for a small net credit or zero debit—removing upside risk completely while creating a high-payout profit tent slightly below spot.',
    entryRule: 'Use on BTC 7DTE–14DTE in neutral-to-bullish high-IV markets. Buy 1× 35Δ put, sell 2× 22Δ puts, and buy 1× 8Δ wide put; target flat-to-credit entry.',
    howItWorks: [
      'Setup: Place the 2× short body just below current spot with a wider lower wing so total credit ≥ $0.',
      'Upside cushion: If spot rips higher, all puts expire worthless and you keep the entry credit risk-free.',
      'Pin zone: If spot pulls back gently to the 22Δ short body at expiry, the butterfly hits its maximum profit peak.',
      'Exit: Close near 50%–70% of max profit if spot drifts into the tent, or stop out before hitting the lower wing max loss.',
    ],
    takeProfitRule: 'Close at 50%–70% of max theoretical profit inside the tent, or keep full entry credit if spot rallies above all puts.',
    stopLossRule: 'Exit if mark loss reaches 1.5×–2.0× the extra wing width risk budget, or if spot slices cleanly below the 22Δ body.',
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
    fullDescription: 'Famous in Indian index options (NIFTY/BANKNIFTY), the Batman (Double Ratio Spread) pairs a 1×2 put ratio spread with a 1×2 call ratio spread. Its expiration payoff features two distinct profit peaks flanking spot—like the Batman silhouette—ideal for calm, range-bound chop.',
    entryRule: 'Deploy on BTC 7DTE–30DTE during low-momentum consolidation with rich wing IV. Buy 1× 30Δ put & call, sell 2× 16Δ put & call; confirm net credit entry and keep notional conservative.',
    howItWorks: [
      'Setup: Enter both ratio spreads symmetrically so you collect a net credit inside the range.',
      'Twin peaks: Moderate moves toward either the 16Δ put or 16Δ call expand profitability toward the twin peaks.',
      'Management: Beware the extra naked short option on each side; never ignore a breakout past either 16Δ strike.',
      'Exit: Close when net profit hits 35%–50% of peak tent value or cut immediately on a wing breakout.',
    ],
    takeProfitRule: 'Close at 35%–50% of max peak profit (or 50%+ of net credit if spot pins tightly in the center).',
    stopLossRule: 'Strict stop if spot crosses past either 2× short strike or mark loss reaches 1.5× net credit received.',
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
    fullDescription: 'ZEBRA (Zero Extrinsic Back Ratio) is a capital-efficient synthetic stock/perp replacement designed to carry ~100Δ directional exposure with almost zero extrinsic value (theta drag). You get strong upside participation with strictly capped downside and zero perp liquidation wick risk.',
    entryRule: 'Enter in strong bullish trends on BTC 7DTE–30DTE. Buy 2× 70Δ ITM calls and sell 1× ATM call so extrinsic value paid ≈ extrinsic value received.',
    howItWorks: [
      'Setup: Buy two deep-ITM calls and finance their extrinsic value by selling one ATM call.',
      'Near-zero theta: Because time value cancels out, the position tracks spot dollar-for-dollar with minimal decay.',
      'No liquidation wick: Unlike leveraged perps, an intraday dip below stop cannot forcibly liquidate you.',
      'Exit: Take profits into target resistance or roll/close when the trend breaks below the lower ITM strike.',
    ],
    takeProfitRule: 'Scale out at 1.5R–2.5R gain on debit paid, or trail behind swing lows / SMA20 while trend persists.',
    stopLossRule: 'Close if net debit loses 35%–50% of value or if spot closes cleanly below the bullish trend structure.',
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
    fullDescription: 'The institutional FX and crypto Skew Trade: it sells an OTM put to fund buying an OTM call of equal delta. When put skew trades expensive relative to calls (typical in crypto), you can enter for near-zero cost and capture explosive upside convexity.',
    entryRule: 'Enter on high-conviction bullish breakouts (BTC 7DTE–30DTE, XAUT 1DTE–2DTE) when 25Δ Put IV − Call IV > 0%. Sell 25Δ put and buy 25Δ call.',
    howItWorks: [
      'Setup: Pair short 25Δ put + long 25Δ call; entry is often a small credit, flat, or tiny debit.',
      'Convexity: As spot rallies, long call delta accelerates toward +1 while the short put decays toward $0.',
      'Risk side: If spot falls sharply, the short put generates leveraged downside losses like a long perp.',
      'Exit: Lock in gains on momentum extensions or cut promptly if key support breaks.',
    ],
    takeProfitRule: 'Close when long call reaches 60Δ–75Δ or hits 2×–3× target move beyond expected range.',
    stopLossRule: 'Hard stop at a structural breakdown below the short put strike (or 3%–5% underlying move against entry).',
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
    fullDescription: 'The pure Long Volatility breakout play: buy both the ATM call and ATM put at the same strike to profit from any large directional move—up or down—or a sharp spike in implied volatility. Your loss is strictly limited to the debit paid.',
    entryRule: 'Enter only when IV is compressed (IV/RV < 0.90) ahead of major catalysts (CPI, FOMC, ETF flows) on BTC 3DTE–14DTE or XAUT 1DTE. Buy ATM call + ATM put; risk ≤ 1%–2% of equity.',
    howItWorks: [
      'Setup: Purchase equal-lot ATM call and ATM put for a known maximum risk (net debit).',
      'Breakout payoff: A sharp move beyond ±breakeven (roughly the combined debit) pushes one leg deep ITM.',
      'Vega kicker: Even before expiry, an IV jump expands the value of both legs.',
      'Exit: Don’t wait for expiry decay—take profits promptly on the impulse spike or cut if the range stays dead.',
    ],
    takeProfitRule: 'Close at +40% to +100% gain on debit paid (or immediately after the catalyst IV/price impulse).',
    stopLossRule: 'Cut at −40% to −50% of debit paid if spot stays pinned near ATM past half the DTE.',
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
    fullDescription: 'A cheaper, higher-convexity cousin of the long straddle that buys OTM puts and calls (typically 25Δ) instead of ATM options. It lowers upfront cash outlay while still delivering asymmetric profits if BTC or XAUT breaks out violently.',
    entryRule: 'Enter during tight multi-week Bollinger Band squeezes with low IV rank on BTC 7DTE–14DTE. Buy 25Δ put + 25Δ call; keep total debit ≤ 1%–2% of equity.',
    howItWorks: [
      'Setup: Buy equal OTM put and call wings for a modest debit compared to an ATM straddle.',
      'Breakout dynamics: Requires a larger move to break even, but gamma accelerates rapidly once a wing is reached.',
      'Time pressure: Both OTM legs decay swiftly in the final 48 hours if spot sleeps inside the range.',
      'Exit: Take profits swiftly on volatility expansion or exit early if no breakout materializes.',
    ],
    takeProfitRule: 'Close at +50% to +120% return on debit paid when either OTM wing approaches ATM.',
    stopLossRule: 'Time-stop or cut at −45% to −55% of debit paid if spot fails to move after 50% of DTE.',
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
    fullDescription: 'Inverts the classic Iron Condor: you buy closer-to-the-money options (20Δ) and sell further-OTM wings (8Δ) to cut the cost of betting on a breakout. You pay a small capped debit and win when spot leaves the middle channel cleanly.',
    entryRule: 'Use on BTC 3DTE–14DTE during coiled volatility squeezes when IV is low. Buy 20Δ put & call, sell 8Δ outer wings; keep debit ≤ 30%–35% of wing width.',
    howItWorks: [
      'Setup: Open the debit condor inside a tight range so outer short wings subsidize your long breakout legs.',
      'Breakout payoff: A clean move to either outer wing generates peak risk-reward without naked theta exposure.',
      'Fee awareness: Avoid 1DTE where 4-leg commissions consume a large fraction of the debit.',
      'Exit: Close when spread reaches 65%–85% of wing width or cut if spot stays stuck dead center.',
    ],
    takeProfitRule: 'Close at 65%–85% of max theoretical wing width profit (or +75%–150% on debit paid).',
    stopLossRule: 'Cut at −50% of debit paid (or max loss strictly capped at the debit paid upfront).',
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
    fullDescription: 'The market-maker’s long-gamma playbook: buy an ATM straddle and continuously delta-hedge with the perpetual future as spot swings back and forth. Every time you buy dips and sell rips to flatten delta, you lock in realized volatility cash flow to out-earn daily theta decay.',
    entryRule: 'Enter ONLY when expected intraday realized volatility exceeds implied volatility (RV > IV) on BTC 3DTE–14DTE or XAUT 1DTE–2DTE. Buy ATM straddle and hedge delta hourly.',
    howItWorks: [
      'Setup: Buy ATM call + ATM put (net delta ≈ 0, maximum positive gamma).',
      'Scalping loop: When spot rallies, delta turns positive so you sell perp; when spot dips, you buy perp back.',
      'P&L equation: Net profit ≈ realized gamma scalp gains minus theta decay minus perp/option fees.',
      'Exit: Unwind both options and perp hedge once realized vol cools below IV or before final-day theta cliff.',
    ],
    takeProfitRule: 'Close when cumulative scalp + option value hits +25% to +60% of initial debit or when RV dips back below IV.',
    stopLossRule: 'Exit if net unrealized + scalp loss reaches −35% to −50% of the initial straddle premium paid.',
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
    fullDescription: 'A bullish crash-up convexity structure that sells 1 near-ATM call to finance buying 2 OTM calls. It captures uncapped upside profits during explosive crypto melt-ups while often entering for a tiny credit or low debit if spot stalls or falls.',
    entryRule: 'Enter on BTC 7DTE–30DTE during low-IV bullish consolidation. Sell 1× 45Δ call, buy 2× 25Δ calls; aim for near-zero debit or small net credit.',
    howItWorks: [
      'Setup: Finance 2 OTM calls with 1 higher-delta short call so total outlay is minimal.',
      'Downside cushion: If spot drops sharply, all calls expire worthless and you keep any entry credit.',
      'Melt-up windfall: Above the upper breakeven, the extra long call delivers +1× uncapped bullish convexity.',
      'Exit: Close on a strong rally spike or avoid letting spot pin right at the long call dead-zone strike.',
    ],
    takeProfitRule: 'Scale out on sharp upside breakout spikes (+100% to +250% on risk budget or when long calls pass 60Δ).',
    stopLossRule: 'Cut if spot drifts slowly toward the long call dead-zone strike past 65% of DTE (max loss = wing width − credit).',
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
    fullDescription: 'The crisis-alpha mirror of the call backspread: sell 1 ATM put to buy 2 OTM puts. It produces massive convex windfalls during sharp liquidation cascades while limiting risk if markets stay flat or continue rallying.',
    entryRule: 'Deploy in complacent low-IV uptrends on BTC 7DTE–30DTE when put skew is cheap. Sell 1× 45Δ put, buy 2× 25Δ puts; aim for flat-to-credit entry.',
    howItWorks: [
      'Setup: Fund 2 protective OTM puts using 1 ATM short put for minimal upfront cost.',
      'Rally immunity: If the bull market keeps rising, all puts expire worthless and you lose little/nothing.',
      'Crash payoff: During a violent liquidation dump, the extra long put accelerates into huge convex gains.',
      'Exit: Monetize profits quickly into panic IV spikes rather than waiting for post-crash mean reversion.',
    ],
    takeProfitRule: 'Monetize into panic liquidation spikes when IV surges or position hits +100% to +300% of max dead-zone risk.',
    stopLossRule: 'Close if spot grinds slowly onto the long put dead-zone strike in calm low-vol drift.',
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
    fullDescription: 'The Calendar Spread sells a near-term ATM option and buys a longer-dated ATM option at the exact same strike. It exploits the fact that front-month options decay far faster than back-month options while staying long vega if implied volatility rises.',
    entryRule: 'Use on BTC (8 live expiries; avoid XAUT until weekly/monthly expiries list) when front IV ≥ back IV and spot is range-bound. Sell 3DTE–7DTE ATM call, buy 14DTE–30DTE ATM call.',
    howItWorks: [
      'Setup: Enter for a net debit with matching strikes across two expiries (positive net theta + positive vega).',
      'Time differential: Near-term theta erodes the short leg rapidly while the back-month leg holds extrinsic value.',
      'Vega boost: Rising longer-dated IV widens the calendar spread in your favor.',
      'Exit: Close before front expiry when profit hits target, or roll the front short leg if spot stays pinned.',
    ],
    takeProfitRule: 'Close at +20% to +40% gain on net debit paid (usually inside the last 48 hours before front expiry).',
    stopLossRule: 'Exit if net debit drops −30% to −40% or if spot moves far past the strike into low-theta territory.',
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
    fullDescription: 'Combines an OTM put diagonal and an OTM call diagonal to create a wider profit zone than a standard calendar spread. Front-month short legs decay rapidly while longer-dated OTM wings protect against tail moves and benefit from rising IV.',
    entryRule: 'Deploy on BTC 7DTE front vs 14DTE–30DTE back expiries when term structure is flat/inverted and spot is chopping. Sell 22Δ front strangle, buy 12Δ back wings.',
    howItWorks: [
      'Setup: Enter both diagonal spreads for a controlled net debit across two expiries.',
      'Dual engine: Captures front-end theta decay while keeping positive back-month vega exposure.',
      'Management: Re-center or exit if a directional trend breaches either short front strike.',
      'Exit: Close all 4 legs ahead of front expiry once profit target is hit to avoid assignment/pin drift.',
    ],
    takeProfitRule: 'Close at +20% to +35% return on net debit paid before the front-month expiration.',
    stopLossRule: 'Exit at −30% to −40% of net debit paid or on a clean breakout past either front 22Δ strike.',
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
    fullDescription: 'Poor Man’s Covered Call (PMCC) is a long diagonal debit spread that substitutes a deep-ITM longer-dated call (~80Δ) for spot holdings and sells short-dated OTM calls (~25Δ) against it. It delivers covered-call style income with dramatically lower capital lockup.',
    entryRule: 'Enter in steady BTC uptrends: buy back-month 80Δ call (14DTE–85DTE) and sell front-month 25Δ call (3DTE–7DTE). Confirm net debit < width between strikes.',
    howItWorks: [
      'Setup: Deep-ITM long call replicates ~0.8× underlying exposure for a fraction of full spot cost.',
      'Income loop: Each front cycle, sell a 25Δ OTM call to harvest theta and steadily lower your net cost basis.',
      'Management: If spot surges past the short call, close both legs for a net profit or roll the short call up and out.',
      'Exit: Unwind the whole spread if the macro uptrend breaks below key support.',
    ],
    takeProfitRule: 'Bank front short calls at 50%–65% credit; close entire PMCC when net gain hits +25%–50% of debit or short call goes ITM.',
    stopLossRule: 'Close entire PMCC if net diagonal value drops −30% to −40% or BTC breaks its primary uptrend support.',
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
    fullDescription: 'The famous two-phase cash-flow cycle popularized by the Options Industry Council (OIC): systematically sell cash-secured OTM puts until assigned (in USD cash-settlement terms, switching to synthetic long + short call), then sell OTM covered calls until called away—repeating endlessly.',
    entryRule: 'Use only on assets you are comfortable holding long-term in sideways-to-bullish regimes (BTC 7DTE, XAUT 1DTE–2DTE). Start by selling a 25Δ OTM put fully backed by cash.',
    howItWorks: [
      'Phase A (Cash): Sell 25Δ OTM puts every cycle; pocket premiums while spot stays above the strike.',
      'Switch trigger: If the put finishes ITM, transition to a long perp/spot position equal to contract size.',
      'Phase B (Covered): Sell 25Δ OTM calls against the long position until a call finishes ITM.',
      'Reset: When called away at profit, flatten the long position and return to Phase A.',
    ],
    takeProfitRule: 'Close short puts/calls at 50%–70% of credit received (or let OTM options expire worthless for $0 fee).',
    stopLossRule: 'Reduce or pause Phase B long exposure on macro bear-regime breakdowns (e.g. spot >10% below SMA50) to limit drawdown.',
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
    fullDescription: 'The classic corporate-treasury and gold-producer hedge: pair a long underlying position with a protective OTM put floor funded by selling an OTM call cap. It creates a low-cost or zero-cost risk band so you sleep soundly through macro shocks without liquidating core exposure.',
    entryRule: 'Apply over an existing BTC or XAUT core long before uncertain macro events (7DTE–30DTE BTC, 1DTE–2DTE XAUT). Buy 20Δ put floor and sell 20Δ call cap.',
    howItWorks: [
      'Setup: Hold 1× long underlying/perp, buy 20Δ put for downside insurance, sell 20Δ call to offset premium.',
      'Downside protection: Below the put strike, gains on the long put offset losses on the core position.',
      'Upside trade-off: Above the call strike, additional gains are capped in exchange for the free hedge.',
      'Exit: Unwind the collar options once macro uncertainty passes or roll to a new band at expiry.',
    ],
    takeProfitRule: 'Roll/close if spot reaches the short call cap (near max band profit), or monetize the protective put on a deep sell-off.',
    stopLossRule: 'Built-in floor! Max downside loss is structurally capped at the 20Δ put strike (minus/plus net collar premium and funding).',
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
    fullDescription: 'A systematic CTA managed-futures trend follower built for Delta Exchange India perpetuals. It flips long/short based on the SMA10 vs SMA30 crossover and dynamically scales leverage to a constant 15% annualized volatility target—generating crisis alpha in both bull and bear regimes.',
    entryRule: 'Trade BTCUSD or XAUTUSD perp on daily closes: go Long when SMA10 > SMA30, Short when SMA10 < SMA30. Size notional = (15% / trailing 20d realized vol), capped at 1.5× equity.',
    howItWorks: [
      'Signal: Evaluate SMA10 vs SMA30 on completed daily candles (zero look-ahead).',
      'Vol targeting: Automatically shrink position size during chaotic crashes and scale up in calm, steady trends.',
      'Low cost: Uses Delta India’s ultra-low perp fees (XAUT 0.01% maker/taker; BTC 0.02%/0.05%) + 18% GST.',
      'Exit: Automatically reverses on the opposite SMA10/SMA30 crossover with no manual guesswork.',
    ],
    takeProfitRule: 'No fixed TP cap—let winners run with the trend and trail risk via volatility scaling until SMA10/SMA30 flips.',
    stopLossRule: 'Exit/reverse strictly on the opposite SMA10/SMA30 crossover; optional hard disaster stop at 2.5×–3.0× daily ATR.',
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
    fullDescription: 'Passive reference baseline holding 0.5× notional long exposure in the underlying perpetual without timing, options overlays, or stop-losses. Use it in the Leaderboard to verify whether an active options strategy genuinely improves risk-adjusted return and drawdown.',
    entryRule: 'Enter 0.5× long notional at the start of the selected backtest window and hold passively through the entire period.',
    howItWorks: [
      'Setup: Open a static 0.5× long position at day 1 with single-entry perp fee + GST.',
      'Hold: No hedging, rebalancing, or volatility scaling is performed.',
      'Benchmark: Compare active strategies’ Net Return, Max Drawdown, and Sharpe directly against this curve.',
      'Exit: Mark-to-market close at the end of the selected backtest date range.',
    ],
    takeProfitRule: 'None — passive hold benchmark over the entire evaluation window.',
    stopLossRule: 'None — absorbs full unhedged market drawdowns to serve as an honest baseline.',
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

  // ── PHASE 8 ADDITIONS: BUTTERFLIES, CHRISTMAS TREES, STRAP/STRIP, GUTS, SYNTHETIC ──
  {
    id: 'long_call_butterfly',
    name: 'Long Call Butterfly (ATM Pin Target)',
    shortName: 'Call Fly',
    category: 'neutral',
    riskProfile: 'defined',
    regime: 'range',
    legs: [
      { side: 'long', type: 'call', qty: 1, delta: 0.72, moneynessPct: -0.03, expiryRole: 'front', label: 'Long 1× Lower Call' },
      { side: 'short', type: 'call', qty: 2, delta: 0.5, moneynessPct: 0, expiryRole: 'front', label: 'Short 2× ATM Call' },
      { side: 'long', type: 'call', qty: 1, delta: 0.28, moneynessPct: 0.03, expiryRole: 'front', label: 'Long 1× Upper Call' },
    ],
    defaultExpiries: [1, 2, 3, 7, 14],
    liveOnDelta: { BTC: true, XAUT: true, ETH: true },
    preferredAsset: 'BTC',
    preferredExpiry: 7,
    famousOrigin: 'Classic CBOE / SPX Pin-Targeting Spread',
    summary: 'Low-cost 1×2×1 call debit spread designed to capture maximum payoff if spot pins near the ATM center strike at expiry.',
    whenToUse: 'Strong positive-gamma pinning environments around Max Pain or when IV is moderately elevated with low expected breakout range.',
    riskNotes: 'Very low debit paid, but requires spot to finish close to the center strike; fee drag on 3 strikes matters on 1DTE.',
    fullDescription: 'The Long Call Butterfly is an ultra-low-cost, defined-risk neutral spread that buys 1 lower ITM call, sells 2 ATM calls, and buys 1 upper OTM call at equal wing widths. It offers an asymmetric payoff (often 4:1 to 8:1 reward-to-risk) whenever dealer gamma pinning anchors BTC or XAUT near the center strike into expiry.',
    entryRule: 'Enter on BTC 3DTE–14DTE or XAUT 1DTE–2DTE near Max Pain or a high-OI strike. Buy 1× lower call (−3%), sell 2× ATM calls, buy 1× upper call (+3%); keep net debit ≤ 1%–2% of equity.',
    howItWorks: [
      'Setup: Open the balanced 1×2×1 call butterfly for a small net debit (your strict maximum loss).',
      'Pin dynamics: As expiry approaches, rapid theta decay on the 2 short ATM calls lifts the spread value if spot stays near center.',
      'Management: Because max risk is tiny and capped, avoid over-adjusting; watch for sudden breakouts past either wing.',
      'Exit: Take profits at 50%–100%+ on debit paid inside the final 24–48h rather than gambling on an exact ATM pin.',
    ],
    takeProfitRule: 'Close at +50% to +120% return on net debit paid (typically 25%–50% of max wing width inside the tent).',
    stopLossRule: 'Cut at −50% to −65% of debit paid (or hold to max capped loss of the small debit paid upfront).',
  },
  {
    id: 'long_put_butterfly',
    name: 'Long Put Butterfly (Downside Pin)',
    shortName: 'Put Fly',
    category: 'neutral',
    riskProfile: 'defined',
    regime: 'range',
    legs: [
      { side: 'long', type: 'put', qty: 1, delta: 0.72, moneynessPct: 0.03, expiryRole: 'front', label: 'Long 1× Upper Put' },
      { side: 'short', type: 'put', qty: 2, delta: 0.5, moneynessPct: 0, expiryRole: 'front', label: 'Short 2× ATM Put' },
      { side: 'long', type: 'put', qty: 1, delta: 0.28, moneynessPct: -0.03, expiryRole: 'front', label: 'Long 1× Lower Put' },
    ],
    defaultExpiries: [1, 2, 3, 7, 14],
    liveOnDelta: { BTC: true, XAUT: true, ETH: true },
    preferredAsset: 'BTC',
    preferredExpiry: 7,
    famousOrigin: 'Classic CBOE / Put-Skew Pin Structure',
    summary: 'Put-side 1×2×1 debit butterfly that caps risk at a small debit while targeting a pin around the center strike or mild pullback.',
    whenToUse: 'Positive-gamma chop or mild bearish drift toward a high-OI put wall / Max Pain target.',
    riskNotes: 'Requires tight pin proximity to reach full payout; wide wing spreads on XAUT reduce debit efficiency.',
    fullDescription: 'Structurally equivalent to the Long Call Butterfly via put-call parity, the Long Put Butterfly buys 1 higher ITM put, sells 2 ATM puts, and buys 1 lower OTM put. Traders often prefer puts when put skew makes the body rich or when targeting a controlled pin near a key downside liquidity magnet.',
    entryRule: 'Enter on BTC 3DTE–14DTE or XAUT 1DTE–2DTE when spot sits slightly above a strong Max Pain or Put Wall magnet. Buy 1× upper put (+3%), sell 2× ATM puts, buy 1× lower put (−3%).',
    howItWorks: [
      'Setup: Pay a small net debit for the balanced 1×2×1 put butterfly; downside and upside losses are strictly capped.',
      'Decay & drift: Time decay on the 2 short ATM puts accelerates spread profitability if spot holds near the center strike.',
      'Management: Keep risk small (1%–2% of equity) and do not double down if volatility expands abruptly.',
      'Exit: Close before final-hour gamma whipsaws once the profit tent expands in your favor.',
    ],
    takeProfitRule: 'Close at +50% to +120% return on net debit paid (25%–50% of max wing width).',
    stopLossRule: 'Cut at −50% to −65% of debit paid (strictly capped at total net debit paid).',
  },
  {
    id: 'call_christmas_tree',
    name: 'Call Christmas Tree Butterfly (+1/−3/+2)',
    shortName: 'Call Xmas Tree',
    category: 'directional',
    riskProfile: 'defined',
    regime: 'range',
    legs: [
      { side: 'long', type: 'call', qty: 1, delta: 0.5, moneynessPct: 0, expiryRole: 'front', label: 'Long 1× ATM Call' },
      { side: 'short', type: 'call', qty: 3, delta: 0.35, moneynessPct: 0.02, expiryRole: 'front', label: 'Short 3× +2% Call' },
      { side: 'long', type: 'call', qty: 2, delta: 0.18, moneynessPct: 0.05, expiryRole: 'front', label: 'Long 2× +5% Call' },
    ],
    defaultExpiries: [3, 7, 14, 30],
    liveOnDelta: { BTC: true, XAUT: false, ETH: true },
    preferredAsset: 'BTC',
    preferredExpiry: 7,
    famousOrigin: 'Floor-Trader Skewed Butterfly (CBOT / SPX)',
    summary: 'Asymmetric 1×3×2 call butterfly (+1C ATM / −3C +2% / +2C +5%) offering a low-cost mildly bullish pin with wide upside coverage.',
    whenToUse: 'Mildly bullish grind toward a Call Wall (+2% to +3%) when you want defined risk and cheap theta exposure.',
    riskNotes: '6 total contract units increase commission drag on short expiries; optimal on BTC 7DTE–14DTE.',
    fullDescription: 'The Call Christmas Tree Butterfly is a floor-trader favorite that tilts a standard butterfly slightly bullish by buying 1 ATM call, selling 3 calls roughly +2% OTM, and buying 2 further-OTM calls around +5%. It delivers a wide, forgiving profit zone on moderate upside drift while strictly capping loss at the small upfront debit.',
    entryRule: 'Enter on BTC 7DTE–14DTE during orderly bullish drift toward a Call Wall or resistance cluster. Legs: +1C ATM, −3C (+2%), +2C (+5%). Keep debit ≤ 1.5%–2% of equity.',
    howItWorks: [
      'Setup: Pay a small net debit (or near-flat) for the asymmetric +1/−3/+2 call ladder.',
      'Sweet spot: As spot grinds gently higher toward +2%, the ATM long call gains value while the 3 short calls decay fastest.',
      'Protection: The 2 upper long calls fully cap upside risk beyond +5% during sudden crypto short squeezes.',
      'Exit: Harvest gains near the +2% body strike rather than holding through expiry pin risk.',
    ],
    takeProfitRule: 'Close at +50% to +100% return on debit paid (or 40%–60% of peak tent value when spot approaches +2%).',
    stopLossRule: 'Cut at −50% of debit paid if spot drops sharply below support (max loss capped at net debit + small gap between wings if asymmetric).',
  },
  {
    id: 'put_christmas_tree',
    name: 'Put Christmas Tree Butterfly (+1/−3/+2)',
    shortName: 'Put Xmas Tree',
    category: 'directional',
    riskProfile: 'defined',
    regime: 'range',
    legs: [
      { side: 'long', type: 'put', qty: 1, delta: 0.5, moneynessPct: 0, expiryRole: 'front', label: 'Long 1× ATM Put' },
      { side: 'short', type: 'put', qty: 3, delta: 0.35, moneynessPct: -0.02, expiryRole: 'front', label: 'Short 3× −2% Put' },
      { side: 'long', type: 'put', qty: 2, delta: 0.18, moneynessPct: -0.05, expiryRole: 'front', label: 'Long 2× −5% Put' },
    ],
    defaultExpiries: [3, 7, 14, 30],
    liveOnDelta: { BTC: true, XAUT: false, ETH: true },
    preferredAsset: 'BTC',
    preferredExpiry: 7,
    famousOrigin: 'Floor-Trader Skewed Put Ladder (CBOT / SPX)',
    summary: 'Asymmetric 1×3×2 put butterfly (+1P ATM / −3P −2% / +2P −5%) targeting a controlled bearish pullback toward support or a Put Wall.',
    whenToUse: 'Mildly bearish drift or range fade when put IV skew is elevated near downside support.',
    riskNotes: '6 total contract units mean higher fees on 1DTE; avoid if a violent crash is imminent (peaks near −2%).',
    fullDescription: 'The bearish counterpart to the Call Christmas Tree, this structure buys 1 ATM put, sells 3 puts roughly −2% OTM, and buys 2 further-OTM puts at −5%. Elevated crypto put skew helps finance the position cheaply, creating a high-reward tent if spot drifts down and stabilizes at support.',
    entryRule: 'Enter on BTC 7DTE–14DTE when momentum softens toward a downside Put Wall (−2% to −3%). Legs: +1P ATM, −3P (−2%), +2P (−5%); risk ≤ 1.5%–2% of capital.',
    howItWorks: [
      'Setup: Enter for a modest debit with rich OTM put skew subsidizing the ATM long put.',
      'Sweet spot: A calm dip toward −2% drives maximum spread expansion as the 3 short puts lose extrinsic value.',
      'Protection: The 2 lower long puts cap catastrophic crash risk below −5%.',
      'Exit: Lock in gains as spot approaches the −2% body strike rather than risking a violent bounce or liquidation sweep.',
    ],
    takeProfitRule: 'Close at +50% to +100% return on debit paid (or 40%–60% of peak tent value near −2%).',
    stopLossRule: 'Cut at −50% of debit paid if spot rallies cleanly above resistance (downside capped by the 2 long outer puts).',
  },
  {
    id: 'strap_vol_bull',
    name: 'Strap (+2C / +1P ATM Bull-Skewed Vol)',
    shortName: 'Strap (+2C/1P)',
    category: 'volatility',
    riskProfile: 'defined',
    regime: 'low_iv',
    legs: [
      { side: 'long', type: 'call', qty: 2, delta: 0.5, moneynessPct: 0, expiryRole: 'front', label: 'Long 2× ATM Call' },
      { side: 'long', type: 'put', qty: 1, delta: 0.5, moneynessPct: 0, expiryRole: 'front', label: 'Long 1× ATM Put' },
    ],
    defaultExpiries: [1, 3, 7, 14],
    liveOnDelta: { BTC: true, XAUT: true, ETH: true },
    preferredAsset: 'BTC',
    preferredExpiry: 7,
    famousOrigin: 'Classic Hull / Institutional Catalyst Volatility Trade',
    summary: 'Bullish-tilted long straddle (+2 ATM calls, +1 ATM put) that profits from any big move but pays double on upside breakouts.',
    whenToUse: 'Low IV ahead of major catalysts (ETF inflows, halving, macro pivot) where upside breakout odds outweigh downside.',
    riskNotes: 'Carries ~1.5× the theta decay and premium outlay of a standard straddle; chops hurt quickly.',
    fullDescription: 'The Strap modifies a classic ATM long straddle by doubling the call leg (+2 ATM calls + 1 ATM put). You still win if the market crashes hard thanks to the long put, while capturing 2× convex delta expansion if BTC or XAUT breaks out sharply to the upside—all with loss strictly capped at the total debit paid.',
    entryRule: 'Enter ONLY when IV is compressed (IV/RV < 0.92) ahead of bullish-skewed catalysts on BTC 3DTE–14DTE or XAUT 1DTE. Buy 2× ATM calls + 1× ATM put; cap total debit ≤ 2% of equity.',
    howItWorks: [
      'Setup: Buy 2 ATM calls + 1 ATM put at the same expiry (starts with ~+0.50 net bullish delta and high positive gamma/vega).',
      'Upside explosion: Above the upper breakeven, profits accelerate twice as fast as on the downside.',
      'Downside hedge: A sudden crash still turns profitable once the long put overwhelms the debit paid.',
      'Exit: Monetize quickly on the volatility/breakout impulse before theta erodes the 3 long ATM options.',
    ],
    takeProfitRule: 'Close at +40% to +100% return on total debit paid (or immediately on post-catalyst IV/price expansion).',
    stopLossRule: 'Cut at −40% to −50% of total debit paid if spot stays pinned near ATM past half the DTE.',
  },
  {
    id: 'strip_vol_bear',
    name: 'Strip (+1C / +2P ATM Bear-Skewed Vol)',
    shortName: 'Strip (+1C/2P)',
    category: 'volatility',
    riskProfile: 'defined',
    regime: 'low_iv',
    legs: [
      { side: 'long', type: 'call', qty: 1, delta: 0.5, moneynessPct: 0, expiryRole: 'front', label: 'Long 1× ATM Call' },
      { side: 'long', type: 'put', qty: 2, delta: 0.5, moneynessPct: 0, expiryRole: 'front', label: 'Long 2× ATM Put' },
    ],
    defaultExpiries: [1, 3, 7, 14],
    liveOnDelta: { BTC: true, XAUT: true, ETH: true },
    preferredAsset: 'BTC',
    preferredExpiry: 7,
    famousOrigin: 'Classic Hull / Downside Catalyst Volatility Trade',
    summary: 'Bearish-tilted long straddle (+1 ATM call, +2 ATM puts) paying double during liquidation crashes while staying protected on squeezes.',
    whenToUse: 'Low-IV complacency near major resistance or macro event risk when downside liquidation cascades are more likely.',
    riskNotes: 'High upfront debit and aggressive theta bleed if spot trades sideways.',
    fullDescription: 'The Strip is the bearish mirror of the Strap: it buys 1 ATM call and 2 ATM puts at the same expiry. It is tailored to crypto’s asymmetric crash speed—paying 2× convex gains during sharp liquidation dumps while using the single ATM call to offset risk if a surprise short squeeze erupts instead.',
    entryRule: 'Enter when IV/RV < 0.92 near fragile resistance or macro risk events on BTC 3DTE–14DTE or XAUT 1DTE. Buy 1× ATM call + 2× ATM puts; cap total debit ≤ 2% of equity.',
    howItWorks: [
      'Setup: Open 1 ATM call + 2 ATM puts (net ~−0.50 bearish delta, strong positive gamma and vega).',
      'Crash windfall: Sharp sell-offs drive massive 2× upside profits plus surging IV vega gains.',
      'Squeeze buffer: If price rips upward unexpectedly, the long call cushions and can flip profitable on a huge rally.',
      'Exit: Take profits promptly into panic IV spikes rather than holding through post-crash consolidation.',
    ],
    takeProfitRule: 'Close at +40% to +100% return on debit paid (especially into panic liquidation IV spikes).',
    stopLossRule: 'Cut at −40% to −50% of debit paid if market stays calm and pinned past 50% of DTE.',
  },
  {
    id: 'short_guts',
    name: 'Short Guts (ITM Strangle Variant)',
    shortName: 'Short Guts',
    category: 'income',
    riskProfile: 'undefined',
    regime: 'high_iv',
    legs: [
      { side: 'short', type: 'call', qty: 1, delta: 0.65, moneynessPct: -0.025, expiryRole: 'front', label: 'Short ITM Call (−2.5%)' },
      { side: 'short', type: 'put', qty: 1, delta: 0.65, moneynessPct: 0.025, expiryRole: 'front', label: 'Short ITM Put (+2.5%)' },
    ],
    defaultExpiries: [1, 3, 7, 14],
    liveOnDelta: { BTC: true, XAUT: true, ETH: true },
    preferredAsset: 'BTC',
    preferredExpiry: 7,
    famousOrigin: 'Institutional High-Premium Strangle Inversion',
    summary: 'Inverts a strangle by selling an ITM call and ITM put for massive upfront premium—economically similar to a short strangle with higher notional.',
    whenToUse: 'High-IV range-bound regimes where intrinsic + extrinsic credit is rich and you manage strict stop-losses.',
    riskNotes: 'Undefined tail risk on both sides plus wider ITM bid-ask spreads; size smaller than standard strangles.',
    fullDescription: 'Short Guts sells an in-the-money call (below spot) and an in-the-money put (above spot). By put-call parity, its risk/reward profile mirrors a standard OTM short strangle—except total credit collected is much larger because it embeds the intrinsic width between the two strikes, requiring disciplined sizing and stop-loss control.',
    entryRule: 'Enter ONLY on liquid BTC 3DTE–14DTE or XAUT 1DTE during high IV/RV (>1.10) range markets. Sell ITM call (−2.5%) + ITM put (+2.5%); size ≤ 0.20× notional.',
    howItWorks: [
      'Setup: Sell ITM call + ITM put simultaneously; total credit = strike width + combined extrinsic time value.',
      'Theta harvest: Maximum profit occurs anywhere between the two strikes at expiry (extrinsic value decays to $0).',
      'Intrinsic floor: Note that intrinsic value equal to strike width is owed back at settlement, so track extrinsic profit separately.',
      'Exit: Close early when extrinsic credit decays 50%–70%, or exit immediately if spot leaves the breakevens.',
    ],
    takeProfitRule: 'Close when 50%–70% of the *extrinsic* premium (total credit − strike width) has decayed.',
    stopLossRule: 'Hard stop when mark loss beyond initial credit reaches 1.5×–2.0× the extrinsic premium received.',
  },
  {
    id: 'synthetic_long',
    name: 'Synthetic Long (+1C / −1P ATM Delta-1)',
    shortName: 'Synthetic Long',
    category: 'directional',
    riskProfile: 'undefined',
    regime: 'trending',
    legs: [
      { side: 'long', type: 'call', qty: 1, delta: 0.5, moneynessPct: 0, expiryRole: 'front', label: 'Long ATM Call' },
      { side: 'short', type: 'put', qty: 1, delta: 0.5, moneynessPct: 0, expiryRole: 'front', label: 'Short ATM Put' },
    ],
    defaultExpiries: [3, 7, 14, 30],
    liveOnDelta: { BTC: true, XAUT: true, ETH: true },
    preferredAsset: 'BTC',
    preferredExpiry: 7,
    famousOrigin: 'Put-Call Parity Delta-One Replication',
    summary: 'Combines a long ATM call with a short ATM put to replicate 100Δ long perp exposure with near-zero theta and no perp funding rate.',
    whenToUse: 'Strong bullish trends when perp funding rates are painfully high and you want pure Delta-1 exposure via options.',
    riskNotes: 'Identical downside risk to unhedged long perp/spot below entry strike; monitor margin on sharp drops.',
    fullDescription: 'By put-call parity, buying an ATM call and selling an ATM put at the same strike and expiry creates a Synthetic Long position with ~+1.00 delta, negligible theta decay, and zero recurring 8h/4h perpetual funding drag. Institutional crypto desks use it whenever perp funding turns expensive during strong bull runs.',
    entryRule: 'Enter in confirmed bullish trends on BTC 7DTE–30DTE (or XAUT 1DTE–2DTE) when perp funding exceeds annualized basis cost. Buy 1× ATM call + sell 1× ATM put.',
    howItWorks: [
      'Setup: Execute ATM call buy + ATM put sell simultaneously for near-zero net debit/credit.',
      'Delta-1 tracking: The combo gains/loses dollar-for-dollar with spot while avoiding perpetual funding payments.',
      'Risk profile: Downside below the strike is unhedged and mirrors a leveraged long perpetual position.',
      'Exit: Close both legs together at your trend target, structural stop-loss, or roll forward before expiry.',
    ],
    takeProfitRule: 'Trail stops beneath swing lows / SMA20 in trends, or take profits at resistance targeting 2R–3R.',
    stopLossRule: 'Exit both legs immediately if spot breaks your structural invalidation level (e.g. 3%–5% below entry strike or below Put Wall).',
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
