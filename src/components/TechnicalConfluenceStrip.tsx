import React from 'react';
import { Activity, BarChart3, Flame, Gauge, Target, TrendingUp } from 'lucide-react';
import { AssetSymbol, GexAnalysis } from '../types';
import { ASSETS, fmtPct, fmtPrice, fmtUsdCompact } from '../lib/format';

interface Props {
  asset: AssetSymbol;
  analysis: GexAnalysis;
}

export const TechnicalConfluenceStrip: React.FC<Props> = ({ asset, analysis }) => {
  const cfg = ASSETS[asset];
  const t = analysis.technicals;

  const items = [
    {
      label: '15m Trend (EMA 9/21)',
      value: t.trend,
      sub:
        t.ema9 && t.ema21
          ? `${fmtPrice(t.ema9, asset)} / ${fmtPrice(t.ema21, asset)}`
          : '—',
      color:
        t.trend === 'BULLISH'
          ? 'text-emerald-400'
          : t.trend === 'BEARISH'
          ? 'text-rose-400'
          : 'text-amber-300',
      icon: TrendingUp,
    },
    {
      label: 'RSI (14) · 15m',
      value: t.rsi14 != null ? t.rsi14.toFixed(1) : '—',
      sub:
        t.rsi14 == null
          ? '—'
          : t.rsi14 > 70
          ? 'Overbought'
          : t.rsi14 < 30
          ? 'Oversold'
          : t.rsi14 > 55
          ? 'Bullish momentum'
          : t.rsi14 < 45
          ? 'Bearish momentum'
          : 'Neutral zone',
      color:
        t.rsi14 == null
          ? 'text-slate-300'
          : t.rsi14 > 70
          ? 'text-rose-400'
          : t.rsi14 < 30
          ? 'text-emerald-400'
          : 'text-white',
      icon: Gauge,
    },
    {
      label: 'ATR (14) · 15m',
      value: t.atr14 != null ? fmtPrice(t.atr14, asset) : '—',
      sub: t.atrPct != null ? `${t.atrPct.toFixed(2)}% per bar` : '—',
      color: 'text-sky-300',
      icon: Activity,
    },
    {
      label: 'Put / Call Ratio (OI)',
      value: analysis.pcrOi.toFixed(2),
      sub: `Vol PCR: ${analysis.pcrVol.toFixed(2)}`,
      color:
        analysis.pcrOi > 1.1
          ? 'text-rose-300'
          : analysis.pcrOi < 0.7
          ? 'text-emerald-300'
          : 'text-slate-100',
      icon: BarChart3,
    },
    {
      label: 'Perp Funding Rate',
      value: fmtPct(analysis.fundingRatePct, 4),
      sub: `OI: ${fmtUsdCompact(analysis.perpOiUsd)}`,
      color:
        analysis.fundingRatePct > 0.02
          ? 'text-amber-300'
          : analysis.fundingRatePct < 0
          ? 'text-rose-300'
          : 'text-emerald-300',
      icon: Flame,
    },
    {
      label: '15m Momentum (1h / 4h)',
      value: `${fmtPct(t.change1hPct, 2)}`,
      sub: `4h: ${fmtPct(t.change4hPct, 2)} · Vol ${t.relVolume?.toFixed(2) ?? '—'}×`,
      color: (t.change1hPct ?? 0) >= 0 ? 'text-emerald-400' : 'text-rose-400',
      icon: Target,
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <div
            key={item.label}
            className={`${cfg.cardClass} rounded-xl px-3 py-2.5 transition hover:border-white/20`}
          >
            <div className="mb-1 flex items-center gap-1.5 text-[10px] font-medium text-slate-400">
              <Icon className="h-3 w-3 shrink-0" style={{ color: cfg.accentHex }} />
              <span className="truncate">{item.label}</span>
            </div>
            <div className={`font-mono-num text-sm font-bold ${item.color}`}>{item.value}</div>
            <div className="mt-0.5 truncate font-mono-num text-[10px] text-slate-500">{item.sub}</div>
          </div>
        );
      })}
    </div>
  );
};
