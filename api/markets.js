const CACHE_TTL_MS = Number(process.env.MARKET_DATA_CACHE_TTL_MS) || 60_000;
const cache = new Map();
const normalizedQuoteCache = new Map();
const cryptoQuoteCache = new Map();
const inFlight = new Map();
const requestsByClient = new Map();
const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT = 60;

const COMMODITY_PROVIDER_SYMBOLS = {
  XAUUSD: 'XAU/USD',
  XAGUSD: 'XAG/USD',
  XPTUSD: 'XPT/USD',
  XPDUSD: 'XPD/USD',
  CL: 'WTI',
  BZ: 'BRENT',
  NG: 'NATURAL_GAS',
  HO: 'HEATING_OIL',
  RB: 'GASOLINE',
  ZW: 'WHEAT',
  ZC: 'CORN',
  ZS: 'SOYBEAN',
  ZR: 'RICE',
  KC: 'COFFEE',
  CC: 'COCOA',
  SB: 'SUGAR',
  CT: 'COTTON',
  HG: 'COPPER',
  ALI: 'ALUMINUM',
  NI: 'NICKEL',
  ZNC: 'ZINC',
  LEAD: 'LEAD'
};
const ALPHA_VANTAGE_COMMODITIES = { CL: 'WTI', BZ: 'BRENT', NG: 'NATURAL_GAS' };
const BINANCE_PAIRS_BY_COIN_ID = {
  bitcoin: 'BTCUSDT',
  ethereum: 'ETHUSDT',
  binancecoin: 'BNBUSDT',
  solana: 'SOLUSDT',
  ripple: 'XRPUSDT',
  cardano: 'ADAUSDT',
  tron: 'TRXUSDT',
  dogecoin: 'DOGEUSDT',
  'avalanche-2': 'AVAXUSDT',
  chainlink: 'LINKUSDT'
};
const CONVERSION_BINANCE_PAIRS = new Set(['BTCUSDT', 'ETHUSDT']);
const COIN_DISPLAY_NAMES = {
  bitcoin: 'Bitcoin',
  ethereum: 'Ethereum',
  binancecoin: 'BNB',
  solana: 'Solana',
  ripple: 'XRP',
  cardano: 'Cardano',
  tron: 'TRON',
  dogecoin: 'Dogecoin',
  'avalanche-2': 'Avalanche',
  chainlink: 'Chainlink'
};
const COINMARKETCAP_SLUG_BY_COIN_ID = {
  bitcoin: 'bitcoin',
  ethereum: 'ethereum',
  binancecoin: 'bnb',
  solana: 'solana',
  ripple: 'xrp',
  cardano: 'cardano',
  tron: 'tron',
  dogecoin: 'dogecoin',
  tether: 'tether',
  'usd-coin': 'usd-coin'
};

const COINGECKO_CATEGORIES = {
  bitcoin: 'Bitcoin and major cryptocurrencies',
  ethereum: 'Ethereum ecosystem',
  'wrapped-bitcoin': 'Bitcoin and major cryptocurrencies',
  solana: 'Layer 1 networks',
  binancecoin: 'Layer 1 networks',
  ripple: 'Layer 1 networks',
  cardano: 'Layer 1 networks',
  'avalanche-2': 'Layer 1 networks',
  tron: 'Layer 1 networks',
  polkadot: 'Layer 1 networks',
  chainlink: 'AI and data tokens',
  'matic-network': 'Layer 2 networks',
  arbitrum: 'Layer 2 networks',
  optimism: 'Layer 2 networks',
  'immutable-x': 'Layer 2 networks',
  uniswap: 'DeFi tokens',
  aave: 'DeFi tokens',
  maker: 'DeFi tokens',
  'lido-dao': 'DeFi tokens',
  'the-graph': 'AI and data tokens',
  'fetch-ai': 'AI and data tokens',
  'render-token': 'AI and data tokens',
  tether: 'Stablecoins',
  'usd-coin': 'Stablecoins',
  dai: 'Stablecoins',
  okb: 'Exchange tokens',
  'kucoin-shares': 'Exchange tokens',
  'unus-sed-leo': 'Exchange tokens',
  'the-open-network': 'Layer 1 networks',
  near: 'Layer 1 networks',
  cosmos: 'Layer 1 networks',
  'internet-computer': 'Layer 1 networks',
  aptos: 'Layer 1 networks',
  sui: 'Layer 1 networks',
  dogecoin: 'Meme coins',
  'shiba-inu': 'Meme coins',
  pepe: 'Meme coins',
  floki: 'Meme coins',
  'the-sandbox': 'Gaming and metaverse tokens',
  decentraland: 'Gaming and metaverse tokens',
  'axie-infinity': 'Gaming and metaverse tokens',
  gala: 'Gaming and metaverse tokens'
};

function respond(res, status, payload) {
  if (res.writableEnded) return;
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

function badRequest(message) {
  const error = new Error(message);
  error.status = 400;
  return error;
}

function checkRateLimit(req, res) {
  const client = req.socket?.remoteAddress || 'unknown';
  const now = Date.now();
  const current = requestsByClient.get(client);
  if (!current || now - current.startedAt >= RATE_WINDOW_MS) {
    if (!current && requestsByClient.size >= 10_000) {
      requestsByClient.delete(requestsByClient.keys().next().value);
    }
    requestsByClient.set(client, { startedAt: now, count: 1 });
    return true;
  }
  if (current.count >= RATE_LIMIT) {
    res.setHeader('Retry-After', String(Math.ceil((RATE_WINDOW_MS - (now - current.startedAt)) / 1000)));
    respond(res, 429, { error: 'Market data request limit reached. Retry shortly.' });
    return false;
  }
  current.count += 1;
  return true;
}

async function fetchJson(url, headers = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8_000);
  try {
    const response = await fetch(url, { headers, signal: controller.signal });
    if (!response.ok) {
      const error = new Error(`Provider returned HTTP ${response.status}`);
      error.status = response.status;
      throw error;
    }
    return await response.json();
  } finally {
    clearTimeout(timeout);
  }
}

function cacheKey(req, url, route) {
  return `${route}:${url.searchParams.toString()}`;
}

function storeCache(key, payload, ttlMs) {
  if (!cache.has(key) && cache.size >= 1_000) {
    cache.delete(cache.keys().next().value);
  }
  cache.set(key, { payload, expiresAt: Date.now() + ttlMs });
}

function collectProviderTimestamps(value, timestamps = []) {
  if (Array.isArray(value)) {
    value.forEach((item) => collectProviderTimestamps(item, timestamps));
  } else if (value && typeof value === 'object') {
    for (const key of ['lastUpdatedAt', 'updatedAt', 'time']) {
      const timestamp = Date.parse(value[key] || '');
      if (Number.isFinite(timestamp)) timestamps.push(timestamp);
    }
    Object.values(value).forEach((item) => {
      if (item && typeof item === 'object') collectProviderTimestamps(item, timestamps);
    });
  }
  return timestamps;
}

