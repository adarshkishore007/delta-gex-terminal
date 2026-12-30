# Delta GEX Terminal

A live **Gamma Exposure (GEX)**, **Orderflow**, **Absorption**, and **1-Year Backtest** web terminal for **BTC**, **ETH**, and **XAUT** powered by the public **Delta Exchange India REST API**.

## Features

- **Dedicated Trading Desks** (each with its own route, theme, and layout):
  - **Overview (`#/`)** — Cross-pair command matrix comparing BTC, ETH, and XAUT (spot, gamma regime, Net GEX, Call/Put Walls, Gamma Flip, 1D expected move, and top setup preview).
  - **BTC Desk (`#/btc`)** — *Amber Macro Wall Terminal* with 15m TradingView chart, Pin/Vol Risk gauges, Key Levels Ladder, GEX Histogram, Spot Shock Simulator, Expiry Breakdown, and Gamma Heatmap.
  - **ETH Desk (`#/eth`)** — *Indigo/Cyan Volatility & Skew Lab* featuring IV Smile & 25Δ Put/Call Skew chart, hedging flow estimator, dual-column analytics, and vertical strategy playbook.
  - **XAUT Desk (`#/xaut`)** — *Gold Bullion Gamma Vault* with Put Floor ↔ Call Ceiling Channel Visualizer, Call/Put OI balance bar, and `16:00Z` settlement timing.
- **Primary Setups & PnL Journal (`#/setups`)**:
  - **Live Journal** (auto-logged + manual one-click logging, stored in `localStorage`) evaluated against live 15m candles with Total Net/Realized/Unrealized PnL, Win Rate, Profit Factor, Avg R, and CSV export.
  - **1Y Historic Primary Setups** generated over real Delta Exchange historical `4h` candles (365d BTC/ETH, 256d XAUT).
- **1-Year GEX Strategy Backtest (`#/backtest`)**:
  - Editable capital, risk % per trade, fee %/side, and strategy filters (`All`, `Primary Only`, `Positive-γ`, `Negative-γ`).
  - Equity Curve, Monthly Net PnL histogram, Real Historical Session Volatility table (UTC & IST), full trade ledger, and CSV export.
- **Orderflow, Absorption & Sudden OI/CVD Desk (`#/orderflow`)**:
  - Multi-timeframe live charts: `1m · 1D`, `3m · 3D`, `5m · 3D`, `5m · 7D`, `15m · 7D`, `15m · 14D`, `30m · 14D`, `1h · 30D`.
  - Big volume spike & passive bid/ask absorption detection marked directly on the chart with horizontal active zone boundaries.
  - Live `OI:{SYMBOL}` & CVD proxy sub-chart, sudden OI/CVD alerts feed (`LONG BUILDUP`, `SHORT BUILDUP`, `SHORT COVERING`, `LONG LIQUIDATION`, `BID/ASK ABSORPTION`), and live taker-tagged trade prints (`/v2/trades/{symbol}`).
  - Live **Absorption** & **Big Trades Indicator** trade suggestions plus **1-year backtests** (`Big Trades FOLLOW/FADE`, `Absorption`, and `Compare` tab).
- **Optimal Options Advisor**: Recommends live tradable Delta Exchange options contracts (Directional Buy, Wall Theta Harvest, and Gamma Flip Straddle) paired with UTC/IST volatility windows.
- **Live Controls**: Built-in Node proxy (`server.mjs` → `/api/delta/*`) avoiding CORS, Refresh button (`R` shortcut), Auto-Refresh timer, CSV exports, and Strategy Guide modal.

## Tech Stack

- **React 19 + TypeScript + Vite 8 + Tailwind CSS v4**
- **TradingView Lightweight Charts v5** (candlesticks, volume spikes, markers, horizontal price lines)
- **Recharts v3** (GEX histograms, Spot Shock curve, IV Smile, Equity curves, Monthly PnL, CVD/OI overlay)
- **Node.js HTTP proxy (`server.mjs`)** for production serving and `/api/delta/*` forwarding

## Quick Start

```bash
npm install
npm run build
npm start
```

Open `http://localhost:4173` in your browser.

For development with hot reload:

```bash
npm run dev
```

## Disclaimer

This tool is for educational and analytical research only and does not constitute financial advice. Standard GEX estimates assume dealers are net long calls and short puts. Historical 1-year backtests use real Delta Exchange OHLCV candles with lookahead-free proxy levels because historical archived options-chain OI/gamma snapshots are not exposed by the public API.
