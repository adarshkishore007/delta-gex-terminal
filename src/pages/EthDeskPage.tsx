import React from 'react';
import { Sparkles, Waves } from 'lucide-react';
import {
  CandlePoint,
  CandleResolution,
  DealerMode,
  GexAnalysis,
  GexSnapshot,
  GexWeightMode,
  MarketBundle,
  SessionWindowStat,
} from '../types';
import { ASSETS, fmtCoins, fmtPct, fmtPrice, fmtUsdCompact } from '../lib/format';
import { LiveCandleChart } from '../components/LiveCandleChart';
import { GexHistogramChart } from '../components/GexHistogramChart';
import { SpotShockChart } from '../components/SpotShockChart';
import { ExpiryBreakdownChart } from '../components/ExpiryBreakdownChart';
import { IvSmileChart } from '../components/IvSmileChart';
import { GammaHeatmap } from '../components/GammaHeatmap';
import { KeyLevelsLadder } from '../components/KeyLevelsLadder';
import { TradeSetupsPanel } from '../components/TradeSetupsPanel';
import { OptionsAdvisorPanel } from '../components/OptionsAdvisorPanel';
import { DeskControlsBar } from '../components/DeskControlsBar';
import { TechnicalConfluenceStrip } from '../components/TechnicalConfluenceStrip';
import { SnapshotHistoryCard } from '../components/SnapshotHistoryCard';

interface Props {
  analysis: GexAnalysis;
  bundle: MarketBundle;
  candles: CandlePoint[];
  resolution: CandleResolution;
  onResolutionChange: (r: CandleResolution) => void;
  selectedExpiry: string;
  onExpiryChange: (e: string) => void;
  weightMode: GexWeightMode;
  onWeightChange: (m: GexWeightMode) => void;
  dealerMode: DealerMode;
  onDealerChange: (m: DealerMode) => void;
  snapshots: GexSnapshot[];
  loading: boolean;
  sessionStats?: SessionWindowStat[];
  onLogPrimary: () => void;
  onOpenHistory: () => void;
  onOpenBacktest: () => void;
}

