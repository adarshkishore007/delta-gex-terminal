import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, RefreshCw } from 'lucide-react';
import {
  AssetSymbol,
  BacktestSummary,
  CandlePoint,
  CandleResolution,
  DealerMode,
  GexAnalysis,
  GexSnapshot,
  GexWeightMode,
  LoggedTrade,
  MarketBundle,
  RoutePage,
} from './types';
import { ASSET_ORDER, fmtUtcStamp } from './lib/format';
import {
  fetchAssetMarketBundle,
  fetchCandlesOnly,
  fetchHistorical4hYear,
} from './lib/deltaApi';
import { analyzeGex } from './lib/gexEngine';
import { loadSnapshots, saveSnapshot } from './lib/snapshots';
import {
  buildLoggedTrade,
  closeTradeManually,
  deleteTradeFromJournal,
  evaluateJournalWithLive,
  loadJournal,
  maybeAutoLogPrimarySetup,
  saveJournal,
} from './lib/tradeJournal';
import { DEFAULT_BACKTEST_CONFIG, runGexBacktest } from './lib/backtestEngine';
import { TopNav } from './components/TopNav';
import { StrategyGuideModal } from './components/StrategyGuideModal';
import { OverviewPage } from './pages/OverviewPage';
import { BtcDeskPage } from './pages/BtcDeskPage';
import { EthDeskPage } from './pages/EthDeskPage';
import { XautDeskPage } from './pages/XautDeskPage';
import { PrimarySetupsPage } from './pages/PrimarySetupsPage';
import { BacktestPage } from './pages/BacktestPage';
import { OrderflowPage } from './pages/OrderflowPage';
import { OptionsLabPage, type OptionsLabPreset } from './pages/OptionsLabPage';
import { StrategyLibraryPage } from './pages/StrategyLibraryPage';
import { SmartMoneyPage } from './pages/SmartMoneyPage';
import { ConfluenceBuilderPage } from './pages/ConfluenceBuilderPage';
import { TradeHubPage } from './pages/TradeHubPage';
import { fetchLiveBuilderChain, type BuilderLeg } from './lib/confluenceEngine';
import { matchCatalogStrategyToLiveLegs } from './lib/tradeHubEngine';
import type { SmartMoneyAsset } from './lib/smartMoneyEngine';
import type { ExpiryDte } from './lib/optionsLabEngine';
import { STRATEGY_BY_ID, type StrategyId } from './lib/optionsStrategyCatalog';

const VALID_EXPIRIES = new Set<number>([1, 2, 3, 7, 14, 30]);