function markMarketPayloadStale(payload, error) {
  const markRows = (rows) => Array.isArray(rows)
    ? rows.map((row) => row && typeof row === 'object' && typeof row.price === 'number'
      ? { ...row, cached: true, stale: true }
      : row)
    : rows;
  const markets = payload.markets && typeof payload.markets === 'object'
    ? Object.fromEntries(Object.entries(payload.markets).map(([key, market]) => [
      key,
      market && typeof market === 'object'
        ? { ...market, cached: true, stale: true, data: markRows(market.data) }
        : market
    ]))
    : payload.markets;
  return {
    ...payload,
    ...(Array.isArray(payload.data) ? { data: markRows(payload.data) } : {}),
    ...(markets ? { markets } : {}),
    cached: true,
    stale: true,
    warning: `Provider request failed (${error.message}); returning a timestamped stale cached response.`
  };
}

async function cachedResponse(key, ttlMs, loader) {
  const now = Date.now();
  const current = cache.get(key);
  if (current && now < current.expiresAt) {
    return { ...current.payload, cached: true, stale: current.payload.stale === true };
  }
  if (inFlight.has(key)) return inFlight.get(key);

  const request = (async () => {
    try {
      const payload = await loader();
      if (payload.stale !== true) storeCache(key, payload, ttlMs);
      return { ...payload, cached: payload.cached === true, stale: payload.stale === true };
    } catch (error) {
      const timestamps = current?.payload ? collectProviderTimestamps(current.payload) : [];
      const maxStaleAgeMs = Number(process.env.MARKET_DATA_MAX_STALE_MS) || 300_000;
      const age = timestamps.map((timestamp) => Date.now() - timestamp);
      if (current?.payload && age.length && age.every((value) => value >= 0 && value <= maxStaleAgeMs)) {
        return markMarketPayloadStale(current.payload, error);
      }
      throw error;
    } finally {
      inFlight.delete(key);
    }
  })();
  inFlight.set(key, request);
  return request;
}

function numeric(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) return Number(value);
  return null;
}

function changeAmountFromPercent(price, change24h) {
  if (typeof price !== 'number' || typeof change24h !== 'number' || change24h <= -100) return null;
  return price * change24h / (100 + change24h);
}

function isoTime(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return new Date(value > 1e12 ? value : value * 1000).toISOString();
  if (typeof value === 'string' && value.trim()) {
    const raw = value.trim();
    const parsed = /^\d{10,13}$/.test(raw)
      ? Number(raw) * (raw.length === 10 ? 1000 : 1)
      : Date.parse(raw);
    if (Number.isFinite(parsed)) return new Date(parsed).toISOString();
  }
  return null;
}

function normalizeTwelveDataQuote(raw, symbol, market) {
  if (!raw || typeof raw !== 'object' || raw.status === 'error') return null;
  const price = numeric(raw.close ?? raw.price);
  if (price === null || price <= 0) return null;
  return {
    symbol,
    quoteCurrency: raw.currency || raw.currency_code || null,
    price,
    changeAmount: numeric(raw.change),
    change24h: numeric(raw.percent_change ?? raw.change_percent),
    high24h: numeric(raw.high),
    low24h: numeric(raw.low),
    volume24h: numeric(raw.volume),
    marketCap: numeric(raw.market_cap),
    marketStatus: raw.is_market_open === true ? 'open' : raw.is_market_open === false ? 'closed' : 'unknown',
    lastUpdatedAt: isoTime(raw.datetime || raw.timestamp),
    source: 'Twelve Data',
    dataStatus: 'provider-reported',
    delay: 'Check exchange entitlement; delay is determined by the provider plan.',
    market
  };
}

function normalizeFinnhubQuote(raw, symbol) {
  const price = numeric(raw?.c);
  if (price === null || price <= 0) return null;
  return {
    symbol,
    quoteCurrency: null,
    price,
    changeAmount: numeric(raw.d),
    change24h: numeric(raw.dp),
    high24h: numeric(raw.h),
    low24h: numeric(raw.l),
    volume24h: null,
    marketCap: null,
    marketStatus: 'unknown',
    lastUpdatedAt: isoTime(raw.t),
    source: 'Finnhub',
    dataStatus: 'provider-reported',
    delay: 'Real-time or delayed access depends on exchange entitlement.',
    market: 'stocks'
  };
}

function normalizeAlphaVantageQuote(raw, symbol) {
  const quote = raw?.['Global Quote'];
  const price = numeric(quote?.['05. price']);
  if (price === null || price <= 0) return null;
  return {
    symbol,
    quoteCurrency: quote.currency || null,
    price,
    changeAmount: numeric(quote['09. change']),
    change24h: numeric(String(quote['10. change percent'] || '').replace('%', '')),
    high24h: numeric(quote['03. high']),
    low24h: numeric(quote['04. low']),
    volume24h: numeric(quote['06. volume']),
    marketCap: null,
    marketStatus: 'unknown',
    lastUpdatedAt: isoTime(quote['07. latest trading day']),
    source: 'Alpha Vantage',
    dataStatus: 'provider-reported',
    delay: 'Real-time or delayed access depends on provider plan.',
    market: 'stocks'
  };
}

function providersConfigured(market) {
  if (market === 'stocks') {
    return ['TWELVEDATA_API_KEY', 'FINNHUB_API_KEY', 'ALPHA_VANTAGE_API_KEY'].filter((key) => process.env[key]);
  }
  if (market === 'commodities') {
    return ['TWELVEDATA_API_KEY', 'ALPHA_VANTAGE_API_KEY'].filter((key) => process.env[key]);
  }
  return ['CoinGecko public API', ...(process.env.COINMARKETCAP_API_KEY ? ['COINMARKETCAP_API_KEY'] : [])];
}

async function twelveDataQuotes(symbols, market) {
  const apiKey = process.env.TWELVEDATA_API_KEY;
  if (!apiKey) return [];
  const requestSymbols = symbols.map((symbol) => market === 'commodities' ? COMMODITY_PROVIDER_SYMBOLS[symbol] : symbol).filter(Boolean);
  if (!requestSymbols.length) return [];
  const url = new URL('https://api.twelvedata.com/quote');
  url.searchParams.set('symbol', requestSymbols.join(','));
  url.searchParams.set('apikey', apiKey);
  const result = await fetchJson(url, { Accept: 'application/json' });
  const records = Array.isArray(result)
    ? result
    : result && typeof result === 'object' && !('symbol' in result)
      ? Object.values(result)
      : [result];
  return records.map((record, recordIndex) => {
    const recordKey = !Array.isArray(result) && result && typeof result === 'object'
      ? Object.keys(result)[recordIndex]
      : '';
    const providerSymbol = String(record?.symbol || recordKey || '').toUpperCase();
    const index = requestSymbols.findIndex((value) => value.toUpperCase() === providerSymbol);
    const symbol = index >= 0 ? symbols[index] : symbols.length === 1 ? symbols[0] : null;
    return symbol ? normalizeTwelveDataQuote(record, symbol, market) : null;
  }).filter(Boolean);
}

