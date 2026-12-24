# Tummala Markets — Vijay's Stock Tracker

A stock tracker with live quotes, interactive charts, a watchlist and a portfolio view.
Built with Next.js (App Router), Tailwind CSS, SWR and TradingView Lightweight Charts.

## Features

- **Markets** – index strip (S&P 500, Dow, Nasdaq, VIX, oil, gold, Bitcoin…), watchlist with
  intraday sparklines, top gainers / losers / most active, and market news.
- **Quote pages** – live price with pre/post-market, line and candlestick charts from 1 day to
  all-time with volume, key statistics, company profile and related news.
- **Portfolio** – add the shares you own to see market value, day change, total return and
  allocation.

Quotes refresh every few seconds while the tab is open. The watchlist and holdings are stored in
the browser (`localStorage`), so they are per device for now.

## Development

```bash
npm install
npm run dev
```

Then open http://localhost:3000.

## Data source

All market data is fetched server-side in `src/lib/yahoo.ts` from Yahoo Finance's public,
unofficial JSON endpoints and exposed to the UI through `/api/*` routes. No API key is needed,
but the endpoints are undocumented and can rate-limit or block cloud hosts. To switch to a keyed
provider (Finnhub, Twelve Data, Polygon…), reimplement the functions exported from that file —
nothing else needs to change.

## Deploying

Import the repository into Vercel; it is detected as a Next.js project and needs no configuration
or environment variables.
