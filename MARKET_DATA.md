# Market data configuration and verification

Market-provider credentials are read by the Node.js server only. Configure them in the hosting platform's secret/environment settings and restart the server. `npm start` runs `node server.js`; this repository does not load a local `.env` file. Never put credentials in HTML, browser JavaScript, or tracked files.

## Providers and environment variables

| Environment variable | Used for | Notes |
| --- | --- | --- |
| `TWELVEDATA_API_KEY` | Stock and commodity quotes/history; primary provider | Used for batched stock and commodity quotes. Coverage, exchange licensing, delay, and request quotas depend on the plan. |
| `FINNHUB_API_KEY` | Stock quote/history fallback and symbol search | Ordinary quote coverage is principally US equities; check plan entitlements before relying on international coverage. |
| `ALPHA_VANTAGE_API_KEY` | Stock and supported commodity quote/history fallback | Stock real-time access depends on plan. Commodity quote fallback is limited to single-symbol WTI, Brent, and Natural Gas requests; commodity history is daily. It is not a real-time metals/agriculture feed. |
| `COINGECKO_API_KEY` | CoinGecko market data | Optional for public endpoints; the adapter sends it as `x-cg-demo-api-key`. Endpoint access and quota depend on the selected plan. |
| `COINMARKETCAP_API_KEY` | Crypto-listing fallback | Optional; the adapter sends it as `X-CMC_PRO_API_KEY`. |

Provider documentation and registration:

- [Twelve Data](https://twelvedata.com/docs/)
- [Finnhub](https://api.finnhub.io/docs/api)
- [Alpha Vantage](https://www.alphavantage.co/documentation/)
- [CoinGecko](https://docs.coingecko.com/)
- [CoinMarketCap](https://coinmarketcap.com/api/documentation/v1/)
- [Binance Spot API](https://github.com/binance/binance-spot-api-docs)

Crypto listings use CoinGecko first, CoinMarketCap when configured, and Binance for explicitly requested spot pairs. The Binance adapter does not require credentials, but its fallback is limited to the configured BTC, ETH, SOL, XRP, ADA, DOGE, AVAX, and LINK pairs. Binance spot volume/pairs are not equivalent to a global market-wide listing.

## Runtime and database requirements

The server uses the `@neondatabase/serverless` PostgreSQL client in `lib/db.js` and initializes it from `DATABASE_URL` during module import. A valid database URL is therefore required for normal server startup; do not use a placeholder in deployment. SQL handlers expect existing application tables, including `users`, `trades`, `transactions`, `approvals`, `kyc_submissions`, and `audit_logs`. No schema DDL, migration/bootstrap scripts, or hosting-platform configuration are tracked in this repository. Provision the intended database and schema through the actual hosting/database provider.

The repository does not identify a deployment host. Configure `DATABASE_URL`, `JWT_SECRET`, and market-provider keys through that host's secret manager. The `.env` file mentioned in older setup guidance is not automatically read by the current `npm start` command.

## Data behavior

Market API responses include provider attribution, retrieval time, provider timestamps when supplied, quote currency, cache/stale flags, and partial-result warnings. The market API cache defaults to 60 seconds; individual route TTLs vary. The dashboard, public explorer, homepage, and asset detail quote poll every two minutes. A refreshed page does not make an older cached quote live: cached and stale responses remain identified as such. Stale fallback is limited by `MARKET_DATA_MAX_STALE_MS` (five minutes by default) and requires provider timestamps.

Stock and commodity market status, quote freshness, delay, currency/unit, and exchange licensing depend on the actual provider response and subscription. Alpha Vantage commodity series are daily, not intraday. The UI must continue to show unavailable prices when no valid quote is returned; fixture data is used only by tests and is never a production fallback.

## Verification report — 2026-12-14

This report describes the available development environment, not a production deployment.

### Credentials and host configuration

- No market-provider credential variables were present in the server environment: `TWELVEDATA_API_KEY`, `FINNHUB_API_KEY`, `ALPHA_VANTAGE_API_KEY`, `COINGECKO_API_KEY`, and `COINMARKETCAP_API_KEY`.
- `DATABASE_URL` was not present. Starting `node server.js` without it fails while initializing the database client.
- No deployment manifest or platform configuration was found, so the hosting provider and its secret settings could not be identified.

### DNS and outbound network

- Runtime: Linux, Node.js v26.13.0. `/etc/resolv.conf` uses `168.63.129.16`; the hosting provider is not established by this resolver address alone.
- Node.js DNS lookup returned `ENOTFOUND` for `api.coingecko.com` and `api.binance.com`. `getent` also did not resolve the tested market-provider hosts. `github.com` did resolve.
- Direct DNS queries to `1.1.1.1` and `8.8.8.8` returned `EREFUSED`; TCP 443 probes to those resolver addresses timed out.
- HTTPS requests to CoinGecko and Binance could not resolve their hostnames, so no upstream HTTP status, TLS result, authentication result, or provider response was obtained.
- No resolver, application IP, or TLS-verification setting was changed. The host/container network administrator must confirm the supported DNS and outbound HTTPS configuration.

### API and application checks

- `GET /api/markets/stocks?symbols=AAPL` returned HTTP 503 because no stock provider key was configured.
- `GET /api/markets/commodities?symbols=XAUUSD` returned HTTP 503 because no commodity provider key was configured.
- `GET /api/markets/crypto?symbols=BTCUSDT` returned HTTP 502 (`fetch failed`); CoinGecko listing requests also failed to reach the provider, and CoinMarketCap was not configured.
- No genuine prices, provider timestamps, or live/delayed classifications were verified. Dashboard and explorer checks displayed unavailable quotes rather than fabricated values. Asset-detail checks showed unavailable quote/history and an unavailable TradingView chart when external hosts could not be reached.
- Browser checks exercised all three dashboard watchlist tabs at 390px and 1440px. The expanded list contains 12 commodities and 10 cryptocurrencies; unavailable prices remain `Quote unavailable` with an em dash for change.

### Test distinction and completion status

- Fixture-based suite: `npm test` passed 8/8 tests. These cover normalization, cached responses, fallback behavior, stale-age enforcement, quote reuse across the crypto directory and asset detail, and missing-credential handling; they do not prove live provider connectivity.
- Browser checks verified watchlist switching and unavailable-data behavior. External CDN and TradingView resources were also unreachable, limiting visual verification in this environment.
- Genuine provider tests: **not completed** for Stocks, Commodities, or Crypto. The required provider credentials, DNS/outbound access, and a valid deployment database configuration must be supplied through the hosting environment before live verification and a push to `main`.

### Current-session live recheck — 2026-12-15

- All five provider credential variables were absent. `DATABASE_URL` remains absent as recorded above.
- Node.js DNS lookup returned `ENOTFOUND` for `api.twelvedata.com`, `finnhub.io`, `www.alphavantage.co`, `api.coingecko.com`, `pro-api.coinmarketcap.com`, and `api.binance.com`.
- Direct unauthenticated Binance and CoinGecko market requests also failed with `ENOTFOUND`; no HTTP response, provider timestamp, or genuine market quote was received.
- No stock, commodity, or crypto representative symbol can therefore be marked live-verified in this environment. No DNS workaround, temporary provider IP, or TLS override was applied.
