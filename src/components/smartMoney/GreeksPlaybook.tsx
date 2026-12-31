import React from 'react';
import { BookOpen, Layers } from 'lucide-react';
import type { GreekInsight } from '../../lib/smartMoneyEngine';

interface GreeksPlaybookProps {
  insights: GreekInsight[];
  asset: string;
}

const TONE_CLASS: Record<GreekInsight['tone'], { border: string; badge: string }> = {
  emerald: { border: 'border-emerald-500/25', badge: 'bg-emerald-500/15 text-emerald-300' },
  rose: { border: 'border-rose-500/25', badge: 'bg-rose-500/15 text-rose-300' },
  amber: { border: 'border-amber-500/25', badge: 'bg-amber-500/15 text-amber-300' },
  cyan: { border: 'border-cyan-500/25', badge: 'bg-cyan-500/15 text-cyan-300' },
  violet: { border: 'border-violet-500/25', badge: 'bg-violet-500/15 text-violet-300' },
  slate: { border: 'border-white/15', badge: 'bg-white/10 text-slate-200' },
};

const OI_CONCEPTS = [
  {
    title: 'Call Wall',
    body: 'Strike with the largest call open interest. Dealers who sold those calls tend to sell futures as price climbs into the wall, creating sticky resistance until a catalyst forces a breakout.',
  },
  {
    title: 'Put Wall',
    body: 'Strike with the largest put open interest. Short-put dealers buy futures on dips near the wall to stay delta-neutral, turning it into magnet support — or a trapdoor if broken cleanly.',
  },
  {
    title: 'Gamma Flip',
    body: 'Price level where net dealer gamma crosses zero. Above Gamma Flip = positive gamma (mean-reverting, dealers fade moves). Below Gamma Flip = negative gamma (trend-amplifying squeezes).',
  },
  {
    title: 'Max Pain',
    body: 'Expiry strike where total option payout to buyers is minimized. Most influential in the final 24–48 hours before settlement when pinning flows peak.',
  },
  {
    title: 'PCR (Put/Call Ratio)',
    body: 'Total Put OI ÷ Call OI. Values > 1.2 signal heavy downside hedging or put selling; < 0.7 signals call-heavy optimism or covered-call overwriting.',
  },
  {
    title: 'Why Buy/Sell Lean Is Inferred',
    body: 'Public crypto exchange REST feeds do not include signed aggressor trade IDs on option tickers. Our tracker infers lean from mark vs bid/ask mid, IV/mark 24h drift, and OI buildup — treat as a probabilistic edge, never certainty.',
  },
];

export const GreeksPlaybook: React.FC<GreeksPlaybookProps> = ({ insights, asset }) => {
  return (
    <div className="space-y-5">
      <div>
        <div className="mb-2 flex items-center gap-2 px-1 text-xs font-semibold uppercase tracking-wider text-amber-400">
          <BookOpen className="h-3.5 w-3.5" />
          Live Greeks Playbook — {asset} Readings Right Now
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {insights.map((g) => {
            const st = TONE_CLASS[g.tone];
            return (
              <div key={g.name} className={`desk-card rounded-2xl border p-4 ${st.border}`}>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className={`flex h-8 w-8 items-center justify-center rounded-xl font-mono-num text-base font-bold ${st.badge}`}>
                      {g.symbol}
                    </span>
                    <div>
                      <h3 className="font-display text-sm font-semibold text-white">{g.name}</h3>
                      <div className="text-[11px] text-slate-400">{g.tagline}</div>
                    </div>
                  </div>
                </div>
                <p className="mt-3 text-xs leading-relaxed text-slate-300">{g.concept}</p>
                <div className="mt-3 rounded-xl border border-white/10 bg-[#090d14]/85 p-2.5 text-[11px] leading-relaxed text-slate-200">
                  <span className="font-semibold text-cyan-300">Live {asset}: </span>
                  {g.liveReading}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div>
        <div className="mb-2 flex items-center gap-2 px-1 text-xs font-semibold uppercase tracking-wider text-cyan-400">
          <Layers className="h-3.5 w-3.5" />
          OI Walls &amp; Dealer Hedging Cheat-Sheet
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {OI_CONCEPTS.map((c) => (
            <div key={c.title} className="desk-card rounded-2xl p-4">
              <h4 className="font-display text-sm font-semibold text-white">{c.title}</h4>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{c.body}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