function parseHashRoute(): RoutePage {
  const h = window.location.hash.replace(/^#\/?/, '').split('?')[0].toLowerCase();
  if (
    h === 'btc' ||
    h === 'eth' ||
    h === 'xaut' ||
    h === 'setups' ||
    h === 'backtest' ||
    h === 'orderflow' ||
    h === 'options-lab' ||
    h === 'strategy-library' ||
    h === 'smart-money' ||
    h === 'confluence' ||
    h === 'trade-hub'
  ) {
    return h;
  }
  return 'overview';
}

export function App() {
  const [route, setRoute] = useState<RoutePage>(() => parseHashRoute());
  const [bundles, setBundles] = useState<Partial<Record<AssetSymbol, MarketBundle>>>({});
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [autoRefreshSec, setAutoRefreshSec] = useState<number>(0);
  const [guideOpen, setGuideOpen] = useState(false);

  // Navigation context for Setups & Backtest pages
  const [setupsInitialAsset, setSetupsInitialAsset] = useState<'ALL' | AssetSymbol>('ALL');
  const [setupsInitialTab, setSetupsInitialTab] = useState<'live' | 'historic'>('live');
  const [backtestInitialAsset, setBacktestInitialAsset] = useState<AssetSymbol>('BTC');
  const [optionsLabPreset, setOptionsLabPreset] = useState<OptionsLabPreset | null>(null);
  const [builderPreset, setBuilderPreset] = useState<{
    asset: SmartMoneyAsset;
    legs: BuilderLeg[];
    nonce: number;
  } | null>(null);
  const presetNonceRef = useRef(0);

  // 1-Year historical 4h candles for backtest & session timing
  const [yearCandles, setYearCandles] = useState<Partial<Record<AssetSymbol, CandlePoint[]>>>({});
  const [yearLoading, setYearLoading] = useState(false);

  // Live Primary Setups Trade Journal (persisted in localStorage)
  const [journal, setJournal] = useState<LoggedTrade[]>(() => loadJournal());

  // Per-asset UI state
  const [expiryMap, setExpiryMap] = useState<Record<AssetSymbol, string>>({
    BTC: 'ALL',
    ETH: 'ALL',
    XAUT: 'ALL',
  });
  const [weightMap, setWeightMap] = useState<Record<AssetSymbol, GexWeightMode>>({
    BTC: 'oi',
    ETH: 'oi',
    XAUT: 'oi',
  });
  const [dealerMap, setDealerMap] = useState<Record<AssetSymbol, DealerMode>>({
    BTC: 'standard',
    ETH: 'standard',
    XAUT: 'standard',
  });
  const [resMap, setResMap] = useState<Record<AssetSymbol, CandleResolution>>({
    BTC: '15m',
    ETH: '15m',
    XAUT: '15m',
  });
  const [snapshotsMap, setSnapshotsMap] = useState<Record<AssetSymbol, GexSnapshot[]>>(() => ({
    BTC: loadSnapshots('BTC'),
    ETH: loadSnapshots('ETH'),
    XAUT: loadSnapshots('XAUT'),
  }));

  const abortRef = useRef<AbortController | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3200);
  }, []);

  const navigate = useCallback((next: RoutePage) => {
    window.location.hash = next === 'overview' ? '#/' : `#/${next}`;
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onHash = () => setRoute(parseHashRoute());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const loadYearHistory = useCallback(async () => {
    setYearLoading(true);
    try {
      const results = await Promise.allSettled(
        ASSET_ORDER.map((sym) => fetchHistorical4hYear(sym))
      );
      const next: Partial<Record<AssetSymbol, CandlePoint[]>> = {};
      results.forEach((r, idx) => {
        if (r.status === 'fulfilled' && r.value.length > 0) {
          next[ASSET_ORDER[idx]] = r.value;
        }
      });
      setYearCandles((prev) => ({ ...prev, ...next }));
    } finally {
      setYearLoading(false);
    }
  }, []);

  // Load 1Y candles in background on mount (powers Backtest, Historic Primary Setups & Real Session Timing!)
  useEffect(() => {
    loadYearHistory();
  }, [loadYearHistory]);

  // Listen for "Open in Builder" actions from any options trade panel (BTC/ETH/XAUT desks, etc.)
  useEffect(() => {
    const onOpenBuilderEvent = (e: Event) => {
      const detail = (e as CustomEvent<{ asset: SmartMoneyAsset; legs: BuilderLeg[] }>).detail;
      if (!detail || !Array.isArray(detail.legs) || detail.legs.length === 0) return;
      presetNonceRef.current += 1;
      setBuilderPreset({
        asset: detail.asset,
        legs: detail.legs,
        nonce: presetNonceRef.current,
      });
      setRoute('confluence');
      window.location.hash = '#/confluence';
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    window.addEventListener('delta:open-builder', onOpenBuilderEvent);
    return () => window.removeEventListener('delta:open-builder', onOpenBuilderEvent);
  }, []);

  const refreshAll = useCallback(async () => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setRefreshing(true);
    setError(null);

    try {
      const results = await Promise.allSettled(
        ASSET_ORDER.map((sym) =>
          fetchAssetMarketBundle(sym, resMap[sym], 160, ctrl.signal)
        )
      );

      const updates: Partial<Record<AssetSymbol, MarketBundle>> = {};
      const errs: string[] = [];

      results.forEach((r, idx) => {
        const sym = ASSET_ORDER[idx];
        if (r.status === 'fulfilled') {
          updates[sym] = r.value;
        } else if (r.reason?.name !== 'AbortError') {
          errs.push(`${sym}: ${r.reason?.message || 'Failed to load'}`);
        }
      });

      if (Object.keys(updates).length) {
        setBundles((prev) => ({ ...prev, ...updates }));

        const freshAnalyses: Partial<Record<AssetSymbol, GexAnalysis>> = {};
        const spotsMap: Partial<Record<AssetSymbol, number>> = {};
        const candlesMap: Partial<Record<AssetSymbol, CandlePoint[]>> = {};

        setSnapshotsMap((prev) => {
          const next = { ...prev };
          for (const [symKey, bundle] of Object.entries(updates)) {
            const sym = symKey as AssetSymbol;
            if (!bundle) continue;
            const snapAnalysis = analyzeGex(bundle, 'ALL', 'oi', 'standard');
            freshAnalyses[sym] = snapAnalysis;
            spotsMap[sym] = snapAnalysis.spot;
            candlesMap[sym] = bundle.candles;
            next[sym] = saveSnapshot(snapAnalysis);
          }
          return next;
        });

        // Auto-evaluate open trades + auto-log new distinct primary setups
        setJournal((prev) => {
          let cur = evaluateJournalWithLive(prev, candlesMap, spotsMap);
          for (const sym of ASSET_ORDER) {
            const a = freshAnalyses[sym];
            if (a) {
              const res = maybeAutoLogPrimarySetup(cur, a);
              cur = res.journal;
            }
          }
          return cur;
        });
      }

      if (errs.length) {
        setError(errs.join(' · '));
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setError((err as Error).message || 'Failed to fetch Delta Exchange data');
      }
    } finally {
      setRefreshing(false);
    }
  }, [resMap]);

  // Initial load on mount
  useEffect(() => {
    refreshAll();
    return () => abortRef.current?.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto-refresh interval
  useEffect(() => {
    if (!autoRefreshSec || autoRefreshSec <= 0) return;
    const id = window.setInterval(() => {
      refreshAll();
    }, autoRefreshSec * 1000);
    return () => window.clearInterval(id);
  }, [autoRefreshSec, refreshAll]);

  // Keyboard shortcut: 'R' to refresh
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        refreshAll();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [refreshAll]);

  // Resolution change: fetch fresh candles for just that pair
  const handleResolutionChange = useCallback(async (asset: AssetSymbol, res: CandleResolution) => {
    setResMap((prev) => ({ ...prev, [asset]: res }));
    try {
      const newCandles = await fetchCandlesOnly(asset, res, 180);
      setBundles((prev) => {
        const cur = prev[asset];
        if (!cur) return prev;
        return {
          ...prev,
          [asset]: { ...cur, candles: newCandles, resolution: res },
        };
      });
    } catch (err) {
      setError(`${asset} candles: ${(err as Error).message}`);
    }
  }, []);

  // Compute full GEX analysis per asset (memoized)
  const analyses = useMemo(() => {
    const map: Partial<Record<AssetSymbol, GexAnalysis>> = {};
    for (const sym of ASSET_ORDER) {
      const b = bundles[sym];
      if (!b) continue;
      map[sym] = analyzeGex(b, expiryMap[sym], weightMap[sym], dealerMap[sym]);
    }
    return map;
  }, [bundles, expiryMap, weightMap, dealerMap]);

  // Overview summaries always use ALL + OI + standard for fair cross-pair comparison
  const summaries = useMemo(() => {
    const map: Partial<Record<AssetSymbol, GexAnalysis>> = {};
    for (const sym of ASSET_ORDER) {
      const b = bundles[sym];
      if (!b) continue;
      map[sym] = analyzeGex(b, 'ALL', 'oi', 'standard');
    }
    return map;
  }, [bundles]);

  // Default 1-year backtests per asset (powers Historic Primary Setups tab & Session Timing!)
  const defaultBacktests = useMemo(() => {
    const map: Partial<Record<AssetSymbol, BacktestSummary>> = {};
    for (const sym of ASSET_ORDER) {
      const cs = yearCandles[sym];
      if (cs && cs.length > 60) {
        map[sym] = runGexBacktest(sym, cs, DEFAULT_BACKTEST_CONFIG);
      }
    }
    return map;
  }, [yearCandles]);

  // Manual trade logging handler
  const handleLogPrimary = useCallback(
    (asset: AssetSymbol) => {
      const analysis = analyses[asset] ?? summaries[asset];
      if (!analysis) return;
      const primary = analysis.tradeSetups.find((s) => s.isPrimary) ?? analysis.tradeSetups[0];
      if (!primary) return;
      const logged = buildLoggedTrade(analysis, primary, 'MANUAL');
      setJournal((prev) => {
        const next = [logged, ...prev];
        saveJournal(next);
        return next;
      });
      showToast(`Logged ${asset} ${primary.direction} primary setup into Trade History!`);
    },
    [analyses, summaries, showToast]
  );

  const handleCloseTrade = useCallback(
    (tradeId: string, closePrice: number) => {
      setJournal((prev) => closeTradeManually(prev, tradeId, closePrice));
      showToast('Trade closed at live spot price.');
    },
    [showToast]
  );

  const handleDeleteTrade = useCallback((tradeId: string) => {
    setJournal((prev) => deleteTradeFromJournal(prev, tradeId));
  }, []);

  const handleClearJournal = useCallback(() => {
    saveJournal([]);
    setJournal([]);
    showToast('Cleared live trade journal.');
  }, [showToast]);

  const openHistoricPrimary = useCallback(
    (asset: 'ALL' | AssetSymbol) => {
      setSetupsInitialAsset(asset);
      setSetupsInitialTab('historic');
      navigate('setups');
    },
    [navigate]
  );

  const openBacktest = useCallback(
    (asset: AssetSymbol) => {
      setBacktestInitialAsset(asset);
      navigate('backtest');
    },
    [navigate]
  );

  const handleSelectStrategyFromLibrary = useCallback(
    (strategyId: StrategyId, preferredAsset?: AssetSymbol, preferredExpiry?: number) => {
      presetNonceRef.current += 1;
      const expiryDte =
        preferredExpiry != null && VALID_EXPIRIES.has(preferredExpiry)
          ? (preferredExpiry as ExpiryDte)
          : undefined;
      setOptionsLabPreset({
        strategyId,
        asset: preferredAsset,
        expiryDte,
        nonce: presetNonceRef.current,
      });
      navigate('options-lab');
    },
    [navigate]
  );

  const handleOpenInBuilder = useCallback(
    (asset: SmartMoneyAsset, legs: BuilderLeg[]) => {
      presetNonceRef.current += 1;
      setBuilderPreset({ asset, legs, nonce: presetNonceRef.current });
      navigate('confluence');
    },
    [navigate]
  );

  const handleOpenCatalogInBuilder = useCallback(
    async (strategyId: StrategyId, preferredAsset?: SmartMoneyAsset) => {
      const asset: SmartMoneyAsset = preferredAsset ?? 'BTC';
      const strategy = STRATEGY_BY_ID[strategyId];
      if (!strategy) return;
      showToast(`Loading live ${asset} chain for ${strategy.shortName}…`);
      try {
        const chain = await fetchLiveBuilderChain(asset);
        const legs = matchCatalogStrategyToLiveLegs(strategy, chain);
        if (!legs.length) {
          showToast(`No live ${asset} option legs matched ${strategy.shortName}.`);
          return;
        }
        presetNonceRef.current += 1;
        setBuilderPreset({ asset, legs, nonce: presetNonceRef.current });
        navigate('confluence');
        showToast(`Loaded ${strategy.shortName} (${legs.length} live legs) in Strategy Builder!`);
      } catch (err) {
        setError(`${asset} builder chain: ${(err as Error).message || 'Failed to load live options'}`);
      }
    },
    [navigate, showToast]
  );

  const activeAsset: AssetSymbol | null =
    route === 'btc' ? 'BTC' : route === 'eth' ? 'ETH' : route === 'xaut' ? 'XAUT' : null;
  const activeBundle = activeAsset ? bundles[activeAsset] : bundles.BTC || bundles.ETH || bundles.XAUT;
  const activeAnalysis = activeAsset ? analyses[activeAsset] : null;

  const renderLoadingDesk = (sym: AssetSymbol) => (
    <div className="flex min-h-[70vh] flex-col items-center justify-center gap-3 bg-[#080B10] px-4 text-center">
      <RefreshCw className="h-8 w-8 animate-spin text-amber-400" />
      <h2 className="font-display text-lg font-bold text-white">
        Loading Live {sym} Options Chain & 15m Candles…
      </h2>
      <p className="max-w-md text-xs text-slate-400">
        Connecting to Delta Exchange India public API to compute live Call/Put GEX, Gamma Flip, Support/Resistance & strategy setups.
      </p>
      {error && (
        <div className="mt-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs text-rose-300">
          {error}
        </div>
      )}
    </div>
  );

  return (
    <div className="flex min-h-screen flex-col bg-[#070A0F] text-slate-100">
      <TopNav
        route={route}
        onNavigate={(r) => {
          if (r === 'setups') {
            setSetupsInitialAsset('ALL');
            setSetupsInitialTab('live');
          }
          navigate(r);
        }}
        summaries={summaries}
        onRefresh={refreshAll}
        refreshing={refreshing}
        autoRefreshSec={autoRefreshSec}
        onAutoRefreshChange={setAutoRefreshSec}
        lastUpdated={activeBundle?.fetchedAt ?? null}
        latencyMs={activeBundle?.latencyMs ?? null}
        onOpenGuide={() => setGuideOpen(true)}
        journalCount={journal.length}
      />

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-[#0D131C]/95 px-4 py-2.5 text-xs font-semibold text-emerald-200 shadow-2xl backdrop-blur-md">
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          {toast}
        </div>
      )}

      {error && (
        <div className="mx-auto mt-3 flex w-full max-w-[1600px] items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex flex-1 items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-200">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
            <span className="truncate">{error}</span>
          </div>
          <button
            onClick={refreshAll}
            className="shrink-0 rounded-lg border border-rose-400/40 bg-rose-500/20 px-3 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-500/30"
          >
            Retry
          </button>
        </div>
      )}

      <main className="flex-1">
        {route === 'overview' && (
          <OverviewPage summaries={summaries} onNavigate={navigate} loading={refreshing} />
        )}

        {route === 'btc' &&
          (activeAnalysis && bundles.BTC ? (
            <BtcDeskPage
              analysis={activeAnalysis}
              bundle={bundles.BTC}
              candles={bundles.BTC.candles}
              resolution={resMap.BTC}
              onResolutionChange={(r) => handleResolutionChange('BTC', r)}
              selectedExpiry={expiryMap.BTC}
              onExpiryChange={(e) => setExpiryMap((p) => ({ ...p, BTC: e }))}
              weightMode={weightMap.BTC}
              onWeightChange={(m) => setWeightMap((p) => ({ ...p, BTC: m }))}
              dealerMode={dealerMap.BTC}
              onDealerChange={(m) => setDealerMap((p) => ({ ...p, BTC: m }))}
              snapshots={snapshotsMap.BTC}
              loading={refreshing}
              sessionStats={defaultBacktests.BTC?.sessionStats}
              onLogPrimary={() => handleLogPrimary('BTC')}
              onOpenHistory={() => openHistoricPrimary('BTC')}
              onOpenBacktest={() => openBacktest('BTC')}
            />
          ) : (
            renderLoadingDesk('BTC')
          ))}

        {route === 'eth' &&
          (activeAnalysis && bundles.ETH ? (
            <EthDeskPage
              analysis={activeAnalysis}
              bundle={bundles.ETH}
              candles={bundles.ETH.candles}
              resolution={resMap.ETH}
              onResolutionChange={(r) => handleResolutionChange('ETH', r)}
              selectedExpiry={expiryMap.ETH}
              onExpiryChange={(e) => setExpiryMap((p) => ({ ...p, ETH: e }))}
              weightMode={weightMap.ETH}
              onWeightChange={(m) => setWeightMap((p) => ({ ...p, ETH: m }))}
              dealerMode={dealerMap.ETH}
              onDealerChange={(m) => setDealerMap((p) => ({ ...p, ETH: m }))}
              snapshots={snapshotsMap.ETH}
              loading={refreshing}
              sessionStats={defaultBacktests.ETH?.sessionStats}
              onLogPrimary={() => handleLogPrimary('ETH')}
              onOpenHistory={() => openHistoricPrimary('ETH')}
              onOpenBacktest={() => openBacktest('ETH')}
            />
          ) : (
            renderLoadingDesk('ETH')
          ))}

        {route === 'xaut' &&
          (activeAnalysis && bundles.XAUT ? (
            <XautDeskPage
              analysis={activeAnalysis}
              bundle={bundles.XAUT}
              candles={bundles.XAUT.candles}
              resolution={resMap.XAUT}
              onResolutionChange={(r) => handleResolutionChange('XAUT', r)}
              selectedExpiry={expiryMap.XAUT}
              onExpiryChange={(e) => setExpiryMap((p) => ({ ...p, XAUT: e }))}
              weightMode={weightMap.XAUT}
              onWeightChange={(m) => setWeightMap((p) => ({ ...p, XAUT: m }))}
              dealerMode={dealerMap.XAUT}
              onDealerChange={(m) => setDealerMap((p) => ({ ...p, XAUT: m }))}
              snapshots={snapshotsMap.XAUT}
              loading={refreshing}
              sessionStats={defaultBacktests.XAUT?.sessionStats}
              onLogPrimary={() => handleLogPrimary('XAUT')}
              onOpenHistory={() => openHistoricPrimary('XAUT')}
              onOpenBacktest={() => openBacktest('XAUT')}
            />
          ) : (
            renderLoadingDesk('XAUT')
          ))}

        {route === 'setups' && (
          <PrimarySetupsPage
            key={`${setupsInitialAsset}-${setupsInitialTab}`}
            journal={journal}
            onCloseTrade={handleCloseTrade}
            onDeleteTrade={handleDeleteTrade}
            onClearJournal={handleClearJournal}
            onLogCurrentPrimary={handleLogPrimary}
            summaries={summaries}
            backtests={defaultBacktests}
            backtestLoading={yearLoading}
            onLoadBacktests={loadYearHistory}
            onOpenBacktestPage={openBacktest}
            initialAsset={setupsInitialAsset}
            initialTab={setupsInitialTab}
          />
        )}

        {route === 'backtest' && (
          <BacktestPage
            key={backtestInitialAsset}
            initialAsset={backtestInitialAsset}
            yearCandles={yearCandles}
            loading={yearLoading}
            onReload={loadYearHistory}
            onOpenHistoricPrimary={openHistoricPrimary}
          />
        )}

        {route === 'orderflow' && (
          <OrderflowPage
            yearCandles={yearCandles}
            yearLoading={yearLoading}
            onReloadYear={loadYearHistory}
          />
        )}

        {route === 'options-lab' && (
          <OptionsLabPage
            initialPreset={optionsLabPreset}
            onOpenLibrary={() => navigate('strategy-library')}
          />
        )}

        {route === 'strategy-library' && (
          <StrategyLibraryPage
            onSelectStrategy={handleSelectStrategyFromLibrary}
            onOpenInBuilder={handleOpenCatalogInBuilder}
          />
        )}

        {route === 'smart-money' && (
          <SmartMoneyPage onOpenInBuilder={handleOpenInBuilder} />
        )}

        {route === 'confluence' && (
          <ConfluenceBuilderPage
            initialAsset={builderPreset?.asset}
            initialBuilderLegs={builderPreset?.legs ?? null}
            initialTab={builderPreset ? 'builder' : 'confluence'}
            nonce={builderPreset?.nonce}
          />
        )}

        {route === 'trade-hub' && (
          <TradeHubPage onOpenInBuilder={handleOpenInBuilder} />
        )}
      </main>

      <footer className="border-t border-white/10 bg-[#06090D] px-4 py-3 text-[11px] text-slate-500 sm:px-6">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-2">
          <div>
            Data source: <span className="text-slate-300">Delta Exchange India Public REST API</span> ·{' '}
            Snapshot <span className="font-mono-num text-slate-300">{fmtUtcStamp(activeBundle?.asOf)}</span> · Shortcut: Press{' '}
            <kbd className="rounded border border-white/15 bg-white/5 px-1.5 py-0.5 font-mono-num text-[10px] text-slate-300">
              R
            </kbd>{' '}
            to refresh
          </div>
          <div className="text-slate-500">
            Analytical GEX estimates assume standard dealer positioning (+Calls / −Puts). Not financial advice.
          </div>
        </div>
      </footer>

      <StrategyGuideModal open={guideOpen} onClose={() => setGuideOpen(false)} />
    </div>
  );
}

export default App;
