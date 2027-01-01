export type AssetSymbol = 'BTC' | 'ETH' | 'XAUT';
export type RoutePage =
  | 'overview'
  | 'btc'
  | 'eth'
  | 'xaut'
  | 'setups'
  | 'backtest'
  | 'orderflow'
  | 'options-lab'
  | 'strategy-library'
  | 'smart-money'
  | 'confluence'
  | 'trade-hub';
export type GexWeightMode = 'oi' | 'volume';
export type DealerMode = 'standard' | 'inverted';
export type CandleResolution = '1m' | '5m' | '15m' | '30m' | '1h' | '4h';

export interface AssetConfig {
  symbol: AssetSymbol;
  perpSymbol: string;
  name: string;
  deskTitle: string;
  deskSubtitle: string;
  settlementHourUtc: number;
  priceDecimals: number;
  strikeStepHint: number;
  accentHex: string;
  accentSoft: string;
  accentBgClass: string;
  cardClass: string;
  gridClass: string;
  coinUnit: string;
}

export interface RawOptionTicker {
  symbol: string;
  contract_type: 'call_options' | 'put_options';
  strike_price: string;
  spot_price?: string;
  mark_price?: string;
  mark_vol?: string;
  oi?: string;
  oi_contracts?: string;
  oi_value_usd?: string;
  volume?: number;
  turnover_usd?: number;
  as_of?: string;
  greeks?: {
    delta?: string;
    gamma?: string;
    theta?: string;
    vega?: string;
    rho?: string;
    spot?: string;
  } | null;
  quotes?: {
    ask_iv?: string;
    bid_iv?: string;
    mark_iv?: string;
    best_ask?: string;
    best_bid?: string;
  } | null;
}

export interface RawPerpTicker {
  symbol: string;
  close?: number;
  mark_price?: string;
  spot_price?: string;
  open?: number;
  high?: number;
  low?: number;
  ltp_change_24h?: string;
  funding_rate?: string;
  oi?: string;
  oi_value_usd?: string;
  oi_change_usd_6h?: string;
  turnover_usd?: number;
  volume?: number;
  as_of?: string;
}

