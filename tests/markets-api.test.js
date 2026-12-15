import test from 'node:test';
import assert from 'node:assert/strict';
import marketsHandler from '../api/markets.js';

function makeRequest(url, method = 'GET', remoteAddress = `test-${Math.random()}`) {
  const headers = {};
  const res = {
    statusCode: 200,
    headersSent: false,
    writableEnded: false,
    setHeader(name, value) { headers[name.toLowerCase()] = value; },
    end(body = '') {
      this.body = body;
      this.writableEnded = true;
    }
  };
  const req = { method, socket: { remoteAddress } };
  return { req, res, headers, url: new URL(url, 'http://localhost') };
}

async function callApi(path, options = {}) {
  const context = makeRequest(path, options.method, options.remoteAddress);
  await marketsHandler(context.req, context.res, context.url);
  return { ...context, payload: JSON.parse(context.res.body || '{}') };
}

function providerResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json' }
  });
}

test('normalizes and caches provider stock quotes', async () => {
  const oldKey = process.env.TWELVEDATA_API_KEY;
  const oldFetch = globalThis.fetch;
  process.env.TWELVEDATA_API_KEY = 'test-key';
  let fetchCount = 0;
  globalThis.fetch = async (input) => {
    fetchCount += 1;
    const requestUrl = new URL(input);
    assert.equal(requestUrl.hostname, 'api.twelvedata.com');
    assert.equal(requestUrl.searchParams.get('apikey'), 'test-key');
    return providerResponse({
      symbol: 'AAPL',
      close: '201.25',
      percent_change: '1.45',
      high: '202.10',
      low: '198.00',
      volume: '123456',
      datetime: '2026-12-14 15:00:00'
    });
  };
  try {
    const first = await callApi('/api/markets/stocks?symbols=AAPL');
    const cached = await callApi('/api/markets/stocks?symbols=AAPL');
    assert.equal(first.res.statusCode, 200);
    assert.equal(first.payload.providerStatus, 'available');
    assert.equal(first.payload.data[0].price, 201.25);
    assert.equal(first.payload.data[0].change24h, 1.45);
    assert.equal(first.payload.data[0].source, 'Twelve Data');
    assert.equal(first.payload.data[0].quoteCurrency, null);
    assert.equal(cached.payload.cached, true);
    assert.equal(fetchCount, 1);
  } finally {
    globalThis.fetch = oldFetch;
    if (oldKey === undefined) delete process.env.TWELVEDATA_API_KEY;
    else process.env.TWELVEDATA_API_KEY = oldKey;
  }
});

test('marks stale quotes and refuses to serve them past the configured age', async () => {
  const oldKey = process.env.TWELVEDATA_API_KEY;
  const oldFetch = globalThis.fetch;
  const oldNow = Date.now;
  let now = oldNow();
  Date.now = () => now;
  process.env.TWELVEDATA_API_KEY = 'test-key';
  globalThis.fetch = async () => providerResponse({
    symbol: 'IBM',
    close: '220.5',
    percent_change: '0.5',
    datetime: new Date(now).toISOString()
  });
  try {
    const first = await callApi('/api/markets/stocks?symbols=IBM');
    assert.equal(first.payload.data[0].stale, false);

    now += 150_000;
    globalThis.fetch = async () => { throw new Error('network unavailable'); };
    const stale = await callApi('/api/markets/stocks?symbols=IBM');
    assert.equal(stale.payload.stale, true);
    assert.equal(stale.payload.data[0].stale, true);
    assert.equal(stale.payload.data[0].cached, true);
    assert.ok(stale.payload.warnings.some((warning) => warning.includes('network unavailable')));

    now += 400_000;
    const expired = await callApi('/api/markets/stocks?symbols=IBM');
    assert.equal(expired.res.statusCode, 502);
    assert.match(expired.payload.error, /network unavailable/);
  } finally {
    globalThis.fetch = oldFetch;
    Date.now = oldNow;
    if (oldKey === undefined) delete process.env.TWELVEDATA_API_KEY;
    else process.env.TWELVEDATA_API_KEY = oldKey;
  }
});

test('returns provider-backed CoinGecko rows without fabricated defaults', async () => {
  const oldFetch = globalThis.fetch;
  globalThis.fetch = async () => providerResponse([{
    id: 'bitcoin',
    symbol: 'btc',
    name: 'Bitcoin',
    current_price: 87321.5,
    price_change_percentage_24h: 2.25,
    high_24h: 88000,
    low_24h: 85000,
    total_volume: 25000000000,
    market_cap: 1700000000000,
    last_updated: '2026-12-14T12:00:00.000Z'
  }]);
  try {
    const { res, payload } = await callApi('/api/markets/crypto?page=7&per_page=1');
    assert.equal(res.statusCode, 200);
    assert.equal(payload.source, 'CoinGecko');
    assert.equal(payload.data[0].price, 87321.5);
    assert.equal(payload.data[0].change24h, 2.25);
    assert.equal(payload.data[0].quoteCurrency, 'USD');
    assert.equal(payload.data[0].marketCap, 1700000000000);
    assert.equal(payload.data[0].lastUpdatedAt, '2026-12-14T12:00:00.000Z');
  } finally {
    globalThis.fetch = oldFetch;
  }
});

