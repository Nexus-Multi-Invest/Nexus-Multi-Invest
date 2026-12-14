# Market data configuration

Market provider credentials are read only by the Node.js server process. Set these in the deployment environment or a local, untracked `.env` file; never add credentials to HTML or browser JavaScript.

| Environment variable | Used for | Required |
| --- | --- | --- |
| `TWELVEDATA_API_KEY` | Stock and commodity quotes/history; primary provider | For stock and commodity data |
| `FINNHUB_API_KEY` | Stock quote/history fallback and symbol search | Optional fallback |
| `ALPHA_VANTAGE_API_KEY` | Stock and supported commodity quote/history fallback | Optional fallback |
| `COINGECKO_API_KEY` | Higher-limit CoinGecko access | Optional; public endpoints are attempted without it |
| `COINMARKETCAP_API_KEY` | Crypto-listing fallback | Optional |

Stock and commodity listings remain unavailable unless a provider is configured and returns a valid quote. Crypto requests try CoinGecko first, CoinMarketCap when configured, and Binance for explicitly requested supported spot pairs. Missing or failed providers are reported as unavailable; the service does not substitute sample prices.

Market endpoints are under `/api/markets/`. Responses include provider attribution, provider timestamps when supplied, cache/stale indicators, and warnings for partial data. Data freshness and exchange delays depend on the provider plan and exchange entitlements. Stock and commodity data may require licensed access.

The member dashboard and public Market Explorer use these same endpoints. The dashboard links into the same Explorer with the selected market preserved, and both refresh their active market data every two minutes.

Run the focused backend tests with `npm test`. The provider tests use local fixtures and do not establish live upstream connectivity. Live verification requires valid credentials and network access to the selected providers.