async function finnhubQuote(symbol) {
  if (!process.env.FINNHUB_API_KEY) return null;
  const url = new URL('https://finnhub.io/api/v1/quote');
  url.searchParams.set('symbol', symbol);
  url.searchParams.set('token', process.env.FINNHUB_API_KEY);
  return normalizeFinnhubQuote(await fetchJson(url), symbol);
}

async function alphaVantageStockQuote(symbol) {
  if (!process.env.ALPHA_VANTAGE_API_KEY) return null;
  const url = new URL('https://www.alphavantage.co/query');
  url.searchParams.set('function', 'GLOBAL_QUOTE');
  url.searchParams.set('symbol', symbol);
  url.searchParams.set('apikey', process.env.ALPHA_VANTAGE_API_KEY);
  const payload = await fetchJson(url);
  if (payload.Note || payload.Information || payload['Error Message']) throw new Error('Alpha Vantage rate limit or request error');
  return normalizeAlphaVantageQuote(payload, symbol);
}

async function alphaVantageCommodityQuote(symbol) {
  const functionName = ALPHA_VANTAGE_COMMODITIES[symbol];
  if (!process.env.ALPHA_VANTAGE_API_KEY || !functionName) return null;
  const url = new URL('https://www.alphavantage.co/query');
  url.searchParams.set('function', functionName);
  url.searchParams.set('interval', 'daily');
  url.searchParams.set('apikey', process.env.ALPHA_VANTAGE_API_KEY);
  const payload = await fetchJson(url);
  if (payload.Note || payload.Information || payload['Error Message']) throw new Error('Alpha Vantage rate limit or request error');
  const observations = Array.isArray(payload.data) ? payload.data : [];
  const latest = observations[0];
  const previous = observations[1];
  const price = numeric(latest?.value);
  if (price === null || price <= 0) return null;
  const previousPrice = numeric(previous?.value);
  return {
    symbol,
    quoteCurrency: 'USD',
    price,
    changeAmount: previousPrice ? price - previousPrice : null,
    change24h: previousPrice ? ((price - previousPrice) / previousPrice) * 100 : null,
    high24h: null,
    low24h: null,
    volume24h: null,
    marketCap: null,
    marketStatus: 'unknown',
    lastUpdatedAt: isoTime(latest?.date),
    source: 'Alpha Vantage',
    dataStatus: 'daily-provider-series',
    delay: 'Daily commodity series; not an intraday quote.',
    market: 'commodities'
  };
}

async function fetchMarketQuotes(market, symbols) {
  const configured = providersConfigured(market);
  if (!configured.length) {
    throw new Error(`No ${market} data provider is configured. Add ${market === 'stocks' ? 'TWELVEDATA_API_KEY, FINNHUB_API_KEY, or ALPHA_VANTAGE_API_KEY' : market === 'commodities' ? 'TWELVEDATA_API_KEY or ALPHA_VANTAGE_API_KEY' : 'COINGECKO_API_KEY or COINMARKETCAP_API_KEY'} to the server environment.`);
  }

  let quotes = [];
  const failures = [];
  try {
    quotes = await twelveDataQuotes(symbols, market);
  } catch (error) {
    failures.push(`Twelve Data: ${error.message}`);
  }

  if (market === 'stocks') {
    const alreadyQuoted = new Set(quotes.map((quote) => quote.symbol.toUpperCase()));
    const missing = symbols.filter((symbol) => !alreadyQuoted.has(symbol.toUpperCase()));
    const fallbackSymbols = missing.slice(0, symbols.length === 1 ? 1 : 10);
    for (const symbol of fallbackSymbols) {
      let quote = null;
      for (const [providerName, provider] of [
        ['Finnhub', () => finnhubQuote(symbol)],
        ['Alpha Vantage', () => alphaVantageStockQuote(symbol)]
      ]) {
        try {
          quote = await provider();
          if (quote) break;
        } catch (error) {
          failures.push(`${symbol} ${providerName}: ${error.message}`);
        }
      }
      if (quote) quotes.push(quote);
    }
  }
  if (market === 'commodities') {
    const alreadyQuoted = new Set(quotes.map((quote) => quote.symbol.toUpperCase()));
    const fallbackSymbols = symbols
      .filter((symbol) => ALPHA_VANTAGE_COMMODITIES[symbol] && !alreadyQuoted.has(symbol.toUpperCase()))
      .slice(0, 3);
    for (const symbol of fallbackSymbols) {
      try {
        const quote = await alphaVantageCommodityQuote(symbol);
        if (quote) quotes.push(quote);
      } catch (error) {
        failures.push(`${symbol} Alpha Vantage: ${error.message}`);
      }
    }
  }

  const bySymbol = new Map(quotes.map((quote) => [quote.symbol.toUpperCase(), quote]));
  const missingSymbols = symbols.filter((symbol) => !bySymbol.has(symbol.toUpperCase()));
  if (!quotes.length) {
    const configHint = failures.length ? failures.join('; ') : 'Provider returned no valid quotes for the requested symbols';
    throw new Error(configured.length ? `${configHint}` : `No ${market} data provider is configured`);
  }
  return {
    market,
    source: [...new Set(quotes.map((quote) => quote.source).filter(Boolean))].join(', ') || configured.join(', '),
    providerStatus: missingSymbols.length ? 'partial' : 'available',
    data: symbols.map((symbol) => bySymbol.get(symbol.toUpperCase()) || {
      symbol,
      price: null,
      change24h: null,
      high24h: null,
      low24h: null,
      volume24h: null,
      marketCap: null,
      marketStatus: 'unavailable',
      source: null,
      lastUpdatedAt: null,
      dataStatus: 'unavailable'
    }),
    warnings: [
      ...failures,
      ...(missingSymbols.length ? [`No provider quote available for: ${missingSymbols.join(', ')}`] : [])
    ]
  };
}

function quoteCacheKey(market, symbol) {
  return `${market}:${symbol.toUpperCase()}`;
}

function cacheNormalizedQuote(market, quote) {
  if (typeof quote?.price !== 'number' || !Number.isFinite(quote.price) || quote.price <= 0) return;
  const key = quoteCacheKey(market, quote.symbol);
  if (!normalizedQuoteCache.has(key) && normalizedQuoteCache.size >= 10_000) {
    normalizedQuoteCache.delete(normalizedQuoteCache.keys().next().value);
  }
  normalizedQuoteCache.set(key, {
    quote: { ...quote, cached: false, stale: false },
    expiresAt: Date.now() + CACHE_TTL_MS
  });
}