test('reuses the fresh crypto directory quote in asset details', async () => {
  const oldFetch = globalThis.fetch;
  let fetchCount = 0;
  globalThis.fetch = async () => {
    fetchCount += 1;
    return providerResponse([{
      id: 'fixture-asset',
      symbol: 'btc',
      name: 'Bitcoin',
      current_price: 87321.5,
      price_change_percentage_24h: 2.25,
      market_cap: 1700000000000,
      last_updated: new Date().toISOString()
    }]);
  };
  try {
    const directory = await callApi('/api/markets/crypto?page=1&per_page=1');
    const detail = await callApi('/api/markets/asset/fixture-asset?market=crypto');
    assert.equal(directory.payload.source, 'CoinGecko');
    assert.equal(detail.payload.source, directory.payload.source);
    assert.equal(detail.payload.data[0].price, directory.payload.data[0].price);
    assert.equal(detail.payload.data[0].quoteCurrency, 'USD');
    assert.equal(detail.payload.cached, true);
    assert.equal(fetchCount, 1);
  } finally {
    globalThis.fetch = oldFetch;
  }
});

test('normalizes historical stock candles from Twelve Data', async () => {
  const oldKey = process.env.TWELVEDATA_API_KEY;
  const oldFetch = globalThis.fetch;
  process.env.TWELVEDATA_API_KEY = 'test-key';
  globalThis.fetch = async (input) => {
    const requestUrl = new URL(input);
    assert.equal(requestUrl.pathname, '/time_series');
    assert.equal(requestUrl.searchParams.get('symbol'), 'AAPL');
    return providerResponse({
      values: [
        { datetime: '2026-12-14', open: '101', high: '103', low: '100', close: '102', volume: '1200' },
        { datetime: '2026-12-13', open: '99', high: '102', low: '98', close: '101', volume: '1400' }
      ]
    });
  };
  try {
    const { res, payload } = await callApi('/api/markets/history/AAPL?market=stocks&interval=1day&outputsize=2');
    assert.equal(res.statusCode, 200);
    assert.equal(payload.source, 'Twelve Data');
    assert.equal(payload.data.length, 2);
    assert.equal(payload.data[0].close, 102);
    assert.equal(payload.data[1].volume, 1400);
  } finally {
    globalThis.fetch = oldFetch;
    if (oldKey === undefined) delete process.env.TWELVEDATA_API_KEY;
    else process.env.TWELVEDATA_API_KEY = oldKey;
  }
});

test('falls back to Alpha Vantage daily commodity history when Twelve Data is absent', async () => {
  const keys = ['TWELVEDATA_API_KEY', 'ALPHA_VANTAGE_API_KEY'];
  const original = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  const oldFetch = globalThis.fetch;
  delete process.env.TWELVEDATA_API_KEY;
  process.env.ALPHA_VANTAGE_API_KEY = 'test-key';
  globalThis.fetch = async (input) => {
    const requestUrl = new URL(input);
    assert.equal(requestUrl.searchParams.get('function'), 'WTI');
    return providerResponse({ data: [{ date: '2026-12-14', value: '72.5' }, { date: '2026-12-13', value: '71.8' }] });
  };
  try {
    const { res, payload } = await callApi('/api/markets/history/CL?market=commodities&interval=1day&outputsize=2');
    assert.equal(res.statusCode, 200);
    assert.equal(payload.source, 'Alpha Vantage');
    assert.equal(payload.data[0].close, 72.5);
    assert.equal(payload.data[0].volume, null);
  } finally {
    globalThis.fetch = oldFetch;
    keys.forEach((key) => {
      if (original[key] === undefined) delete process.env[key];
      else process.env[key] = original[key];
    });
  }
});

test('uses Binance exchange tickers as an explicitly scoped crypto fallback', async () => {
  const oldFetch = globalThis.fetch;
  globalThis.fetch = async (input) => {
    const requestUrl = new URL(input);
    assert.equal(requestUrl.hostname, 'api.binance.com');
    assert.equal(requestUrl.searchParams.get('symbol'), 'BTCUSDT');
    return providerResponse({
      symbol: 'BTCUSDT',
      lastPrice: '87320.50',
      priceChangePercent: '2.10',
      highPrice: '88000',
      lowPrice: '85000',
      quoteVolume: '25000000000',
      closeTime: 1797250000000
    });
  };
  try {
    const { res, payload } = await callApi('/api/markets/crypto?symbols=BTCUSDT');
    assert.equal(res.statusCode, 200);
    assert.equal(payload.source, 'Binance');
    assert.equal(payload.data[0].price, 87320.5);
    assert.equal(payload.data[0].quoteCurrency, 'USDT');
    assert.equal(payload.data[0].marketCap, null);
    assert.match(payload.attribution, /Binance spot markets only/);
  } finally {
    globalThis.fetch = oldFetch;
  }
});

test('rejects invalid symbols and reports missing provider credentials as unavailable', async () => {
  const keys = ['TWELVEDATA_API_KEY', 'FINNHUB_API_KEY', 'ALPHA_VANTAGE_API_KEY'];
  const original = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  keys.forEach((key) => delete process.env[key]);
  try {
    const invalid = await callApi('/api/markets/commodities?symbols=NOT_A_REAL_SYMBOL');
    assert.equal(invalid.res.statusCode, 400);
    const unavailable = await callApi('/api/markets/stocks?symbols=MSFT');
    assert.equal(unavailable.res.statusCode, 503);
    assert.match(unavailable.payload.error, /No stocks data provider is configured/);
  } finally {
    keys.forEach((key) => {
      if (original[key] === undefined) delete process.env[key];
      else process.env[key] = original[key];
    });
  }
});
