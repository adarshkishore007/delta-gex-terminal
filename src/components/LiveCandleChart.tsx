import React, { useEffect, useRef, useState } from 'react';
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  IPriceLine,
  ISeriesApi,
  LineStyle,
  Time,
  createChart,
} from 'lightweight-charts';
import { Activity, Eye, EyeOff } from 'lucide-react';
import { AssetSymbol, CandlePoint, CandleResolution, GexAnalysis } from '../types';
import { ASSETS, fmtPrice } from '../lib/format';

interface Props {
  asset: AssetSymbol;
  candles: CandlePoint[];
  analysis: GexAnalysis;
  resolution: CandleResolution;
  onResolutionChange: (res: CandleResolution) => void;
  height?: number;
  loading?: boolean;
}

const RESOLUTIONS: CandleResolution[] = ['1m', '5m', '15m', '30m', '1h', '4h'];

export const LiveCandleChart: React.FC<Props> = ({
  asset,
  candles,
  analysis,
  resolution,
  onResolutionChange,
  height = 410,
  loading = false,
}) => {
  const cfg = ASSETS[asset];
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<ReturnType<typeof createChart> | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const volSeriesRef = useRef<ISeriesApi<'Histogram'> | null>(null);
  const priceLinesRef = useRef<IPriceLine[]>([]);

  const [showWalls, setShowWalls] = useState(true);
  const [showSR, setShowSR] = useState(true);
  const [showEM, setShowEM] = useState(false);
  const [hoverCandle, setHoverCandle] = useState<CandlePoint | null>(null);

  // Initialize chart once per mount/asset theme change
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
        vertLines: { color: 'rgba(148, 163, 184, 0.06)' },
        horzLines: { color: 'rgba(148, 163, 184, 0.06)' },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: 'rgba(148,163,184,0.35)', width: 1, style: LineStyle.Dashed },
        horzLine: { color: 'rgba(148,163,184,0.35)', width: 1, style: LineStyle.Dashed },
      },
      rightPriceScale: {
        borderColor: 'rgba(148,163,184,0.14)',
        scaleMargins: { top: 0.08, bottom: 0.24 },
      },
      timeScale: {
        borderColor: 'rgba(148,163,184,0.14)',
        timeVisible: true,
        secondsVisible: false,
      },
      height,
      width: el.clientWidth || 640,
    });

    const candleSeries = chart.addSeries(CandlestickSeries, {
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

    const volSeries = chart.addSeries(HistogramSeries, {
      priceFormat: { type: 'volume' },
      priceScaleId: 'vol',
    });
    chart.priceScale('vol').applyOptions({
      scaleMargins: { top: 0.8, bottom: 0 },
    });

    chart.subscribeCrosshairMove((param) => {
      if (!param.time || !param.seriesData.has(candleSeries)) {
        setHoverCandle(null);
        return;
      }
      const bar = param.seriesData.get(candleSeries) as
        | { open: number; high: number; low: number; close: number }
        | undefined;
      if (bar) {
        setHoverCandle({
          time: Number(param.time),
          open: bar.open,
          high: bar.high,
          low: bar.low,
          close: bar.close,
          volume: 0,
        });
      }
    });

    chartRef.current = chart;
    candleSeriesRef.current = candleSeries;
    volSeriesRef.current = volSeries;

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.floor(entry.contentRect.width);
        if (w > 0) {
          chart.applyOptions({ width: w });
        }
      }
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      priceLinesRef.current = [];
      chart.remove();
      chartRef.current = null;
      candleSeriesRef.current = null;
      volSeriesRef.current = null;
    };
  }, [asset, cfg.priceDecimals, height]);

  // Update candles data
  useEffect(() => {
    const cs = candleSeriesRef.current;
    const vs = volSeriesRef.current;
    if (!cs || !vs || !candles.length) return;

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
      candles.map((c) => ({
        time: c.time as Time,
        value: c.volume,
        color: c.close >= c.open ? 'rgba(16, 185, 129, 0.24)' : 'rgba(244, 63, 94, 0.24)',
      }))
    );

    chartRef.current?.timeScale().fitContent();
  }, [candles]);

  // Update horizontal GEX price lines
  useEffect(() => {
    const cs = candleSeriesRef.current;
    if (!cs) return;

    for (const pl of priceLinesRef.current) {
      try {
        cs.removePriceLine(pl);
      } catch {
        // ignore stale line
      }
    }
    priceLinesRef.current = [];

    const addLine = (
      price: number | null | undefined,
      color: string,
      title: string,
      style: LineStyle,
      width: 1 | 2 | 3 = 1
    ) => {
      if (price == null || !Number.isFinite(price) || price <= 0) return;
      const line = cs.createPriceLine({
        price,
        color,
        lineWidth: width,
        lineStyle: style,
        axisLabelVisible: true,
        title,
      });
      priceLinesRef.current.push(line);
    };

    if (showWalls) {
      addLine(analysis.callWall?.strike, '#10B981', 'CALL WALL', LineStyle.Solid, 2);
      addLine(analysis.putWall?.strike, '#F43F5E', 'PUT WALL', LineStyle.Solid, 2);
      addLine(analysis.gammaFlip, '#F59E0B', 'γ FLIP', LineStyle.Dashed, 2);
    }

    if (showSR) {
      if (
        analysis.strongestResistance &&
        analysis.strongestResistance.price !== analysis.callWall?.strike
      ) {
        addLine(analysis.strongestResistance.price, '#34D399', 'R1', LineStyle.Dotted, 1);
      }
      if (
        analysis.strongestSupport &&
        analysis.strongestSupport.price !== analysis.putWall?.strike
      ) {
        addLine(analysis.strongestSupport.price, '#FB7185', 'S1', LineStyle.Dotted, 1);
      }
      addLine(analysis.maxPain, '#A78BFA', 'MAX PAIN', LineStyle.SparseDotted, 1);
    }

    if (showEM) {
      addLine(analysis.expectedHigh, '#38BDF8', 'EM+', LineStyle.Dashed, 1);
      addLine(analysis.expectedLow, '#38BDF8', 'EM-', LineStyle.Dashed, 1);
    }
  }, [analysis, showWalls, showSR, showEM]);

  const activeBar = hoverCandle ?? candles[candles.length - 1] ?? null;
  const barUp = activeBar ? activeBar.close >= activeBar.open : true;

  return (
    <div className={`${cfg.cardClass} rounded-2xl p-4`}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div
            className="flex h-7 w-7 items-center justify-center rounded-lg border"
            style={{ backgroundColor: cfg.accentSoft, borderColor: `${cfg.accentHex}44` }}
          >
            <Activity className="h-3.5 w-3.5" style={{ color: cfg.accentHex }} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-display text-sm font-semibold text-white">
                {cfg.perpSymbol} Live Chart
              </h3>
              <span className="rounded bg-white/5 px-1.5 py-0.5 font-mono-num text-[10px] font-medium text-slate-300">
                {resolution.toUpperCase()}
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
                  <b className={barUp ? 'text-emerald-400' : 'text-rose-400'}>
                    {fmtPrice(activeBar.close, asset)}
                  </b>
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Resolution switcher */}
          <div className="flex rounded-lg border border-white/10 bg-black/30 p-0.5">
            {RESOLUTIONS.map((res) => (
              <button
                key={res}
                onClick={() => onResolutionChange(res)}
                className={`rounded-md px-2 py-1 font-mono-num text-[11px] font-medium transition ${
                  resolution === res
                    ? 'bg-white/15 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {res}
              </button>
            ))}
          </div>

          {/* Overlay toggles */}
          <button
            onClick={() => setShowWalls((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
              showWalls
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                : 'border-white/10 bg-black/20 text-slate-500 hover:text-slate-300'
            }`}
            title="Toggle Call Wall, Put Wall & Gamma Flip lines"
          >
            {showWalls ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
            Walls
          </button>
          <button
            onClick={() => setShowSR((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
              showSR
                ? 'border-violet-500/40 bg-violet-500/10 text-violet-300'
                : 'border-white/10 bg-black/20 text-slate-500 hover:text-slate-300'
            }`}
            title="Toggle S1, R1 & Max Pain lines"
          >
            S/R
          </button>
          <button
            onClick={() => setShowEM((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
              showEM
                ? 'border-sky-500/40 bg-sky-500/10 text-sky-300'
                : 'border-white/10 bg-black/20 text-slate-500 hover:text-slate-300'
            }`}
            title="Toggle ATM Expected Move band"
          >
            EM±
          </button>
        </div>
      </div>

      {/* Chart Canvas */}
      <div className="relative w-full overflow-hidden rounded-xl border border-white/5 bg-black/25">
        <div ref={containerRef} style={{ height }} className="w-full" />
        {!candles.length && (
          <div className="absolute inset-0 flex items-center justify-center text-sm text-slate-400">
            Loading live candles from Delta Exchange…
          </div>
        )}
      </div>

      {/* Legend strip */}
      <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-3 bg-emerald-500" /> Call Wall {fmtPrice(analysis.callWall?.strike, asset)}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-3 bg-rose-500" /> Put Wall {fmtPrice(analysis.putWall?.strike, asset)}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-3 border-t border-dashed border-amber-400" /> Gamma Flip {fmtPrice(analysis.gammaFlip, asset)}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-3 border-t border-dotted border-violet-400" /> Max Pain {fmtPrice(analysis.maxPain, asset)}
        </span>
        {analysis.expectedHigh != null && (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-3 border-t border-dashed border-sky-400" /> 1D EM {fmtPrice(analysis.expectedLow, asset)} – {fmtPrice(analysis.expectedHigh, asset)}
          </span>
        )}
      </div>
    </div>
  );
};