async function marketQuotes(market, symbols) {
  const now = Date.now();
  const resolved = new Map();
  const expired = new Map();
  const missing = [];

  for (const symbol of symbols) {
    const entry = normalizedQuoteCache.get(quoteCacheKey(market, symbol));
    if (entry && now < entry.expiresAt) {
      resolved.set(symbol.toUpperCase(), { ...entry.quote, cached: true, stale: false });
    } else {
      if (entry) expired.set(symbol.toUpperCase(), entry.quote);
      missing.push(symbol);
    }
  }

  let fetched = null;
  let fetchError = null;
  if (missing.length) {
    try {
      fetched = await fetchMarketQuotes(market, missing);
      for (const quote of fetched.data) {
        if (typeof quote.price === 'number' && Number.isFinite(quote.price) && quote.price > 0) {
          cacheNormalizedQuote(market, quote);
          resolved.set(quote.symbol.toUpperCase(), { ...quote, cached: false, stale: false });
        }
      }
    } catch (error) {
      fetchError = error;
    }
  }

  const maxStaleAgeMs = Number(process.env.MARKET_DATA_MAX_STALE_MS) || 300_000;
  for (const symbol of missing) {
    const key = symbol.toUpperCase();
    if (resolved.has(key)) continue;
    const quote = expired.get(key);
    const timestamp = Date.parse(quote?.lastUpdatedAt || '');
    const staleAge = Number.isFinite(timestamp) ? Date.now() - timestamp : Number.POSITIVE_INFINITY;
    if (quote && staleAge >= 0 && staleAge <= maxStaleAgeMs) {
      resolved.set(key, { ...quote, cached: true, stale: true });
    }
  }

  const data = symbols.map((symbol) => resolved.get(symbol.toUpperCase()) || {
    symbol,
    price: null,
    changeAmount: null,
    change24h: null,
    high24h: null,
    low24h: null,
    volume24h: null,
    marketCap: null,
    marketStatus: 'unavailable',
    source: null,
    lastUpdatedAt: null,
    dataStatus: 'unavailable',
    cached: false,
    stale: false
  });
  const priced = data.filter((quote) => typeof quote.price === 'number' && Number.isFinite(quote.price) && quote.price > 0);
  if (!priced.length) throw fetchError || new Error(`No valid ${market} provider quotes were returned.`);

  const missingSymbols = data.filter((quote) => quote.price === null).map((quote) => quote.symbol);
  const stale = data.some((quote) => quote.stale);
  const cached = data.length > 0 && data.every((quote) => quote.cached);
  const sources = [...new Set(priced.map((quote) => quote.source).filter(Boolean))];
  const timestamps = priced.map((quote) => Date.parse(quote.lastUpdatedAt || '')).filter(Number.isFinite);
  return {
    market,
    source: sources.join(', ') || 'Market-data provider',
    providerStatus: missingSymbols.length ? 'partial' : 'available',
    cached,
    stale,
    retrievedAt: new Date().toISOString(),
    updatedAt: timestamps.length ? new Date(Math.max(...timestamps)).toISOString() : null,
    data,
    warnings: [
      ...(fetched?.warnings || []),
      ...(fetchError ? [fetchError.message] : []),
      ...(stale ? ['One or more quotes are stale cached data.'] : []),
      ...(missingSymbols.length ? [`No provider quote available for: ${missingSymbols.join(', ')}`] : [])
    ]
  };
}

async function binanceCryptoMarkets(symbols) {
  const results = [];
  const failures = [];
  for (const symbol of symbols) {
    if (!/^[A-Z0-9]{6,20}$/.test(symbol)) continue;
    try {
      const url = new URL('https://api.binance.com/api/v3/ticker/24hr');
      url.searchParams.set('symbol', symbol);
      const raw = await fetchJson(url, { Accept: 'application/json' });
      const price = numeric(raw.lastPrice);
      if (price === null || price <= 0) {
        failures.push(`${symbol}: invalid price in Binance response`);
        continue;
      }
      results.push({
        id: symbol.replace(/USDT$/, '').toLowerCase(),
        symbol: symbol.replace(/USDT$/, ''),
        pair: symbol,
        name: symbol.replace(/USDT$/, ''),
        image: null,
        quoteCurrency: 'USDT',
        price,
        changeAmount: numeric(raw.priceChange),
        change24h: numeric(raw.priceChangePercent),
        high24h: numeric(raw.highPrice),
        low24h: numeric(raw.lowPrice),
        volume24h: numeric(raw.quoteVolume),
        marketCap: null,
        marketStatus: 'open-24-7',
        lastUpdatedAt: isoTime(raw.closeTime),
        source: 'Binance',
        dataStatus: 'exchange-ticker',
        delay: 'Exchange ticker; exchange-specific market only.',
        category: 'Other listed cryptocurrencies'
      });
    } catch (error) {
      failures.push(`${symbol}: ${error.message}`);
    }
  }
  results.warnings = failures;
  if (!results.length) throw new Error(failures.join('; ') || 'Binance returned no valid ticker data.');
  return results;
}

export async function fetchBinanceConversionQuotes(pairs) {
  if (!Array.isArray(pairs) || !pairs.length || pairs.some((pair) => !CONVERSION_BINANCE_PAIRS.has(pair))) {
    throw new Error('Unsupported Binance conversion pair.');
  }
  const quotes = await binanceCryptoMarkets([...new Set(pairs)]);
  return quotes.filter((quote) => CONVERSION_BINANCE_PAIRS.has(quote.pair));
}

async function coinGeckoMarkets(page, perPage, currency) {
  const url = new URL('https://api.coingecko.com/api/v3/coins/markets');
  url.searchParams.set('vs_currency', currency);
  url.searchParams.set('order', 'market_cap_desc');
  url.searchParams.set('per_page', String(perPage));
  url.searchParams.set('page', String(page));
  url.searchParams.set('price_change_percentage', '24h');
  const headers = { Accept: 'application/json', 'User-Agent': 'Nexus-Multi-Invest/1.0' };
  if (process.env.COINGECKO_API_KEY) headers['x-cg-demo-api-key'] = process.env.COINGECKO_API_KEY;
  const coins = await fetchJson(url, headers);
  if (!Array.isArray(coins)) throw new Error('CoinGecko returned an invalid market directory');
  return coins.map((coin) => ({
    id: coin.id,
    symbol: String(coin.symbol || '').toUpperCase(),
    name: coin.name,
    quoteCurrency: currency.toUpperCase(),
    image: coin.image || null,
    price: numeric(coin.current_price),
    changeAmount: numeric(coin.price_change_24h) ?? changeAmountFromPercent(
      numeric(coin.current_price),
      numeric(coin.price_change_percentage_24h)
    ),
    change24h: numeric(coin.price_change_percentage_24h),
    high24h: numeric(coin.high_24h),
    low24h: numeric(coin.low_24h),
    volume24h: numeric(coin.total_volume),
    marketCap: numeric(coin.market_cap),
    marketStatus: 'open-24-7',
    lastUpdatedAt: isoTime(coin.last_updated),
    source: 'CoinGecko',
    dataStatus: 'provider-snapshot',
    delay: 'Provider snapshot; not an exchange-executable quote.',
    category: COINGECKO_CATEGORIES[coin.id] || 'Other listed cryptocurrencies'
  }));
}