export interface CandlePoint {
  time: number; // unix seconds
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface MarketBundle {
  asset: AssetSymbol;
  perp: RawPerpTicker | null;
  options: RawOptionTicker[];
  candles: CandlePoint[];
  resolution: CandleResolution;
  fetchedAt: string;
  asOf: string;
  latencyMs: number;
}

export interface ParsedOption {
  symbol: string;
  contractType: 'call' | 'put';
  strike: number;
  expiryCode: string; // DDMMYY
  expiryDate: string; // YYYY-MM-DD
  expiryLabel: string; // e.g. Dec 29
  settlementIso: string;
  dteDays: number;
  oiCoins: number;
  oiContracts: number;
  volumeCoins: number;
  gamma: number;
  delta: number;
  vega: number;
  theta: number;
  markVol: number;
  markPrice: number;
  spot: number;
  gexUsd1Pct: number;
  vannaProxy: number;
}

export interface StrikeGexRow {
  strike: number;
  callGex: number;
  putGex: number;
  netGex: number;
  absGex: number;
  cumNetGex: number;
  callOi: number;
  putOi: number;
  totalOi: number;
  callVol: number;
  putVol: number;
  callIv: number | null;
  putIv: number | null;
  callDelta: number | null;
  putDelta: number | null;
  netGammaPerCoin: number;
}

export interface ExpiryGexRow {
  expiryCode: string;
  expiryDate: string;
  expiryLabel: string;
  dteDays: number;
  contracts: number;
  callOi: number;
  putOi: number;
  callVol: number;
  putVol: number;
  callGex: number;
  putGex: number;
  netGex: number;
  absGex: number;
  shareOfAbsGex: number;
  maxPain: number | null;
  atmIv: number | null;
  expectedMoveUsd: number | null;
  expectedMovePct: number | null;
}

export interface SpotShockPoint {
  spot: number;
  pctMove: number;
  netGex: number;
  callGex: number;
  putGex: number;
  hedgeFlowUsd: number; // estimated incremental hedge flow for a move from current spot
  hedgeFlowCoins: number;
}

export interface HeatmapRow {
  strike: number;
  cells: Record<string, number>; // expiryDate -> netGex
  totalNet: number;
}

export interface Technicals15m {
  lastClose: number;
  ema9: number | null;
  ema21: number | null;
  rsi14: number | null;
  atr14: number | null;
  atrPct: number | null;
  trend: 'BULLISH' | 'BEARISH' | 'SIDEWAYS';
  relVolume: number | null;
  swingHighs: number[];
  swingLows: number[];
  high12h: number | null;
  low12h: number | null;
  change1hPct: number | null;
  change4hPct: number | null;
}

export interface KeyLevelItem {
  label: string;
  shortLabel: string;
  price: number;
  distancePct: number;
  distanceUsd: number;
  kind: 'call_wall' | 'put_wall' | 'flip' | 'support' | 'resistance' | 'max_pain' | 'em_high' | 'em_low';
  score?: number;
  note: string;
}

export interface TradeSetup {
  id: string;
  title: string;
  tag: string;
  direction: 'LONG' | 'SHORT' | 'RANGE';
  entryLow: number;
  entryHigh: number;
  stopLoss: number;
  target1: number;
  target2: number;
  rr: number;
  confidence: number;
  trigger: string;
  rationale: string;
  isPrimary: boolean;
}

export type GammaRegime = 'POSITIVE_GAMMA' | 'FLIP_TRANSITION' | 'NEGATIVE_GAMMA';

export interface GexAnalysis {
  asset: AssetSymbol;
  spot: number;
  markPrice: number;
  fundingRatePct: number;
  change24hPct: number;
  perpOiUsd: number;
  perpVol24hUsd: number;
  asOf: string;
  selectedExpiry: string; // 'ALL' | '0DTE' | 'YYYY-MM-DD'
  weightMode: GexWeightMode;
  dealerMode: DealerMode;
  contractCount: number;
  totalCallOi: number;
  totalPutOi: number;
  totalCallVol: number;
  totalPutVol: number;
  pcrOi: number;
  pcrVol: number;
  totalCallGex: number;
  totalPutGex: number;
  totalNetGex: number;
  totalAbsGex: number;
  callWall: StrikeGexRow | null;
  putWall: StrikeGexRow | null;
  upperCallWall: StrikeGexRow | null;
  lowerPutWall: StrikeGexRow | null;
  strongestSupport: KeyLevelItem | null;
  secondarySupport: KeyLevelItem | null;
  strongestResistance: KeyLevelItem | null;
  secondaryResistance: KeyLevelItem | null;
  gammaFlip: number | null;
  distToFlipPct: number | null;
  maxPain: number | null;
  frontExpiry: ExpiryGexRow | null;
  frontDominancePct: number;
  expectedMoveUsd: number | null;
  expectedMovePct: number | null;
  expectedHigh: number | null;
  expectedLow: number | null;
  atmIvPct: number | null;
  skew25dPct: number | null; // Put IV - Call IV
  regime: GammaRegime;
  regimeLabel: string;
  regimeSummary: string;
  bias: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  pinRiskScore: number; // 0-100
  volatilityRiskScore: number; // 0-100
  availableExpiries: ExpiryGexRow[];
  byStrike: StrikeGexRow[];
  byExpiry: ExpiryGexRow[];
  spotShockCurve: SpotShockPoint[];
  heatmapRows: HeatmapRow[];
  heatmapExpiries: string[];
  technicals: Technicals15m;
  keyLevels: KeyLevelItem[];
  tradeSetups: TradeSetup[];
  hedgePer1PctUsd: number;
  hedgePer1PctCoins: number;
}

export interface GexSnapshot {
  timestamp: number;
  asOf: string;
  spot: number;
  netGex: number;
  callWall: number | null;
  putWall: number | null;
  gammaFlip: number | null;
  regime: GammaRegime;
}

export type LoggedTradeStatus = 'OPEN' | 'HIT_T1' | 'HIT_T2' | 'STOPPED' | 'CLOSED';

export interface LoggedTrade {
  id: string;
  asset: AssetSymbol;
  createdAt: string; // ISO
  asOf: string;
  source: 'AUTO' | 'MANUAL';
  regime: GammaRegime;
  direction: 'LONG' | 'SHORT' | 'RANGE';
  tag: string;
  title: string;
  entryPrice: number; // midpoint at capture
  entryLow: number;
  entryHigh: number;
  stopLoss: number;
  target1: number;
  target2: number;
  confidence: number;
  rrPlanned: number;
  notionalUsd: number; // default $1000 position sizing for transparent PnL
  status: LoggedTradeStatus;
  exitPrice: number | null;
  exitAt: string | null;
  pnlUsd: number;
  pnlPct: number;
  rMultiple: number;
  spotAtCapture: number;
  gammaFlipAtCapture: number | null;
  callWallAtCapture: number | null;
  putWallAtCapture: number | null;
  notes?: string;
}

export interface OptionRecommendation {
  id: string;
  role: 'PRIMARY_DIRECTIONAL' | 'WALL_INCOME' | 'BREAKOUT_VOL';
  roleLabel: string;
  action: 'BUY CALL' | 'BUY PUT' | 'SELL CALL' | 'SELL PUT' | 'STRADDLE';
  symbol: string;
  expiryDate: string;
  expiryLabel: string;
  dteDays: number;
  strike: number;
  markPrice: number;
  ivPct: number;
  delta: number;
  gamma: number;
  theta: number;
  oiCoins: number;
  breakeven: number;
  bestFor: string;
  rationale: string;
  riskNote: string;
  score: number;
  secondarySymbol?: string;
  secondaryMarkPrice?: number;
}

export interface SessionWindowStat {
  id: string;
  label: string;
  utcWindow: string;
  istWindow: string;
  avgRangePct: number;
  avgReturnPct: number;
  volatilityRank: 'HIGH' | 'MEDIUM' | 'LOW';
  recommendedStyle: string;
  sampleBars: number;
  isActiveNow: boolean;
}

export interface BacktestConfig {
  initialCapital: number;
  riskPerTradePct: number;
  feePctPerSide: number;
  strategyFilter: 'ALL' | 'PRIMARY_ONLY' | 'POS_GAMMA' | 'NEG_GAMMA';
}

export interface BacktestTrade {
  id: number;
  asset: AssetSymbol;
  entryTime: number;
  exitTime: number;
  entryDate: string;
  exitDate: string;
  direction: 'LONG' | 'SHORT';
  regime: GammaRegime;
  tag: string;
  title: string;
  isPrimary: boolean;
  entryPrice: number;
  stopLoss: number;
  target1: number;
  target2: number;
  exitPrice: number;
  outcome: 'WIN_T2' | 'WIN_T1' | 'LOSS_SL' | 'TIMEOUT';
  qtyCoins: number;
  notionalUsd: number;
  grossPnlUsd: number;
  feesUsd: number;
  netPnlUsd: number;
  returnPct: number;
  rMultiple: number;
  equityAfter: number;
  barsHeld: number;
  proxyWallLevel: number;
  proxyFlipLevel: number;
  confidence: number;
}

export interface BacktestEquityPoint {
  time: number;
  date: string;
  equity: number;
  drawdownPct: number;
}

export interface BacktestMonthlyRow {
  month: string; // YYYY-MM
  trades: number;
  wins: number;
  netPnlUsd: number;
  returnPct: number;
}

export interface BacktestSummary {
  asset: AssetSymbol;
  startDate: string;
  endDate: string;
  daysCovered: number;
  totalBars: number;
  config: BacktestConfig;
  totalTrades: number;
  primaryTradesCount: number;
  wins: number;
  losses: number;
  winRatePct: number;
  grossPnlUsd: number;
  totalFeesUsd: number;
  netPnlUsd: number;
  netReturnPct: number;
  profitFactor: number;
  maxDrawdownPct: number;
  maxDrawdownUsd: number;
  avgRMultiple: number;
  sharpeProxy: number;
  bestTradeUsd: number;
  worstTradeUsd: number;
  avgHoldHours: number;
  finalEquity: number;
  trades: BacktestTrade[];
  primaryTrades: BacktestTrade[];
  equityCurve: BacktestEquityPoint[];
  monthly: BacktestMonthlyRow[];
  sessionStats: SessionWindowStat[];
  bestTradingWindow: SessionWindowStat | null;
}
