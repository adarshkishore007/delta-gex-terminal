import React from 'react';
import { Compass, Info, Shield, Sparkles } from 'lucide-react';
import type { FuturesScenario, MarketStory } from '../../lib/smartMoneyEngine';

interface MarketStoryPanelProps {
  story: MarketStory;
  scenarios: FuturesScenario[];
  asset: string;
}

const SCENARIO_STYLE: Record<FuturesScenario['key'], { border: string; badge: string; bar: string }> = {
  bull: {
    border: 'border-emerald-500/25 bg-emerald-500/[0.04]',
    badge: 'bg-emerald-500/20 text-emerald-300',
    bar: 'bg-emerald-400',
  },
  base: {
    border: 'border-cyan-500/25 bg-cyan-500/[0.04]',
    badge: 'bg-cyan-500/20 text-cyan-300',
    bar: 'bg-cyan-400',
  },
  bear: {
    border: 'border-rose-500/25 bg-rose-500/[0.04]',
    badge: 'bg-rose-500/20 text-rose-300',
    bar: 'bg-rose-400',
  },
};

export const MarketStoryPanel: React.FC<MarketStoryPanelProps> = ({
  story,
  scenarios,
  asset,
}) => {
  return (
    <div className="space-y-4">
      {/* Why Market Is Acting Like This */}
      <div className="desk-card rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-400">
            <Sparkles className="h-3.5 w-3.5" />
            Why {asset} Is Acting Like This Right Now
          </div>
          <span className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-semibold text-cyan-200">
            {story.regimeLabel}
          </span>
        </div>

        <h2 className="mt-2 font-display text-lg font-semibold leading-snug text-white">
          {story.headline}
        </h2>

        <ul className="mt-3 space-y-2">
          {story.whyActingLikeThis.map((bullet, idx) => (
            <li key={idx} className="flex items-start gap-2.5 text-sm text-slate-300">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
              <span>{bullet}</span>
            </li>
          ))}
        </ul>

        <div className="mt-4 grid grid-cols-1 gap-3 border-t border-white/10 pt-3 lg:grid-cols-2">
          <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-3 text-xs text-slate-300">
            <div className="mb-1 flex items-center gap-1.5 font-semibold text-cyan-300">
              <Shield className="h-3.5 w-3.5" />
              Dealer Hedging Mechanics
            </div>
            {story.dealerHedgingNote}
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-xs text-slate-400">
            <div className="mb-1 flex items-center gap-1.5 font-semibold text-slate-300">
              <Info className="h-3.5 w-3.5" />
              Data Transparency Note
            </div>
            {story.methodologyNote}
          </div>
        </div>
      </div>

      {/* 3-Scenario Futures Outlook */}
      <div>
        <div className="mb-2 flex items-center gap-2 px-1 text-xs font-semibold uppercase tracking-wider text-slate-300">
          <Compass className="h-3.5 w-3.5 text-cyan-400" />
          3-Scenario Futures Outlook (Probabilities Sum to 100%)
        </div>

        <div className="mb-3 flex h-2.5 w-full overflow-hidden rounded-full bg-white/5">
          {scenarios.map((s) => (
            <div
              key={s.key}
              style={{ width: `${s.probabilityPct}%` }}
              className={SCENARIO_STYLE[s.key].bar}
              title={`${s.label}: ${s.probabilityPct}%`}
            />
          ))}
        </div>

        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
          {scenarios.map((s) => {
            const st = SCENARIO_STYLE[s.key];
            return (
              <div key={s.key} className={`desk-card rounded-2xl border p-4 ${st.border}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-sm font-semibold text-white">{s.label}</span>
                  <span className={`rounded-md px-2 py-0.5 font-mono-num text-xs font-bold ${st.badge}`}>
                    {s.probabilityPct}%
                  </span>
                </div>
                <div className="mt-2.5 space-y-1.5 text-xs">
                  <div>
                    <span className="text-slate-500">Trigger: </span>
                    <span className="font-mono-num text-slate-200">{s.triggerLevel}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">Target Zone: </span>
                    <span className="font-mono-num text-white font-medium">{s.targetZone}</span>
                  </div>
                  <div className="text-slate-400">
                    <span className="text-slate-300 font-medium">Dealer Flow: </span>
                    {s.dealerFlow}
                  </div>
                  <div className="rounded-lg border border-white/10 bg-[#090d14]/70 px-2.5 py-1.5 text-[11px] text-slate-200">
                    <span className="font-semibold text-amber-300">Action: </span>
                    {s.whatToDo}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