export const EthDeskPage: React.FC<Props> = ({
  analysis,
  bundle,
  candles,
  resolution,
  onResolutionChange,
  selectedExpiry,
  onExpiryChange,
  weightMode,
  onWeightChange,
  dealerMode,
  onDealerChange,
  snapshots,
  loading,
  sessionStats,
  onLogPrimary,
  onOpenHistory,
  onOpenBacktest,
}) => {
  const cfg = ASSETS.ETH;

  return (
    <div className={`min-h-[calc(100vh-61px)] ${cfg.gridClass}`}>
      <div className="mx-auto max-w-[1600px] space-y-4 px-4 py-5 sm:px-6">
        {/* ETH Split Indigo/Cyan Lab Header */}
        <div className="relative overflow-hidden rounded-3xl border border-indigo-500/30 bg-gradient-to-br from-indigo-950/70 via-[#0B1020] to-cyan-950/40 p-5">
          <div className="grid gap-4 lg:grid-cols-12 lg:items-center">
            <div className="flex items-center gap-4 lg:col-span-5">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-indigo-400/40 bg-indigo-500/20 font-display text-2xl font-bold text-cyan-300 shadow-lg shadow-indigo-500/20">
                Ξ
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-display text-2xl font-bold text-white">{cfg.deskTitle}</h1>
                  <span className="inline-flex items-center gap-1 rounded-full border border-cyan-500/35 bg-cyan-500/15 px-2 py-0.5 text-[10px] font-bold uppercase text-cyan-200">
                    <Waves className="h-3 w-3" /> {analysis.contractCount} opts
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-400">{cfg.deskSubtitle}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:col-span-7 font-mono-num">
              <div className="rounded-2xl border border-indigo-400/20 bg-black/35 px-3.5 py-2.5">
                <div className="text-[10px] uppercase text-indigo-300">ETHUSD Spot</div>
                <div className="text-xl font-bold text-white">{fmtPrice(analysis.spot, 'ETH')}</div>
                <div className={`text-[10px] font-semibold ${analysis.change24hPct >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {fmtPct(analysis.change24hPct, 2)} (24h)
                </div>
              </div>
              <div className="rounded-2xl border border-white/10 bg-black/35 px-3.5 py-2.5">
                <div className="text-[10px] uppercase text-slate-400">Net GEX / 1%</div>
                <div className={`text-xl font-bold ${analysis.totalNetGex >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {fmtUsdCompact(analysis.totalNetGex, true)}
                </div>
                <div className="text-[10px] text-cyan-300">
                  Hedge: {fmtCoins(Math.abs(analysis.hedgePer1PctCoins), 'ETH')}
                </div>
              </div>
              <div className="rounded-2xl border border-cyan-500/25 bg-cyan-500/[0.07] px-3.5 py-2.5">
                <div className="text-[10px] uppercase text-cyan-300">ATM IV & 25Δ Skew</div>
                <div className="text-xl font-bold text-white">
                  {analysis.atmIvPct != null ? `${analysis.atmIvPct.toFixed(1)}%` : '—'}
                </div>
                <div className={`text-[10px] ${(analysis.skew25dPct ?? 0) > 0 ? 'text-rose-300' : 'text-emerald-300'}`}>
                  Skew: {analysis.skew25dPct != null ? fmtPct(analysis.skew25dPct, 2) : '—'}
                </div>
              </div>
              <div className="rounded-2xl border border-amber-500/25 bg-amber-500/[0.07] px-3.5 py-2.5">
                <div className="text-[10px] uppercase text-amber-300">Walls / Flip</div>
                <div className="text-sm font-bold text-white">
                  <span className="text-rose-300">{fmtPrice(analysis.putWall?.strike, 'ETH')}</span>
                  <span className="mx-1 text-slate-500">/</span>
                  <span className="text-emerald-300">{fmtPrice(analysis.callWall?.strike, 'ETH')}</span>
                </div>
                <div className="text-[10px] text-amber-200">
                  Flip: {fmtPrice(analysis.gammaFlip, 'ETH')}
                </div>
              </div>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-white/10 pt-3 text-xs">
            <span className="inline-flex items-center gap-1 rounded-full bg-indigo-500/20 px-2.5 py-0.5 font-semibold text-indigo-200">
              <Sparkles className="h-3 w-3" /> {analysis.regimeLabel}
            </span>
            <span className="text-slate-400">{analysis.regimeSummary}</span>
          </div>
        </div>

        <DeskControlsBar
          asset="ETH"
          analysis={analysis}
          selectedExpiry={selectedExpiry}
          onExpiryChange={onExpiryChange}
          weightMode={weightMode}
          onWeightChange={onWeightChange}
          dealerMode={dealerMode}
          onDealerChange={onDealerChange}
        />

        {/* Dual Symmetric Analytical Split */}
        <div className="grid gap-4 xl:grid-cols-12">
          {/* Left Lab Column: 15m Chart + IV Smile */}
          <div className="space-y-4 xl:col-span-6">
            <LiveCandleChart
              asset="ETH"
              candles={candles}
              analysis={analysis}
              resolution={resolution}
              onResolutionChange={onResolutionChange}
              height={370}
              loading={loading}
            />
            <IvSmileChart asset="ETH" analysis={analysis} height={260} />
          </div>

          {/* Right Lab Column: GEX Histogram + Spot Shock Simulator */}
          <div className="space-y-4 xl:col-span-6">
            <GexHistogramChart
              asset="ETH"
              analysis={analysis}
              height={335}
              title="ETH Gamma Exposure Histogram"
            />
            <SpotShockChart asset="ETH" analysis={analysis} height={215} />
          </div>
        </div>

        {/* Technicals Strip */}
        <TechnicalConfluenceStrip asset="ETH" analysis={analysis} />

        {/* Vertical Strategy Playbook beside Key Levels & Expiry Chart */}
        <div className="grid gap-4 xl:grid-cols-12">
          <div className="xl:col-span-5">
            <TradeSetupsPanel
              asset="ETH"
              analysis={analysis}
              columns={1}
              onLogPrimary={onLogPrimary}
              onOpenHistory={onOpenHistory}
              onOpenBacktest={onOpenBacktest}
            />
          </div>
          <div className="space-y-4 xl:col-span-7">
            <div className="grid gap-4 md:grid-cols-2">
              <KeyLevelsLadder asset="ETH" analysis={analysis} />
              <ExpiryBreakdownChart
                asset="ETH"
                analysis={analysis}
                onSelectExpiry={onExpiryChange}
                height={330}
              />
            </div>
            <SnapshotHistoryCard asset="ETH" snapshots={snapshots} />
          </div>
        </div>

        {/* Optimal Options Trades & Best Time Advisor */}
        <OptionsAdvisorPanel
          asset="ETH"
          bundle={bundle}
          analysis={analysis}
          sessionStats={sessionStats}
        />

        {/* Full-width ETH Gamma Heatmap */}
        <GammaHeatmap asset="ETH" analysis={analysis} onSelectExpiry={onExpiryChange} />
      </div>
    </div>
  );
};
