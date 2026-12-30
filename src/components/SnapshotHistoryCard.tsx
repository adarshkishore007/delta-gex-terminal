import React from 'react';
import { History } from 'lucide-react';
import { AssetSymbol, GexSnapshot } from '../types';
import { ASSETS, fmtPrice, fmtTimeShort, fmtUsdCompact } from '../lib/format';

interface Props {
  asset: AssetSymbol;
  snapshots: GexSnapshot[];
}

export const SnapshotHistoryCard: React.FC<Props> = ({ asset, snapshots }) => {
  const cfg = ASSETS[asset];
  const recent = [...snapshots].reverse().slice(0, 6);

  return (
    <div className={`${cfg.cardClass} rounded-2xl p-4`}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <History className="h-4 w-4" style={{ color: cfg.accentHex }} />
          <h3 className="font-display text-sm font-semibold text-white">Refresh Snapshot Log</h3>
        </div>
        <span className="text-[10px] text-slate-400">Stored locally · Tracks wall shifts</span>
      </div>

      {!recent.length ? (
        <p className="text-xs text-slate-500">Refresh periodically to track GEX & wall shifts over time.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full font-mono-num text-[11px]">
            <thead>
              <tr className="border-b border-white/10 text-[10px] uppercase text-slate-500">
                <th className="py-1.5 text-left">Time</th>
                <th className="py-1.5 text-right">Spot</th>
                <th className="py-1.5 text-right">Net GEX</th>
                <th className="py-1.5 text-right">Δ vs Prev</th>
                <th className="py-1.5 text-right">CW / PW</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {recent.map((s, idx) => {
                const prev = recent[idx + 1];
                const diff = prev ? s.netGex - prev.netGex : null;
                return (
                  <tr key={`${s.timestamp}-${idx}`} className="hover:bg-white/[0.03]">
                    <td className="py-1.5 text-slate-300">{fmtTimeShort(s.asOf)}</td>
                    <td className="py-1.5 text-right text-white">{fmtPrice(s.spot, asset)}</td>
                    <td
                      className={`py-1.5 text-right font-semibold ${
                        s.netGex >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {fmtUsdCompact(s.netGex, true)}
                    </td>
                    <td
                      className={`py-1.5 text-right ${
                        diff == null
                          ? 'text-slate-500'
                          : diff >= 0
                          ? 'text-emerald-300'
                          : 'text-rose-300'
                      }`}
                    >
                      {diff == null ? '—' : fmtUsdCompact(diff, true)}
                    </td>
                    <td className="py-1.5 text-right text-slate-300">
                      <span className="text-emerald-300">{fmtPrice(s.callWall, asset)}</span>
                      <span className="mx-1 text-slate-600">/</span>
                      <span className="text-rose-300">{fmtPrice(s.putWall, asset)}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