async function coinMarketCapMarkets(page, perPage, currency) {
  if (!process.env.COINMARKETCAP_API_KEY) throw new Error('CoinMarketCap is not configured');
  const url = new URL('https://pro-api.coinmarketcap.com/v1/cryptocurrency/listings/latest');
  url.searchParams.set('convert', currency.toUpperCase());
  url.searchParams.set('start', String((page - 1) * perPage + 1));
  url.searchParams.set('limit', String(perPage));
  const payload = await fetchJson(url, {
    Accept: 'application/json',
    'X-CMC_PRO_API_KEY': process.env.COINMARKETCAP_API_KEY
  });
  if (!Array.isArray(payload.data)) throw new Error('CoinMarketCap returned an invalid market directory');
  return payload.data.map((coin) => normalizeCoinMarketCapCoin(coin, currency));
}

function normalizeCoinMarketCapCoin(coin, currency) {
  const quote = coin.quote?.[currency.toUpperCase()];
  const price = numeric(quote?.price);
  const change24h = numeric(quote?.percent_change_24h);
  return {
    id: String(coin.id),
    symbol: String(coin.symbol || '').toUpperCase(),
    name: coin.name,
    quoteCurrency: currency.toUpperCase(),
    image: null,
    price,
    changeAmount: numeric(quote?.price_change_24h) ?? changeAmountFromPercent(price, change24h),
    change24h,
    high24h: null,
    low24h: null,
    volume24h: numeric(quote?.volume_24h),
    marketCap: numeric(quote?.market_cap),
    marketStatus: 'open-24-7',
    lastUpdatedAt: isoTime(quote?.last_updated),
    source: 'CoinMarketCap',
    dataStatus: 'provider-snapshot',
    delay: 'Provider snapshot; not an exchange-executable quote.',
    category: COINGECKO_CATEGORIES[String(coin.slug || '')] || 'Other listed cryptocurrencies'
  };
}

async function coinMarketCapAsset(coinId) {
  const slug = COINMARKETCAP_SLUG_BY_COIN_ID[coinId];
  if (!process.env.COINMARKETCAP_API_KEY || !slug) return null;
  const url = new URL('https://pro-api.coinmarketcap.com/v1/cryptocurrency/quotes/latest');
  url.searchParams.set('slug', slug);
  url.searchParams.set('convert', 'USD');
  const payload = await fetchJson(url, {
    Accept: 'application/json',
    'X-CMC_PRO_API_KEY': process.env.COINMARKETCAP_API_KEY
  });
  const coin = Object.values(payload.data || {})[0];
  return coin ? normalizeCoinMarketCapCoin(coin, 'usd') : null;
}

function cacheCryptoQuotes(coins, currency = 'usd') {
  const expiresAt = Date.now() + CACHE_TTL_MS;
  for (const coin of coins) {
    if (!coin?.id || typeof coin.price !== 'number' || !Number.isFinite(coin.price) || coin.price <= 0) continue;
    cryptoQuoteCache.set(`${currency.toLowerCase()}:${coin.id}`, { quote: coin, expiresAt });
  }
}

function getCachedCryptoQuote(id, currency = 'usd') {
  const entry = cryptoQuoteCache.get(`${currency.toLowerCase()}:${id}`);
  return entry && Date.now() < entry.expiresAt ? { ...entry.quote, cached: true, stale: false } : null;
}

async function cryptoMarkets(page, perPage, currency) {
  const providers = [
    () => coinGeckoMarkets(page, perPage, currency),
    () => coinMarketCapMarkets(page, perPage, currency)
  ];
  const failures = [];
  for (const provider of providers) {
    try {
      const data = await provider();
      if (!data.length) throw new Error('Provider returned an empty crypto directory.');
      cacheCryptoQuotes(data, currency);
      return {
        market: 'crypto',
        source: data[0]?.source || 'CoinGecko',
        attribution: `Crypto data supplied by ${data[0]?.source || 'CoinGecko'}; provider snapshots can be delayed.`,
        page,
        pageSize: perPage,
        retrievedAt: new Date().toISOString(),
        updatedAt: data.map((coin) => Date.parse(coin.lastUpdatedAt || '')).filter(Number.isFinite).sort((a, b) => b - a).map((value) => new Date(value).toISOString())[0] || null,
        data,
        warnings: failures
      };
    } catch (error) {
      failures.push(error.message);
    }
  }
  if (page === 1) {
    try {
      const entries = Object.entries(BINANCE_PAIRS_BY_COIN_ID);
      const quotes = await binanceCryptoMarkets(entries.map(([, pair]) => pair));
      const byPair = new Map(quotes.map((quote) => [quote.pair, quote]));
      const data = entries.flatMap(([id, pair]) => {
        const quote = byPair.get(pair);
        if (!quote) return [];
        return [{
          ...quote,
          id,
          name: COIN_DISPLAY_NAMES[id],
          category: COINGECKO_CATEGORIES[id] || 'Other listed cryptocurrencies'
        }];
      }).slice(0, perPage);
      if (data.length) {
        cacheCryptoQuotes(data, 'usdt');
        return {
          market: 'crypto',
          source: 'Binance',
          attribution: 'Exchange ticker data supplied by Binance. This fallback covers selected Binance spot pairs only, not the global crypto market.',
          page,
          pageSize: data.length,
          retrievedAt: new Date().toISOString(),
          updatedAt: data.map((coin) => Date.parse(coin.lastUpdatedAt || '')).filter(Number.isFinite).sort((a, b) => b - a).map((value) => new Date(value).toISOString())[0] || null,
          data,
          warnings: [...failures, 'Showing only configured Binance spot pairs.']
        };
      }
    } catch (error) {
      failures.push(`Binance: ${error.message}`);
    }
  }
  throw new Error(`Crypto providers unavailable: ${failures.join('; ')}`);
}

