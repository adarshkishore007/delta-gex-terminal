import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  IPriceLine,
  ISeriesApi,
  LineStyle,
  SeriesMarker,
  Time,
  createChart,
  createSeriesMarkers,
} from 'lightweight-charts';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Eye, Layers, Waves } from 'lucide-react';
import { AssetSymbol, CandlePoint } from '../types';
import { ASSETS, fmtPrice } from '../lib/format';
import { OrderflowAnalysis } from '../lib/orderflowEngine';

interface Props {
  asset: AssetSymbol;
  candles: CandlePoint[];
  analysis: OrderflowAnalysis;
  resolutionLabel: string;
  loading?: boolean;
}

export const OrderflowChart: React.FC<Props> = ({
  asset,
  candles,
  analysis,
  resolutionLabel,
  loading = false,
}) => {
  const cfg = ASSETS[asset];
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<ReturnType<typeof createChart> | null>(null);
  const candleRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const volRef = useRef<ISeriesApi<'Histogram'> | null>(null);
  const markersApiRef = useRef<ReturnType<typeof createSeriesMarkers<Time>> | null>(null);
  const linesRef = useRef<IPriceLine[]>([]);

  const [showBigVol, setShowBigVol] = useState(true);
  const [showAbsMarkers, setShowAbsMarkers] = useState(true);
  const [showZones, setShowZones] = useState(true);
  const [hoverBar, setHoverBar] = useState<CandlePoint | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const chart = createChart(el, {
      layout: {
        background: { type: ColorType.Solid, color: 'transparent' },
        textColor: '#94A3B8',
        fontFamily: '"JetBrains Mono", monospace',
        fontSize: 11,
      },
      grid: {
        vertLines: { color: 'rgba(148,163,184,0.06)' },
        horzLines: { color: 'rgba(148,163,184,0.06)' },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: 'rgba(148,163,184,0.35)', width: 1, style: LineStyle.Dashed },
        horzLine: { color: 'rgba(148,163,184,0.35)', width: 1, style: LineStyle.Dashed },
      },
      rightPriceScale: {
        borderColor: 'rgba(148,163,184,0.14)',
        scaleMargins: { top: 0.08, bottom: 0.25 },
      },
      timeScale: {
        borderColor: 'rgba(148,163,184,0.14)',
        timeVisible: true,
        secondsVisible: false,
      },
      height: 450,
      width: el.clientWidth || 800,
    });

    const cs = chart.addSeries(CandlestickSeries, {
      upColor: '#10B981',
      downColor: '#F43F5E',
      borderVisible: false,
      wickUpColor: '#10B981',
      wickDownColor: '#F43F5E',
      priceFormat: {
        type: 'price',
        precision: cfg.priceDecimals,
        minMove: cfg.priceDecimals === 0 ? 1 : 0.01,
      },
    });

    const vs = chart.addSeries(HistogramSeries, {
      priceFormat: { type: 'volume' },
      priceScaleId: 'vol',
    });
    chart.priceScale('vol').applyOptions({
      scaleMargins: { top: 0.78, bottom: 0 },
    });

    const markersApi = createSeriesMarkers(cs, []);

    chart.subscribeCrosshairMove((param) => {
      if (!param.time || !param.seriesData.has(cs)) {
        setHoverBar(null);
        return;
      }
      const d = param.seriesData.get(cs) as
        | { open: number; high: number; low: number; close: number }
        | undefined;
      if (d) {
        setHoverBar({
          time: Number(param.time),
          open: d.open,
          high: d.high,
          low: d.low,
          close: d.close,
          volume: 0,
        });
      }
    });

    chartRef.current = chart;
    candleRef.current = cs;
    volRef.current = vs;
    markersApiRef.current = markersApi;

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.floor(entry.contentRect.width);
        if (w > 0) chart.applyOptions({ width: w });
      }
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      linesRef.current = [];
      chart.remove();
      chartRef.current = null;
      candleRef.current = null;
      volRef.current = null;
      markersApiRef.current = null;
    };
  }, [asset, cfg.priceDecimals]);

  // Populate candles & highlighted big-volume histogram
  useEffect(() => {
    const cs = candleRef.current;
    const vs = volRef.current;
    if (!cs || !vs || !candles.length) return;

    const spikeSet = new Set(analysis.spikes.map((s) => s.time));
    const absMap = new Map(analysis.absorptionZones.map((z) => [z.time, z.type]));

    cs.setData(
      candles.map((c) => ({
        time: c.time as Time,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
      }))
    );

    vs.setData(
      candles.map((c) => {
        const abs = absMap.get(c.time);
        const isSpike = spikeSet.has(c.time);
        let color = c.close >= c.open ? 'rgba(16,185,129,0.22)' : 'rgba(244,63,94,0.22)';
        if (showAbsMarkers && abs === 'BULLISH') color = '#10B981';
        else if (showAbsMarkers && abs === 'BEARISH') color = '#F43F5E';
        else if (showBigVol && isSpike) color = '#F59E0B';
        return { time: c.time as Time, value: c.volume, color };
      })
    );

    // Build sorted series markers
    const markers: SeriesMarker<Time>[] = [];
    if (showAbsMarkers) {
      for (const z of analysis.absorptionZones) {
        markers.push({
          time: z.time as Time,
          position: z.type === 'BULLISH' ? 'belowBar' : 'aboveBar',
          color: z.type === 'BULLISH' ? '#10B981' : '#F43F5E',
          shape: z.type === 'BULLISH' ? 'arrowUp' : 'arrowDown',
          text: z.type === 'BULLISH' ? `ABS ${z.volRatio}x` : `ABS ${z.volRatio}x`,
        });
      }
    }
    if (showBigVol) {
      const absTimes = new Set(analysis.absorptionZones.map((z) => z.time));
      for (const sp of analysis.spikes.slice(0, 28)) {
        if (absTimes.has(sp.time)) continue;
        markers.push({
          time: sp.time as Time,
          position: sp.side === 'BUY_SPIKE' ? 'belowBar' : 'aboveBar',
          color: '#FBBF24',
          shape: 'circle',
          text: `${sp.ratio}x`,
        });
      }
    }
    markers.sort((a, b) => Number(a.time) - Number(b.time));
    markersApiRef.current?.setMarkers(markers);

    chartRef.current?.timeScale().fitContent();
  }, [candles, analysis.spikes, analysis.absorptionZones, showBigVol, showAbsMarkers]);

  // Draw horizontal boundaries for active Bullish & Bearish Absorption Zones
  useEffect(() => {
    const cs = candleRef.current;
    if (!cs) return;
    for (const pl of linesRef.current) {
      try {
        cs.removePriceLine(pl);
      } catch {
        // ignore
      }
    }
    linesRef.current = [];
    if (!showZones) return;

    const add = (price: number, color: string, title: string, style: LineStyle) => {
      const line = cs.createPriceLine({
        price,
        color,
        lineWidth: 2,
        lineStyle: style,
        axisLabelVisible: true,
        title,
      });
      linesRef.current.push(line);
    };

    if (analysis.activeBullishZone) {
      add(analysis.activeBullishZone.zoneHigh, 'rgba(16,185,129,0.85)', 'BID ABS HIGH', LineStyle.Solid);
      add(analysis.activeBullishZone.zoneLow, 'rgba(16,185,129,0.55)', 'BID ABS LOW', LineStyle.Dashed);
    }
    if (analysis.activeBearishZone) {
      add(analysis.activeBearishZone.zoneHigh, 'rgba(244,63,94,0.85)', 'ASK ABS HIGH', LineStyle.Solid);
      add(analysis.activeBearishZone.zoneLow, 'rgba(244,63,94,0.55)', 'ASK ABS LOW', LineStyle.Dashed);
    }
  }, [analysis.activeBullishZone, analysis.activeBearishZone, showZones]);

  // Downsample CVD & OI series slightly for crisp Recharts rendering
  const cvdOiData = useMemo(() => {
    const src = analysis.bars;
    if (src.length <= 240) return src;
    const step = Math.ceil(src.length / 220);
    return src.filter((_, idx) => idx % step === 0 || idx === src.length - 1);
  }, [analysis.bars]);

  const activeBar = hoverBar ?? candles[candles.length - 1] ?? null;

  return (
    <div className="space-y-3">
      {/* Main 1-Week+ Absorption Candlestick Chart */}
      <div className="rounded-2xl border border-white/10 bg-[#0C1118]/90 p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-8 w-8 items-center justify-center rounded-xl border"
              style={{ backgroundColor: cfg.accentSoft, borderColor: `${cfg.accentHex}55` }}
            >
              <Waves className="h-4 w-4" style={{ color: cfg.accentHex }} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-display text-sm font-bold text-white">
                  {cfg.perpSymbol} Live Orderflow & Absorption Chart
                </h3>
                <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono-num text-[10px] font-semibold text-amber-200">
                  {resolutionLabel} · {candles.length} bars
                </span>
                {loading && (
                  <span className="text-[10px] text-amber-300 animate-pulse-soft">Syncing…</span>
                )}
              </div>
              {activeBar && (
                <div className="flex flex-wrap items-center gap-2.5 font-mono-num text-[11px] text-slate-400">
                  <span>O <b className="text-slate-200">{fmtPrice(activeBar.open, asset)}</b></span>
                  <span>H <b className="text-emerald-300">{fmtPrice(activeBar.high, asset)}</b></span>
                  <span>L <b className="text-rose-300">{fmtPrice(activeBar.low, asset)}</b></span>
                  <span>
                    C{' '}
                    <b className={activeBar.close >= activeBar.open ? 'text-emerald-400' : 'text-rose-400'}>
                      {fmtPrice(activeBar.close, asset)}
                    </b>
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={() => setShowAbsMarkers((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                showAbsMarkers
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                  : 'border-white/10 bg-black/25 text-slate-500'
              }`}
            >
              <Eye className="h-3 w-3" /> Absorption
            </button>
            <button
              onClick={() => setShowBigVol((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                showBigVol
                  ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                  : 'border-white/10 bg-black/25 text-slate-500'
              }`}
            >
              Big Vol
            </button>
            <button
              onClick={() => setShowZones((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                showZones
                  ? 'border-sky-500/40 bg-sky-500/15 text-sky-300'
                  : 'border-white/10 bg-black/25 text-slate-500'
              }`}
            >
              <Layers className="h-3 w-3" /> Zones
            </button>
          </div>
        </div>

        <div className="relative w-full overflow-hidden rounded-xl border border-white/5 bg-black/30">
          <div ref={containerRef} style={{ height: 450 }} className="w-full" />
          {!candles.length && (
            <div className="absolute inset-0 flex items-center justify-center text-sm text-slate-400">
              Fetching 1-week live OHLCV candles from Delta Exchange…
            </div>
          )}
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="text-emerald-400">▲</span> Bullish Bid Absorption (sells absorbed)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="text-rose-400">▼</span> Bearish Ask Absorption (buys absorbed)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="text-amber-400">●</span> Big Volume Spike (amber bar)
          </span>
        </div>
      </div>

      {/* Synchronized CVD & Open Interest Sub-Chart */}
      <div className="rounded-2xl border border-white/10 bg-[#0C1118]/90 p-4">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="font-display text-sm font-semibold text-white">
              1-Week Cumulative Volume Delta (CVD Proxy) & Open Interest (OI)
            </h4>
            <p className="text-[11px] text-slate-400">
              Real Delta Exchange <code className="text-cyan-300">OI:{cfg.perpSymbol}</code> history overlaid against signed volume delta proxy
            </p>
          </div>
          <div className="flex items-center gap-3 text-[11px]">
            <span className="inline-flex items-center gap-1.5 text-cyan-300">
              <span className="h-2 w-2 rounded-full bg-cyan-400" /> CVD Proxy
            </span>
            <span className="inline-flex items-center gap-1.5 text-amber-300">
              <span className="h-2 w-2 rounded-full bg-amber-400" /> OI ({asset})
            </span>
          </div>
        </div>

        <div className="h-[220px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={cvdOiData} margin={{ top: 8, right: 10, left: 0, bottom: 4 }}>
              <defs>
                <linearGradient id={`cvdGrad-${asset}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#22D3EE" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#22D3EE" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.08)" vertical={false} />
              <XAxis
                dataKey="dateShort"
                tick={{ fill: '#94A3B8', fontSize: 10, fontFamily: 'JetBrains Mono' }}
                minTickGap={45}
              />
              <YAxis
                yAxisId="cvd"
                tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`}
                tick={{ fill: '#22D3EE', fontSize: 10, fontFamily: 'JetBrains Mono' }}
                width={52}
              />
              <YAxis
                yAxisId="oi"
                orientation="right"
                domain={['auto', 'auto']}
                tickFormatter={(v) => Number(v).toFixed(0)}
                tick={{ fill: '#FBBF24', fontSize: 10, fontFamily: 'JetBrains Mono' }}
                width={54}
              />
              <ReferenceLine yAxisId="cvd" y={0} stroke="rgba(148,163,184,0.2)" />
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const b = payload[0].payload;
                  return (
                    <div className="rounded-xl border border-white/15 bg-[#0D1118]/95 p-2.5 font-mono-num text-[11px] shadow-xl">
                      <div className="mb-1 font-bold text-white">{b.dateShort} UTC</div>
                      <div className="text-slate-300">Price: {fmtPrice(b.close, asset)}</div>
                      <div className="text-cyan-300">CVD: {Math.round(b.cvd).toLocaleString()}</div>
                      <div className="text-amber-300">
                        OI: {b.oi != null ? `${b.oi.toFixed(1)} ${asset}` : '—'}
                        {b.oiChangePct != null && ` (${b.oiChangePct >= 0 ? '+' : ''}${b.oiChangePct.toFixed(2)}%)`}
                      </div>
                    </div>
                  );
                }}
              />
              <Area
                yAxisId="cvd"
                type="monotone"
                dataKey="cvd"
                stroke="#22D3EE"
                strokeWidth={1.8}
                fill={`url(#cvdGrad-${asset})`}
              />
              <Line
                yAxisId="oi"
                type="monotone"
                dataKey="oi"
                stroke="#FBBF24"
                strokeWidth={1.8}
                dot={false}
                connectNulls
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};
