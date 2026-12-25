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

Quotes refresh every few seconds while the tab is open.

## Accounts

The whole site is behind a login. Each account has its own watchlist and portfolio, stored on the
server, so they follow the person to any device and are never visible to another account.

- Creating an account needs an invite code. The code is **not** in this repository: it is read
  from the `SIGNUP_CODE` environment variable.
- Passwords are stored only as salted scrypt hashes. Sessions are signed, HTTP-only cookies.
- Login and signup attempts are rate-limited.

### Required setup (production)

| What | Where | Notes |
|---|---|---|
| Redis database | Vercel project → Storage → Upstash Redis | Sets `KV_REST_API_URL` / `KV_REST_API_TOKEN` (or `UPSTASH_REDIS_REST_*`) automatically |
| `SIGNUP_CODE` | Vercel project → Settings → Environment Variables | The invite code people type to create an account |
| `AUTH_SECRET` (optional) | same place | Session signing key. If unset, one is generated and kept in Redis |

In local development no setup is needed beyond a `.env.local` containing `SIGNUP_CODE=...`;
accounts are then kept in `.data/store.json` (git-ignored).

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