async function coinGeckoAsset(id) {
  const url = new URL('https://api.coingecko.com/api/v3/coins/markets');
  url.searchParams.set('vs_currency', 'usd');
  url.searchParams.set('ids', id);
  url.searchParams.set('price_change_percentage', '24h');
  const headers = { Accept: 'application/json', 'User-Agent': 'Nexus-Multi-Invest/1.0' };
  if (process.env.COINGECKO_API_KEY) headers['x-cg-demo-api-key'] = process.env.COINGECKO_API_KEY;
  const items = await fetchJson(url, headers);
  if (!Array.isArray(items) || !items.length) return null;
  return cryptoMarketsFromCoin(items[0]);
}

function cryptoMarketsFromCoin(coin) {
  const price = numeric(coin.current_price);
  const change24h = numeric(coin.price_change_percentage_24h);
  return {
    id: coin.id,
    symbol: String(coin.symbol || '').toUpperCase(),
    name: coin.name,
    quoteCurrency: 'USD',
    image: coin.image || null,
    price,
    changeAmount: numeric(coin.price_change_24h) ?? changeAmountFromPercent(price, change24h),
    change24h,
    high24h: numeric(coin.high_24h),
    low24h: numeric(coin.low_24h),
    volume24h: numeric(coin.total_volume),
    marketCap: numeric(coin.market_cap),
    marketStatus: 'open-24-7',
    lastUpdatedAt: isoTime(coin.last_updated),
    source: 'CoinGecko',
    dataStatus: 'provider-snapshot',
    delay: 'Provider snapshot; not an exchange-executable quote.',
    category: COINGECKO_CATEGORIES[coin.id] || 'Other listed cryptocurrencies'
  };
}

async function historyFromTwelveData(symbol, interval, outputsize, market) {
  if (!process.env.TWELVEDATA_API_KEY) throw new Error('Twelve Data is not configured');
  const providerSymbol = market === 'commodities' ? COMMODITY_PROVIDER_SYMBOLS[symbol] : symbol;
  if (!providerSymbol) throw new Error('No provider symbol mapping exists for this commodity');
  const url = new URL('https://api.twelvedata.com/time_series');
  url.searchParams.set('symbol', providerSymbol);
  url.searchParams.set('interval', interval);
  url.searchParams.set('outputsize', String(outputsize));
  url.searchParams.set('apikey', process.env.TWELVEDATA_API_KEY);
  const payload = await fetchJson(url);
  if (!Array.isArray(payload.values)) throw new Error(payload.message || 'Twelve Data returned no history');
  return payload.values.map((row) => ({
    time: row.datetime,
    open: numeric(row.open),
    high: numeric(row.high),
    low: numeric(row.low),
    close: numeric(row.close),
    volume: numeric(row.volume)
  }));
}

async function historyFromFinnhub(symbol, interval, outputsize) {
  if (!process.env.FINNHUB_API_KEY) throw new Error('Finnhub is not configured');
  const resolution = { '1min': '1', '5min': '5', '15min': '15', '30min': '30', '1h': '60', '4h': '240', '1day': 'D', '1week': 'W', '1month': 'M' }[interval];
  const secondsPerBar = { '1': 60, '5': 300, '15': 900, '30': 1800, '60': 3600, '240': 14400, D: 86400, W: 604800, M: 2592000 }[resolution];
  const to = Math.floor(Date.now() / 1000);
  const from = to - secondsPerBar * outputsize * 2;
  const url = new URL('https://finnhub.io/api/v1/stock/candle');
  url.searchParams.set('symbol', symbol);
  url.searchParams.set('resolution', resolution);
  url.searchParams.set('from', String(from));
  url.searchParams.set('to', String(to));
  url.searchParams.set('token', process.env.FINNHUB_API_KEY);
  const payload = await fetchJson(url);
  if (payload.s !== 'ok' || !Array.isArray(payload.c)) throw new Error('Finnhub returned no historical candles');
  const start = Math.max(0, payload.c.length - outputsize);
  return payload.c.slice(start).map((close, index) => {
    const position = start + index;
    return {
      time: isoTime(payload.t?.[position]),
      open: numeric(payload.o?.[position]),
      high: numeric(payload.h?.[position]),
      low: numeric(payload.l?.[position]),
      close: numeric(close),
      volume: numeric(payload.v?.[position])
    };
  });
}

async function historyFromAlphaVantage(symbol, interval, outputsize) {
  if (!process.env.ALPHA_VANTAGE_API_KEY) throw new Error('Alpha Vantage is not configured');
  const functionName = {
    '1day': 'TIME_SERIES_DAILY',
    '1week': 'TIME_SERIES_WEEKLY',
    '1month': 'TIME_SERIES_MONTHLY'
  }[interval] || 'TIME_SERIES_INTRADAY';
  const url = new URL('https://www.alphavantage.co/query');
  url.searchParams.set('function', functionName);
  url.searchParams.set('symbol', symbol);
  if (functionName === 'TIME_SERIES_INTRADAY') url.searchParams.set('interval', interval);
  url.searchParams.set('outputsize', 'compact');
  url.searchParams.set('apikey', process.env.ALPHA_VANTAGE_API_KEY);
  const payload = await fetchJson(url);
  if (payload.Note || payload.Information || payload['Error Message']) throw new Error('Alpha Vantage rate limit or history request error');
  const seriesKey = Object.keys(payload).find((key) => key.startsWith('Time Series'));
  if (!seriesKey || !payload[seriesKey]) throw new Error('Alpha Vantage returned no historical candles');
  return Object.entries(payload[seriesKey]).slice(0, outputsize).map(([time, row]) => ({
    time: isoTime(time),
    open: numeric(row['1. open']),
    high: numeric(row['2. high']),
    low: numeric(row['3. low']),
    close: numeric(row['4. close']),
    volume: numeric(row['5. volume'])
  }));
}

async function historyFromAlphaVantageCommodity(symbol, outputsize) {
  const functionName = ALPHA_VANTAGE_COMMODITIES[symbol];
  if (!process.env.ALPHA_VANTAGE_API_KEY || !functionName) throw new Error('Alpha Vantage has no daily series for this commodity');
  const url = new URL('https://www.alphavantage.co/query');
  url.searchParams.set('function', functionName);
  url.searchParams.set('interval', 'daily');
  url.searchParams.set('apikey', process.env.ALPHA_VANTAGE_API_KEY);
  const payload = await fetchJson(url);
  if (payload.Note || payload.Information || payload['Error Message']) throw new Error('Alpha Vantage rate limit or commodity history request error');
  if (!Array.isArray(payload.data)) throw new Error('Alpha Vantage returned no commodity history');
  return payload.data.slice(0, outputsize).map((row) => {
    const close = numeric(row.value);
    return { time: isoTime(row.date), open: close, high: close, low: close, close, volume: null };
  });
}

