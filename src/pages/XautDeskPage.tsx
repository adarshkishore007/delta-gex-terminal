import React from 'react';
import { Crown, ShieldCheck, Scale } from 'lucide-react';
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

export const XautDeskPage: React.FC<Props> = ({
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
  const cfg = ASSETS.XAUT;

  const pw = analysis.putWall?.strike ?? analysis.spot * 0.985;
  const cw = analysis.callWall?.strike ?? analysis.spot * 1.015;
  const lo = Math.min(pw, analysis.spot * 0.995);
  const hi = Math.max(cw, analysis.spot * 1.005);
  const pct = (p: number) => Math.min(97, Math.max(3, ((p - lo) / Math.max(hi - lo, 0.01)) * 100));
  const callShare =
    analysis.totalCallOi + analysis.totalPutOi > 0
      ? (analysis.totalCallOi / (analysis.totalCallOi + analysis.totalPutOi)) * 100
      : 50;

  return (
    <div className={`min-h-[calc(100vh-61px)] ${cfg.gridClass}`}>
      <div className="mx-auto max-w-[1600px] space-y-4 px-4 py-5 sm:px-6">
        {/* Gold Bullion Channel Header */}
        <div className="relative overflow-hidden rounded-3xl border border-yellow-500/30 bg-gradient-to-b from-[#1A150B] via-[#120F0A] to-[#0C0A08] p-5 shadow-2xl shadow-yellow-900/20">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-yellow-400/45 bg-gradient-to-br from-yellow-500/25 to-amber-700/20 font-display text-lg font-black text-yellow-200">
                Au
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-display text-2xl font-bold text-yellow-50">{cfg.deskTitle}</h1>
                  <span className="inline-flex items-center gap-1 rounded-full border border-yellow-500/35 bg-yellow-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase text-yellow-200">
                    <Crown className="h-3 w-3" /> 16:00Z Bullion Expiry
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-stone-400">{cfg.deskSubtitle}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-5 font-mono-num">
              <div className="text-right">
                <div className="text-[10px] uppercase tracking-wider text-yellow-300/80">XAUTUSD Gold Spot</div>
                <div className="text-3xl font-bold text-yellow-50">{fmtPrice(analysis.spot, 'XAUT')}</div>
                <div
                  className={`text-xs font-semibold ${
                    analysis.change24hPct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {fmtPct(analysis.change24hPct, 2)} · 24h Vol {fmtUsdCompact(analysis.perpVol24hUsd)}
                </div>
              </div>
              <div className="rounded-2xl border border-yellow-500/25 bg-black/40 px-4 py-2.5 text-right">
                <div className="text-[10px] uppercase text-stone-400">Net Bullion GEX</div>
                <div
                  className={`text-xl font-bold ${
                    analysis.totalNetGex >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {fmtUsdCompact(analysis.totalNetGex, true)}
                </div>
                <div className="text-[10px] text-yellow-200/80">
                  {analysis.regimeLabel}
                </div>
              </div>
            </div>
          </div>

          {/* Dedicated Gold Safe-Haven Support / Resistance Channel Visualizer */}
          <div className="mt-5 rounded-2xl border border-yellow-500/20 bg-black/45 p-4">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs font-mono-num">
              <span className="inline-flex items-center gap-1.5 font-semibold text-rose-300">
                <ShieldCheck className="h-3.5 w-3.5" />
                PUT FLOOR {fmtPrice(pw, 'XAUT')} ({fmtUsdCompact(analysis.putWall?.putGex, true)})
              </span>
              <span className="text-[11px] uppercase tracking-wider text-yellow-200/90">
                Gold Safe-Haven Gamma Channel
              </span>
              <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-300">
                CALL CEILING {fmtPrice(cw, 'XAUT')} ({fmtUsdCompact(analysis.callWall?.callGex, true)})
              </span>
            </div>

            <div className="relative my-3 h-4 w-full rounded-full bg-gradient-to-r from-rose-500/35 via-yellow-500/20 to-emerald-500/35 ring-1 ring-inset ring-yellow-500/20">
              {analysis.gammaFlip != null && (
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-amber-300"
                  style={{ left: `${pct(analysis.gammaFlip)}%` }}
                  title={`Gamma Flip: ${fmtPrice(analysis.gammaFlip, 'XAUT')}`}
                >
                  <span className="absolute -bottom-5 left-1/2 -translate-x-1/2 whitespace-nowrap font-mono-num text-[9px] text-amber-300">
                    γ {fmtPrice(analysis.gammaFlip, 'XAUT')}
                  </span>
                </div>
              )}
              {analysis.maxPain != null && (
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-violet-400"
                  style={{ left: `${pct(analysis.maxPain)}%` }}
                  title={`Max Pain: ${fmtPrice(analysis.maxPain, 'XAUT')}`}
                />
              )}
              <div
                className="absolute top-1/2 h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-yellow-100 bg-yellow-400 shadow-lg shadow-yellow-400/50"
                style={{ left: `${pct(analysis.spot)}%` }}
                title={`Spot: ${fmtPrice(analysis.spot, 'XAUT')}`}
              />
            </div>

            <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4 font-mono-num text-[11px]">
              <div className="rounded-xl bg-white/[0.03] px-3 py-2">
                <div className="text-[10px] text-stone-400">Strongest Support (S1)</div>
                <div className="font-bold text-rose-300">{fmtPrice(analysis.strongestSupport?.price, 'XAUT')}</div>
              </div>
              <div className="rounded-xl bg-white/[0.03] px-3 py-2">
                <div className="text-[10px] text-stone-400">Strongest Resistance (R1)</div>
                <div className="font-bold text-emerald-300">{fmtPrice(analysis.strongestResistance?.price, 'XAUT')}</div>
              </div>
              <div className="rounded-xl bg-white/[0.03] px-3 py-2">
                <div className="text-[10px] text-stone-400">Max Pain</div>
                <div className="font-bold text-violet-300">{fmtPrice(analysis.maxPain, 'XAUT')}</div>
              </div>
              <div className="rounded-xl bg-white/[0.03] px-3 py-2">
                <div className="flex items-center gap-1 text-[10px] text-stone-400">
                  <Scale className="h-3 w-3 text-yellow-300" /> Call / Put OI Balance
                </div>
                <div className="mt-1 flex items-center gap-1.5">
                  <span className="text-emerald-300">{callShare.toFixed(0)}% C</span>
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-rose-500/50">
                    <div className="h-full bg-emerald-400" style={{ width: `${callShare}%` }} />
                  </div>
                  <span className="text-rose-300">{(100 - callShare).toFixed(0)}% P</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <DeskControlsBar
          asset="XAUT"
          analysis={analysis}
          selectedExpiry={selectedExpiry}
          onExpiryChange={onExpiryChange}
          weightMode={weightMode}
          onWeightChange={onWeightChange}
          dealerMode={dealerMode}
          onDealerChange={onDealerChange}
        />

        {/* Gold Trade Playbook Promoted Higher */}
        <TradeSetupsPanel
          asset="XAUT"
          analysis={analysis}
          columns={3}
          onLogPrimary={onLogPrimary}
          onOpenHistory={onOpenHistory}
          onOpenBacktest={onOpenBacktest}
        />

        {/* Optimal Options Trades & Best Time Advisor */}
        <OptionsAdvisorPanel
          asset="XAUT"
          bundle={bundle}
          analysis={analysis}
          sessionStats={sessionStats}
        />

        {/* Side-by-side 15m Gold Chart + Safe-Haven GEX Histogram */}
        <div className="grid gap-4 xl:grid-cols-12">
          <div className="xl:col-span-6">
            <LiveCandleChart
              asset="XAUT"
              candles={candles}
              analysis={analysis}
              resolution={resolution}
              onResolutionChange={onResolutionChange}
              height={390}
              loading={loading}
            />
          </div>
          <div className="xl:col-span-6">
            <GexHistogramChart
              asset="XAUT"
              analysis={analysis}
              height={390}
              title="XAUT Gold GEX Distribution"
            />
          </div>
        </div>

        <TechnicalConfluenceStrip asset="XAUT" analysis={analysis} />

        {/* Key Levels Ladder + Spot Shock + Expiry */}
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <KeyLevelsLadder asset="XAUT" analysis={analysis} />
          </div>
          <div className="lg:col-span-5">
            <SpotShockChart asset="XAUT" analysis={analysis} height={240} />
          </div>
          <div className="lg:col-span-3">
            <ExpiryBreakdownChart
              asset="XAUT"
              analysis={analysis}
              onSelectExpiry={onExpiryChange}
              height={310}
            />
          </div>
        </div>

        {/* Heatmap + Snapshot Log */}
        <div className="grid gap-4 xl:grid-cols-12">
          <div className="xl:col-span-8">
            <GammaHeatmap asset="XAUT" analysis={analysis} onSelectExpiry={onExpiryChange} />
          </div>
          <div className="xl:col-span-4">
            <SnapshotHistoryCard asset="XAUT" snapshots={snapshots} />
          </div>
        </div>
      </div>
    </div>
  );
};
