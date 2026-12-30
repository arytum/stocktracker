# Tummala Markets — Stock Tracker

A stock tracker with live quotes, interactive charts, a watchlist and a portfolio view.
Built with Next.js (App Router), Tailwind CSS and SWR. Charts are drawn by the app's own canvas
renderer.

## Features

- **Markets** – index strip (S&P 500, Dow, Nasdaq, VIX, oil, gold, Bitcoin…), watchlist with
  intraday sparklines, top gainers / losers / most active, and market news.
- **Quote pages** – live price with pre/post-market, line and candlestick charts from 1 day to
  all-time with volume, key statistics, company profile and related news.
- **Portfolio** – add the shares you own to see market value, day change, total return and
  allocation.

Quotes refresh every few seconds while the tab is open.

## Paper trading

Each account can open a simulated trading account (the **Paper Trading** tab): pick a starting
balance, then place market, limit and stop orders with optional take-profit / stop-loss exits.
Short selling, a per-trade commission and 1×/2× leverage are configurable.

- **Options:** an options chain per stock or ETF, buying calls and puts (buy to open, sell to
  close; writing is not supported), market and limit orders, fills at the quoted ask/bid, and
  automatic cash settlement at expiry against the underlying's close.
- Fills are priced on the server from the same market data as the rest of the site; the browser
  never supplies a price.
- There is no background worker. Waiting orders are checked whenever their owner has the site
  open, and on the next visit the engine replays price candles since the last check, so orders
  touched in the meantime still fill.
- Everything is stored per account (`paper:<username>`), alongside the watchlist and portfolio.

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

All market data is fetched server-side in `src/lib/market.ts` and exposed to the UI through
`/api/*` routes. The upstream source is a public but unofficial, undocumented feed: it needs no
API key, but it comes with no licence or uptime guarantee and can rate-limit or block cloud hosts.
To switch to a licensed, keyed provider, reimplement the functions exported from that file —
nothing else needs to change.

## Deploying

Import the repository into Vercel; it is detected as a Next.js project and needs no configuration
or environment variables.