async function stockHistory(symbol, interval, outputsize) {
  const failures = [];
  const providers = [
    { source: 'Twelve Data', load: () => historyFromTwelveData(symbol, interval, outputsize, 'stocks') },
    { source: 'Finnhub', load: () => historyFromFinnhub(symbol, interval, outputsize) },
    { source: 'Alpha Vantage', load: () => historyFromAlphaVantage(symbol, interval, outputsize) }
  ];
  for (const provider of providers) {
    try {
      return { data: await provider.load(), source: provider.source };
    } catch (error) {
      failures.push(error.message);
    }
  }
  throw new Error(`Stock history providers unavailable: ${failures.join('; ')}`);
}

async function searchProviderSymbols(query, market) {
  if (process.env.TWELVEDATA_API_KEY) {
    const url = new URL('https://api.twelvedata.com/symbol_search');
    url.searchParams.set('symbol', query);
    url.searchParams.set('apikey', process.env.TWELVEDATA_API_KEY);
    const result = await fetchJson(url);
    if (Array.isArray(result.data)) return result.data;
  }
  if (market === 'stocks' && process.env.FINNHUB_API_KEY) {
    const url = new URL('https://finnhub.io/api/v1/search');
    url.searchParams.set('q', query);
    url.searchParams.set('token', process.env.FINNHUB_API_KEY);
    const result = await fetchJson(url);
    return result.result || [];
  }
  throw new Error(`No symbol-search provider is configured for ${market}`);
}

