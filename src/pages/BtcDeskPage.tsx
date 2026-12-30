import React from 'react';
import { Shield, Zap, Pin, AlertTriangle } from 'lucide-react';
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
import { ASSETS, fmtPct, fmtPrice, fmtUsdCompact } from '../lib/format';
import { LiveCandleChart } from '../components/LiveCandleChart';
import { GexHistogramChart } from '../components/GexHistogramChart';
import { SpotShockChart } from '../components/SpotShockChart';
import { ExpiryBreakdownChart } from '../components/ExpiryBreakdownChart';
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

export const BtcDeskPage: React.FC<Props> = ({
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
  const cfg = ASSETS.BTC;

  return (
    <div className={`min-h-[calc(100vh-61px)] ${cfg.gridClass}`}>
      <div className="mx-auto max-w-[1600px] space-y-4 px-4 py-5 sm:px-6">
        {/* BTC Amber Terminal Header Banner */}
        <div className="relative overflow-hidden rounded-3xl border border-amber-500/25 bg-gradient-to-r from-amber-500/10 via-[#0E131B]/95 to-[#0B0F16] p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-400/40 bg-amber-500/20 font-display text-xl font-black text-amber-300 shadow-lg shadow-amber-500/10">
                ₿
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-display text-2xl font-bold text-white">{cfg.deskTitle}</h1>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                      analysis.regime === 'POSITIVE_GAMMA'
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                        : analysis.regime === 'NEGATIVE_GAMMA'
                        ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                        : 'border-amber-500/40 bg-amber-500/20 text-amber-200'
                    }`}
                  >
                    {analysis.regime === 'POSITIVE_GAMMA' ? (
                      <Shield className="h-3 w-3" />
                    ) : (
                      <Zap className="h-3 w-3" />
                    )}
                    {analysis.regimeLabel}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-400">{cfg.deskSubtitle}</p>
              </div>
            </div>

            {/* Spot + 0DTE Pin Risk Gauge */}
            <div className="flex flex-wrap items-center gap-4 font-mono-num">
              <div className="text-right">
                <div className="text-[10px] uppercase tracking-wider text-amber-300/80">BTCUSD Spot</div>
                <div className="text-3xl font-bold text-white">{fmtPrice(analysis.spot, 'BTC')}</div>
                <div
                  className={`text-xs font-semibold ${
                    analysis.change24hPct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {fmtPct(analysis.change24hPct, 2)} · 24h Vol {fmtUsdCompact(analysis.perpVol24hUsd)}
                </div>
              </div>

              <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-black/35 px-4 py-2.5">
                <div>
                  <div className="flex items-center gap-1 text-[10px] uppercase text-slate-400">
                    <Pin className="h-3 w-3 text-amber-400" /> Pin Risk
                  </div>
                  <div className="text-lg font-bold text-amber-300">{analysis.pinRiskScore}%</div>
                  <div className="mt-1 h-1.5 w-20 overflow-hidden rounded-full bg-white/10">
                    <div className="h-full bg-amber-400" style={{ width: `${analysis.pinRiskScore}%` }} />
                  </div>
                </div>
                <div className="h-9 w-px bg-white/10" />
                <div>
                  <div className="flex items-center gap-1 text-[10px] uppercase text-slate-400">
                    <AlertTriangle className="h-3 w-3 text-rose-400" /> Vol Risk
                  </div>
                  <div className="text-lg font-bold text-rose-300">{analysis.volatilityRiskScore}%</div>
                  <div className="mt-1 h-1.5 w-20 overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full bg-rose-400"
                      style={{ width: `${analysis.volatilityRiskScore}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Primary KPI Strip */}
          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6 font-mono-num">
            <div className="rounded-xl border border-white/10 bg-black/30 p-3">
              <div className="text-[10px] uppercase text-slate-400">Total Net GEX</div>
              <div className={`mt-0.5 text-lg font-bold ${analysis.totalNetGex >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                {fmtUsdCompact(analysis.totalNetGex, true)}
              </div>
              <div className="text-[10px] text-slate-500">per 1% spot move</div>
            </div>
            <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/[0.06] p-3">
              <div className="text-[10px] uppercase text-emerald-300/80">Call Wall</div>
              <div className="mt-0.5 text-lg font-bold text-emerald-300">{fmtPrice(analysis.callWall?.strike, 'BTC')}</div>
              <div className="text-[10px] text-slate-400">{fmtUsdCompact(analysis.callWall?.callGex, true)}</div>
            </div>
            <div className="rounded-xl border border-rose-500/20 bg-rose-500/[0.06] p-3">
              <div className="text-[10px] uppercase text-rose-300/80">Put Wall</div>
              <div className="mt-0.5 text-lg font-bold text-rose-300">{fmtPrice(analysis.putWall?.strike, 'BTC')}</div>
              <div className="text-[10px] text-slate-400">{fmtUsdCompact(analysis.putWall?.putGex, true)}</div>
            </div>
            <div className="rounded-xl border border-amber-500/25 bg-amber-500/[0.07] p-3">
              <div className="text-[10px] uppercase text-amber-300/80">Gamma Flip (Zero γ)</div>
              <div className="mt-0.5 text-lg font-bold text-amber-300">{fmtPrice(analysis.gammaFlip, 'BTC')}</div>
              <div className="text-[10px] text-slate-400">
                {analysis.distToFlipPct != null ? `${fmtPct(analysis.distToFlipPct, 2)} vs flip` : '—'}
              </div>
            </div>
            <div className="rounded-xl border border-violet-500/20 bg-violet-500/[0.06] p-3">
              <div className="text-[10px] uppercase text-violet-300/80">Max Pain</div>
              <div className="mt-0.5 text-lg font-bold text-violet-300">{fmtPrice(analysis.maxPain, 'BTC')}</div>
              <div className="text-[10px] text-slate-400">
                Front Dom: {analysis.frontDominancePct.toFixed(1)}%
              </div>
            </div>
            <div className="rounded-xl border border-sky-500/20 bg-sky-500/[0.06] p-3">
              <div className="text-[10px] uppercase text-sky-300/80">1D Expected Move</div>
              <div className="mt-0.5 text-lg font-bold text-sky-300">
                ±{analysis.expectedMovePct?.toFixed(2) ?? '—'}%
              </div>
              <div className="text-[10px] text-slate-400">
                {fmtPrice(analysis.expectedMoveUsd, 'BTC')} · IV {analysis.atmIvPct?.toFixed(1) ?? '—'}%
              </div>
            </div>
          </div>
        </div>

        {/* Controls Bar */}
        <DeskControlsBar
          asset="BTC"
          analysis={analysis}
          selectedExpiry={selectedExpiry}
          onExpiryChange={onExpiryChange}
          weightMode={weightMode}
          onWeightChange={onWeightChange}
          dealerMode={dealerMode}
          onDealerChange={onDealerChange}
        />

        {/* Hero Row: 8-col 15m Live Chart + 4-col Key Levels Ladder */}
        <div className="grid gap-4 xl:grid-cols-12">
          <div className="xl:col-span-8">
            <LiveCandleChart
              asset="BTC"
              candles={candles}
              analysis={analysis}
              resolution={resolution}
              onResolutionChange={onResolutionChange}
              height={430}
              loading={loading}
            />
          </div>
          <div className="xl:col-span-4">
            <KeyLevelsLadder asset="BTC" analysis={analysis} />
          </div>
        </div>

        {/* 15m Technical Confluence Strip */}
        <TechnicalConfluenceStrip asset="BTC" analysis={analysis} />

        {/* Trade Setups (3-col institutional cards) */}
        <TradeSetupsPanel
          asset="BTC"
          analysis={analysis}
          columns={3}
          onLogPrimary={onLogPrimary}
          onOpenHistory={onOpenHistory}
          onOpenBacktest={onOpenBacktest}
        />

        {/* Optimal Options Trades & Best Time Advisor */}
        <OptionsAdvisorPanel
          asset="BTC"
          bundle={bundle}
          analysis={analysis}
          sessionStats={sessionStats}
        />

        {/* Full-width GEX Histogram */}
        <GexHistogramChart
          asset="BTC"
          analysis={analysis}
          height={370}
          title="BTC Strike-by-Strike GEX Histogram"
        />

        {/* Dual Analytics: Spot Shock Curve + Expiry Breakdown */}
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <SpotShockChart asset="BTC" analysis={analysis} height={260} />
          </div>
          <div className="lg:col-span-5">
            <ExpiryBreakdownChart
              asset="BTC"
              analysis={analysis}
              onSelectExpiry={onExpiryChange}
              height={325}
            />
          </div>
        </div>

        {/* Heatmap + Snapshot History */}
        <div className="grid gap-4 xl:grid-cols-12">
          <div className="xl:col-span-8">
            <GammaHeatmap asset="BTC" analysis={analysis} onSelectExpiry={onExpiryChange} />
          </div>
          <div className="xl:col-span-4">
            <SnapshotHistoryCard asset="BTC" snapshots={snapshots} />
          </div>
        </div>
      </div>
    </div>
  );
};