async function handleEndpoint(req, res, url, route) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    respond(res, 405, { error: 'Method not allowed' });
    return;
  }
  if (!checkRateLimit(req, res)) return;

  const cacheTtl = route === 'crypto' || route === 'overview' ? 60_000 : 120_000;
  const key = cacheKey(req, url, route);
  try {
    const payload = await cachedResponse(key, cacheTtl, async () => {
      if (route === 'stocks' || route === 'commodities') {
        const symbolsParam = url.searchParams.get('symbols') || '';
        const symbols = [...new Set(symbolsParam.split(',').map((symbol) => symbol.trim()).filter(Boolean))];
        if (!symbols.length) throw badRequest('Provide one or more symbols in the symbols query parameter');
        if (symbols.length > 100 || symbols.some((symbol) => !/^[A-Za-z0-9._/-]{1,32}$/.test(symbol))) {
          throw badRequest('Symbols must contain only letters, numbers, dots, underscores, slashes, or hyphens; maximum 100.');
        }
        if (route === 'commodities' && symbols.some((symbol) => !Object.hasOwn(COMMODITY_PROVIDER_SYMBOLS, symbol))) {
          throw badRequest('One or more commodity symbols are not in the supported directory.');
        }
        return marketQuotes(route, symbols);
      }

      if (route === 'overview') {
        const [stocks, commodities, crypto] = await Promise.allSettled([
          marketQuotes('stocks', ['AAPL', 'MSFT', 'NVDA']),
          marketQuotes('commodities', ['XAUUSD', 'CL', 'NG']),
          cryptoMarkets(1, 10, 'usd')
        ]);
        const markets = {
          stocks: stocks.status === 'fulfilled' ? stocks.value : { providerStatus: 'unavailable', error: stocks.reason.message },
          commodities: commodities.status === 'fulfilled' ? commodities.value : { providerStatus: 'unavailable', error: commodities.reason.message },
          crypto: crypto.status === 'fulfilled' ? crypto.value : { providerStatus: 'unavailable', error: crypto.reason.message }
        };
        if ([stocks, commodities, crypto].every((item) => item.status === 'rejected')) throw new Error('No market providers returned data');
        return { retrievedAt: new Date().toISOString(), markets };
      }

      if (route === 'crypto') {
        const requestedSymbols = url.searchParams.get('symbols');
        const pageText = url.searchParams.get('page') || '1';
        const perPageText = url.searchParams.get('per_page') || (route === 'overview' ? '10' : '100');
        const currency = (url.searchParams.get('currency') || 'usd').toLowerCase();
        const page = Number(pageText);
        const perPage = Number(perPageText);
        if (!/^\d+$/.test(pageText) || !Number.isInteger(page) || page < 1 || page > 100) throw badRequest('Page must be between 1 and 100');
        if (!/^\d+$/.test(perPageText) || !Number.isInteger(perPage) || perPage < 1 || perPage > 100) throw badRequest('per_page must be between 1 and 100');
        if (!/^[a-z]{3}$/.test(currency)) throw badRequest('Currency must be a three-letter code');
        if (requestedSymbols) {
          const symbols = [...new Set(requestedSymbols.split(',').map((symbol) => symbol.trim().toUpperCase()))];
          if (symbols.length > 10 || symbols.some((symbol) => !/^[A-Z0-9]{6,20}$/.test(symbol))) throw badRequest('Exchange symbols must be valid pairs, with no more than 10 per request');
          const data = await binanceCryptoMarkets(symbols);
          if (!data.length) throw new Error('Binance returned no valid ticker data for the requested pairs');
          return {
            market: 'crypto',
            source: 'Binance',
            attribution: 'Exchange ticker data supplied by Binance. Quotes and volume reflect Binance spot markets only.',
            retrievedAt: new Date().toISOString(),
            updatedAt: data.map((coin) => Date.parse(coin.lastUpdatedAt || '')).filter(Number.isFinite).sort((a, b) => b - a).map((value) => new Date(value).toISOString())[0] || null,
            page: 1,
            pageSize: data.length,
            data,
            warnings: []
          };
        }
        return cryptoMarkets(page, perPage, currency);
      }

      if (route.startsWith('asset/')) {
        const symbol = decodeURIComponent(route.slice('asset/'.length));
        if (!/^[A-Za-z0-9._/-]{1,80}$/.test(symbol)) throw badRequest('Invalid asset symbol');
        const market = url.searchParams.get('market');
        if (!['stocks', 'commodities', 'crypto'].includes(market)) throw badRequest('A valid market parameter is required');
        if (market === 'crypto') {
          if (!/^[a-z0-9-]{1,80}$/.test(symbol)) throw badRequest('Crypto assets require a CoinGecko ID');
          const cachedQuote = getCachedCryptoQuote(symbol, 'usd') || getCachedCryptoQuote(symbol, 'usdt');
          if (cachedQuote) {
            return {
              market,
              source: cachedQuote.source,
              attribution: cachedQuote.source === 'Binance'
                ? 'Exchange ticker data supplied by Binance. Quotes reflect Binance spot markets only.'
                : `${cachedQuote.source} provider snapshot; not an exchange-executable quote.`,
              cached: true,
              stale: false,
              retrievedAt: new Date().toISOString(),
              updatedAt: cachedQuote.lastUpdatedAt,
              data: [cachedQuote]
            };
          }
          const providerFailures = [];
          try {
            const coin = await coinGeckoAsset(symbol);
            if (coin) return { market, source: coin.source, retrievedAt: new Date().toISOString(), data: [coin] };
          } catch (error) {
            providerFailures.push(`CoinGecko: ${error.message}`);
          }
          try {
            const coin = await coinMarketCapAsset(symbol);
            if (coin) return { market, source: coin.source, retrievedAt: new Date().toISOString(), data: [coin] };
          } catch (error) {
            providerFailures.push(`CoinMarketCap: ${error.message}`);
          }
          const pair = BINANCE_PAIRS_BY_COIN_ID[symbol];
          if (pair) {
            try {
              const [coin] = await binanceCryptoMarkets([pair]);
              if (coin) {
                return {
                  market,
                  source: coin.source,
                  attribution: 'Exchange ticker data supplied by Binance. Quotes reflect Binance spot markets only.',
                  retrievedAt: new Date().toISOString(),
                  data: [{ ...coin, id: symbol, name: COIN_DISPLAY_NAMES[symbol] || coin.name }]
                };
              }
            } catch (error) {
              providerFailures.push(`Binance: ${error.message}`);
            }
          }
          throw new Error(providerFailures.length
            ? `No crypto quote is available (${providerFailures.join('; ')})`
            : 'No configured provider supports this crypto asset');
        }
        const quote = await marketQuotes(market, [symbol]);
        if (quote.data[0]?.price === null) throw new Error(`No live ${market} quote is currently available for ${symbol}`);
        return { ...quote, retrievedAt: new Date().toISOString() };
      }

      if (route === 'search') {
        const query = (url.searchParams.get('q') || '').trim().toLowerCase();
        if (query.length < 1 || query.length > 80) throw badRequest('Search query must contain 1 to 80 characters');
        const market = url.searchParams.get('market') || 'crypto';
        if (!['stocks', 'commodities', 'crypto'].includes(market)) throw badRequest('A valid market parameter is required');
        if (market === 'crypto') {
          const cgUrl = new URL('https://api.coingecko.com/api/v3/search');
          cgUrl.searchParams.set('query', query);
          const headers = { Accept: 'application/json', 'User-Agent': 'Nexus-Multi-Invest/1.0' };
          if (process.env.COINGECKO_API_KEY) headers['x-cg-demo-api-key'] = process.env.COINGECKO_API_KEY;
          const result = await fetchJson(cgUrl, headers);
          return { market, source: 'CoinGecko', retrievedAt: new Date().toISOString(), results: result.coins || [] };
        }
        return { market, source: 'market-data provider', retrievedAt: new Date().toISOString(), results: await searchProviderSymbols(query, market) };
      }

      if (route.startsWith('history/')) {
        const symbol = decodeURIComponent(route.slice('history/'.length));
        if (!/^[A-Za-z0-9._/-]{1,80}$/.test(symbol)) throw badRequest('Invalid asset symbol');
        const market = url.searchParams.get('market');
        if (!['stocks', 'commodities', 'crypto'].includes(market)) throw badRequest('A valid market parameter is required');
        const interval = url.searchParams.get('interval') || '1day';
        if (!['1min', '5min', '15min', '30min', '1h', '4h', '1day', '1week', '1month'].includes(interval)) throw badRequest('Unsupported history interval');
        const outputsizeText = url.searchParams.get('outputsize') || '100';
        const outputsize = Number(outputsizeText);
        if (!/^\d+$/.test(outputsizeText) || !Number.isInteger(outputsize) || outputsize < 1 || outputsize > 500) throw badRequest('outputsize must be between 1 and 500');
        if (market === 'crypto') {
          const days = url.searchParams.get('days') || '30';
          if (!['1', '7', '14', '30', '90', '180', '365'].includes(days)) throw badRequest('Unsupported crypto history range');
          const cgUrl = new URL(`https://api.coingecko.com/api/v3/coins/${encodeURIComponent(symbol)}/market_chart`);
          cgUrl.searchParams.set('vs_currency', 'usd');
          cgUrl.searchParams.set('days', days);
          const headers = { Accept: 'application/json', 'User-Agent': 'Nexus-Multi-Invest/1.0' };
          if (process.env.COINGECKO_API_KEY) headers['x-cg-demo-api-key'] = process.env.COINGECKO_API_KEY;
          try {
            const result = await fetchJson(cgUrl, headers);
            return {
              market,
              symbol,
              source: 'CoinGecko',
              retrievedAt: new Date().toISOString(),
              prices: (result.prices || []).map(([time, price]) => ({ time: new Date(time).toISOString(), close: numeric(price) })),
              volumes: result.total_volumes || []
            };
          } catch (error) {
            const pair = BINANCE_PAIRS_BY_COIN_ID[symbol];
            if (!pair) throw error;
            const intervalMap = { '1min': '1m', '5min': '5m', '15min': '15m', '30min': '30m', '1h': '1h', '4h': '4h', '1day': '1d', '1week': '1w', '1month': '1M' };
            const binanceUrl = new URL('https://api.binance.com/api/v3/klines');
            binanceUrl.searchParams.set('symbol', pair);
            binanceUrl.searchParams.set('interval', intervalMap[interval]);
            binanceUrl.searchParams.set('limit', String(outputsize));
            const rows = await fetchJson(binanceUrl);
            return {
              market,
              symbol,
              source: 'Binance',
              retrievedAt: new Date().toISOString(),
              data: rows.map((row) => ({ time: new Date(row[0]).toISOString(), open: numeric(row[1]), high: numeric(row[2]), low: numeric(row[3]), close: numeric(row[4]), volume: numeric(row[5]) }))
            };
          }
        }
        if (market === 'stocks') {
          const history = await stockHistory(symbol, interval, outputsize);
          return { market, symbol, source: history.source, retrievedAt: new Date().toISOString(), data: history.data };
        }
        try {
          const data = await historyFromTwelveData(symbol, interval, outputsize, market);
          return { market, symbol, source: 'Twelve Data', retrievedAt: new Date().toISOString(), data };
        } catch (error) {
          if (interval !== '1day') throw error;
          const data = await historyFromAlphaVantageCommodity(symbol, outputsize);
          return { market, symbol, source: 'Alpha Vantage', retrievedAt: new Date().toISOString(), data, warnings: [error.message] };
        }
      }

      throw new Error('Unknown market data endpoint');
    });

    if (req.method === 'HEAD') {
      res.statusCode = 200;
      res.setHeader('Cache-Control', 'no-store');
      res.end();
      return;
    }
    respond(res, 200, payload);
  } catch (error) {
    const status = error.status === 429 ? 503 : error.status || (/configured|no current listing|no live|Unknown market/i.test(error.message) ? 503 : 502);
    respond(res, status, { error: error.message, sourceStatus: 'unavailable' });
  }
}

export default async function marketsHandler(req, res, url) {
  const route = url.pathname.replace(/^\/api\/markets\/?/, '');
  return handleEndpoint(req, res, url, route || 'overview');
}
