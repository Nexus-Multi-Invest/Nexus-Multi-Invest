import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import authHandler from './api/auth.js';
import dashboardHandler from './api/dashboard.js';
import adminHandler from './api/admin.js';
import marketsHandler from './api/markets.js';
import p2pHandler from './api/p2p.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = __dirname;
const PORT = Number(process.env.PORT) || 3000;

const DEFAULT_COIN_IDS = [
  'bitcoin',
  'ethereum',
  'solana',
  'binancecoin',
  'ripple',
  'cardano',
  'avalanche-2',
  'chainlink'
];

const PRICE_CACHE_TTL_MS = Number(process.env.PRICE_CACHE_TTL_MS) || 30_000;
const priceCacheByKey = new Map();
const MARKET_DIRECTORY_CACHE_TTL_MS = Number(process.env.MARKET_DIRECTORY_CACHE_TTL_MS) || 60_000;
const marketDirectoryCache = new Map();
const marketPairsCache = new Map();
const legacyMarketRequests = new Map();
const LEGACY_MARKET_RATE_WINDOW_MS = 60_000;
const LEGACY_MARKET_RATE_LIMIT = 60;
const P2P_MAX_BODY_BYTES = 4_300_000;

function normalizeCoinIds(rawIds) {
  const list = Array.isArray(rawIds)
    ? rawIds
    : String(rawIds || '')
        .split(',')
        .map((id) => id.trim().toLowerCase())
        .filter(Boolean);

  const unique = [...new Set(list.length ? list : DEFAULT_COIN_IDS)].slice(0, 50);
  return unique.join(',');
}

function jsonResponse(res, statusCode, payload, extraHeaders = {}) {
  if (!res.headersSent) {
    res.statusCode = statusCode;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    for (const [key, value] of Object.entries(extraHeaders)) {
      res.setHeader(key, value);
    }
  }
  if (!res.writableEnded) {
    res.end(JSON.stringify(payload));
  }
}

function allowLegacyMarketRequest(req, res) {
  const client = req.socket?.remoteAddress || 'unknown';
  const now = Date.now();
  const current = legacyMarketRequests.get(client);
  if (!current || now - current.startedAt >= LEGACY_MARKET_RATE_WINDOW_MS) {
    if (!current && legacyMarketRequests.size >= 10_000) {
      legacyMarketRequests.delete(legacyMarketRequests.keys().next().value);
    }
    legacyMarketRequests.set(client, { startedAt: now, count: 1 });
    return true;
  }
  if (current.count >= LEGACY_MARKET_RATE_LIMIT) {
    res.statusCode = 429;
    res.setHeader('Retry-After', String(Math.ceil((LEGACY_MARKET_RATE_WINDOW_MS - (now - current.startedAt)) / 1000)));
    jsonResponse(res, 429, { error: 'Market data request limit reached. Retry shortly.' });
    return false;
  }
  current.count += 1;
  return true;
}

async function fetchCoinGeckoSimplePrice(ids, vsCurrencies = 'usd') {
  const url = new URL('https://api.coingecko.com/api/v3/simple/price');
  url.searchParams.set('ids', ids);
  url.searchParams.set('vs_currencies', vsCurrencies);
  url.searchParams.set('include_24hr_change', 'true');
  url.searchParams.set('include_24hr_vol', 'true');
  url.searchParams.set('include_market_cap', 'true');
  url.searchParams.set('include_last_updated_at', 'true');

  const headers = {
    Accept: 'application/json',
    'User-Agent': 'Nexus-Multi-Invest/1.0'
  };

  if (process.env.COINGECKO_API_KEY) {
    headers['x-cg-demo-api-key'] = process.env.COINGECKO_API_KEY;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8_000);

  try {
    const resp = await fetch(url, { headers, signal: controller.signal });
    if (!resp.ok) {
      const errorText = await resp.text().catch(() => '');
      throw new Error(`CoinGecko API returned ${resp.status}${errorText ? `: ${errorText.slice(0, 120)}` : ''}`);
    }
    return await resp.json();
  } finally {
    clearTimeout(timeoutId);
  }
}

async function getLiveCryptoPrices(rawIds) {
  const ids = normalizeCoinIds(rawIds);
  const cacheKey = `usd:${ids}`;
  const now = Date.now();
  const cached = priceCacheByKey.get(cacheKey);

  if (cached && now < cached.expiresAt) {
    return {
      ...cached.payload,
      cached: true,
      stale: false
    };
  }

  try {
    const rawPrices = await fetchCoinGeckoSimplePrice(ids, 'usd');
    const formatted = {};

    for (const id of ids.split(',')) {
      const entry = rawPrices?.[id];
      if (entry && typeof entry.usd === 'number') {
        formatted[id] = {
          id,
          usd: entry.usd,
          change24h: typeof entry.usd_24h_change === 'number' ? entry.usd_24h_change : null,
          volume24h: typeof entry.usd_24h_vol === 'number' ? entry.usd_24h_vol : null,
          marketCap: typeof entry.usd_market_cap === 'number' ? entry.usd_market_cap : null,
          lastUpdatedAt: entry.last_updated_at ? new Date(entry.last_updated_at * 1000).toISOString() : null
        };
      }
    }

    const payload = {
      source: 'coingecko',
      vsCurrency: 'usd',
      updatedAt: new Date().toISOString(),
      ttlMs: PRICE_CACHE_TTL_MS,
      prices: formatted
    };

    priceCacheByKey.set(cacheKey, {
      payload,
      expiresAt: now + PRICE_CACHE_TTL_MS
    });

    return {
      ...payload,
      cached: false,
      stale: false
    };
  } catch (err) {
    if (cached?.payload) {
      return {
        ...cached.payload,
        cached: true,
        stale: true,
        warning: err.message
      };
    }
    throw err;
  }
}

async function pricesHandler(req, res, url) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    jsonResponse(res, 405, { error: 'Method not allowed' }, { Allow: 'GET, HEAD, OPTIONS' });
    return;
  }

  try {
    const requestedIds = url?.searchParams?.get('ids');
    const data = await getLiveCryptoPrices(requestedIds);
    if (req.method === 'HEAD') {
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end();
      return;
    }
    jsonResponse(res, 200, data);
  } catch (err) {
    console.error('Price feed error:', err);
    jsonResponse(res, 502, {
      error: 'Unable to fetch live market prices right now',
      detail: err?.message || 'Upstream price error'
    });
  }
}

async function fetchCoinGeckoMarkets(page, ids = '') {
  const url = new URL('https://api.coingecko.com/api/v3/coins/markets');
  url.searchParams.set('vs_currency', 'usd');
  if (ids) {
    url.searchParams.set('ids', ids);
  } else {
    url.searchParams.set('order', 'market_cap_desc');
    url.searchParams.set('per_page', '100');
    url.searchParams.set('page', String(page));
  }
  url.searchParams.set('sparkline', 'false');
  url.searchParams.set('price_change_percentage', '24h');

  const headers = {
    Accept: 'application/json',
    'User-Agent': 'Nexus-Multi-Invest/1.0'
  };
  if (process.env.COINGECKO_API_KEY) {
    headers['x-cg-demo-api-key'] = process.env.COINGECKO_API_KEY;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8_000);
  try {
    const response = await fetch(url, { headers, signal: controller.signal });
    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      throw new Error(`CoinGecko API returned ${response.status}${errorText ? `: ${errorText.slice(0, 120)}` : ''}`);
    }
    return await response.json();
  } finally {
    clearTimeout(timeoutId);
  }
}

async function fetchCoinGeckoTickers(id) {
  const url = new URL(`https://api.coingecko.com/api/v3/coins/${encodeURIComponent(id)}/tickers`);
  url.searchParams.set('order', 'volume_desc');
  url.searchParams.set('per_page', '10');
  url.searchParams.set('page', '1');
  url.searchParams.set('depth', 'true');
  const headers = {
    Accept: 'application/json',
    'User-Agent': 'Nexus-Multi-Invest/1.0'
  };
  if (process.env.COINGECKO_API_KEY) {
    headers['x-cg-demo-api-key'] = process.env.COINGECKO_API_KEY;
  }
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8_000);
  try {
    const response = await fetch(url, { headers, signal: controller.signal });
    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      throw new Error(`CoinGecko API returned ${response.status}${errorText ? `: ${errorText.slice(0, 120)}` : ''}`);
    }
    return await response.json();
  } finally {
    clearTimeout(timeoutId);
  }
}

async function marketDirectoryHandler(req, res, url) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    jsonResponse(res, 405, { error: 'Method not allowed' }, { Allow: 'GET, HEAD, OPTIONS' });
    return;
  }

  const rawPage = url?.searchParams?.get('page') || '1';
  const requestedPage = Number(rawPage);
  if (!/^\d+$/.test(rawPage) || !Number.isInteger(requestedPage) || requestedPage < 1 || requestedPage > 100) {
    jsonResponse(res, 400, { error: 'Page must be an integer between 1 and 100' });
    return;
  }

  const rawIds = url?.searchParams?.get('ids') || '';
  const coinIds = rawIds ? [...new Set(rawIds.split(',').map((id) => id.trim().toLowerCase()))] : [];
  if (rawIds && (coinIds.length > 10 || coinIds.some((id) => !/^[a-z0-9-]{1,80}$/.test(id)))) {
    jsonResponse(res, 400, { error: 'Coin IDs must be valid CoinGecko IDs, with no more than 10 per request' });
    return;
  }

  const cacheKey = coinIds.length ? `ids:${coinIds.join(',')}` : `page:${requestedPage}`;
  const now = Date.now();
  const cached = marketDirectoryCache.get(cacheKey);
  if (cached && now < cached.expiresAt) {
    if (req.method === 'HEAD') {
      res.statusCode = 200;
      res.setHeader('Cache-Control', 'no-store');
      res.end();
      return;
    }
    jsonResponse(res, 200, { ...cached.payload, cached: true, stale: false });
    return;
  }

  try {
    const coins = await fetchCoinGeckoMarkets(requestedPage, coinIds.join(','));
    const latestCoinUpdate = coins
      .map((coin) => Date.parse(coin.last_updated || ''))
      .filter(Number.isFinite)
      .sort((a, b) => b - a)[0];
    const payload = {
      source: 'CoinGecko',
      attribution: 'Market data provided by CoinGecko. Prices are provider snapshots, not exchange-executable quotes.',
      updatedAt: latestCoinUpdate ? new Date(latestCoinUpdate).toISOString() : null,
      retrievedAt: new Date().toISOString(),
      page: requestedPage,
      pageSize: 100,
      coins
    };
    marketDirectoryCache.set(cacheKey, {
      payload,
      expiresAt: now + MARKET_DIRECTORY_CACHE_TTL_MS
    });
    if (req.method === 'HEAD') {
      res.statusCode = 200;
      res.setHeader('Cache-Control', 'no-store');
      res.end();
      return;
    }
    jsonResponse(res, 200, { ...payload, cached: false, stale: false });
  } catch (err) {
    if (cached?.payload) {
      if (req.method === 'HEAD') {
        res.statusCode = 200;
        res.setHeader('Cache-Control', 'no-store');
        res.end();
        return;
      }
      jsonResponse(res, 200, {
        ...cached.payload,
        cached: true,
        stale: true,
        warning: err.message
      });
      return;
    }
    console.error('Market directory error:', err);
    jsonResponse(res, 502, {
      error: 'Unable to load the CoinGecko market directory right now',
      detail: err?.message || 'Upstream market data error'
    });
  }
}

async function marketPairsHandler(req, res, url) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    jsonResponse(res, 405, { error: 'Method not allowed' }, { Allow: 'GET, HEAD, OPTIONS' });
    return;
  }
  const id = url?.searchParams?.get('id')?.trim().toLowerCase() || '';
  if (!/^[a-z0-9-]{1,80}$/.test(id)) {
    jsonResponse(res, 400, { error: 'A valid CoinGecko coin ID is required' });
    return;
  }

  const now = Date.now();
  const cached = marketPairsCache.get(id);
  if (cached && now < cached.expiresAt) {
    if (req.method === 'HEAD') {
      res.statusCode = 200;
      res.setHeader('Cache-Control', 'no-store');
      res.end();
      return;
    }
    jsonResponse(res, 200, { ...cached.payload, cached: true, stale: false });
    return;
  }

  try {
    const result = await fetchCoinGeckoTickers(id);
    const payload = {
      source: 'CoinGecko',
      retrievedAt: new Date().toISOString(),
      tickers: (result.tickers || []).map((ticker) => ({
        exchange: ticker.market?.name || '',
        base: ticker.base || '',
        target: ticker.target || '',
        volumeUsd: typeof ticker.converted_volume?.usd === 'number' ? ticker.converted_volume.usd : null,
        trustScore: ticker.trust_score || null,
        tradeUrl: typeof ticker.trade_url === 'string' && ticker.trade_url.startsWith('https://') ? ticker.trade_url : null
      }))
    };
    marketPairsCache.set(id, { payload, expiresAt: now + MARKET_DIRECTORY_CACHE_TTL_MS });
    if (req.method === 'HEAD') {
      res.statusCode = 200;
      res.setHeader('Cache-Control', 'no-store');
      res.end();
      return;
    }
    jsonResponse(res, 200, { ...payload, cached: false, stale: false });
  } catch (err) {
    if (cached?.payload) {
      if (req.method === 'HEAD') {
        res.statusCode = 200;
        res.setHeader('Cache-Control', 'no-store');
        res.end();
        return;
      }
      jsonResponse(res, 200, { ...cached.payload, cached: true, stale: true, warning: err.message });
      return;
    }
    console.error('Market pairs error:', err);
    jsonResponse(res, 502, {
      error: 'Unable to load trading pairs from CoinGecko right now',
      detail: err?.message || 'Upstream market data error'
    });
  }
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8'
};

const API_ROUTES = {
  '/api/auth': authHandler,
  '/api/dashboard': dashboardHandler,
  '/api/admin': adminHandler,
  '/api/p2p': p2pHandler,
  '/api/prices': pricesHandler,
  '/api/market-directory': marketDirectoryHandler,
  '/api/market-pairs': marketPairsHandler
};

async function readBodyBuffer(req, maxBytes = Number.POSITIVE_INFINITY) {
  if (typeof req.arrayBuffer === 'function' && !req.readable) {
    const ab = await req.arrayBuffer();
    if (ab.byteLength > maxBytes) throw Object.assign(new Error('Request body is too large.'), { statusCode: 413 });
    return Buffer.from(ab);
  }

  const chunks = [];
  let totalBytes = 0;
  let tooLarge = false;
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buffer.length;
    if (totalBytes > maxBytes) {
      tooLarge = true;
      continue;
    }
    chunks.push(buffer);
  }
  if (tooLarge) throw Object.assign(new Error('Request body is too large.'), { statusCode: 413 });
  return Buffer.concat(chunks);
}

function attachBody(req, parsedBody) {
  try {
    req.body = parsedBody;
  } catch {
    Object.defineProperty(req, 'body', {
      value: parsedBody,
      writable: true,
      configurable: true,
      enumerable: true
    });
  }
}

function enhanceResponse(res) {
  if (typeof res.status !== 'function') {
    res.status = (code) => {
      res.statusCode = code;
      return res;
    };
  }

  if (typeof res.json !== 'function') {
    res.json = (data) => {
      if (!res.headersSent) {
        res.statusCode = res.statusCode || 200;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
      }
      res.end(JSON.stringify(data));
    };
  }

  return res;
}

async function forwardToHandler(req, res, url, handler, maxBodyBytes = Number.POSITIVE_INFINITY) {
  let rawBuffer;
  try {
    rawBuffer = await readBodyBuffer(req, maxBodyBytes);
  } catch (error) {
    if (error.statusCode === 413) {
      jsonResponse(res, 413, { error: 'Request body exceeds the allowed size.' });
      return;
    }
    throw error;
  }
  const rawBody = rawBuffer.toString('utf8');

  let parsedBody = {};
  if (rawBody) {
    try {
      parsedBody = JSON.parse(rawBody);
    } catch {
      parsedBody = {};
    }
  }

  attachBody(req, parsedBody);
  enhanceResponse(res);

  try {
    const result = await handler(req, res, url);

    // Support handlers that return a Web Response object
    if (result && typeof result.arrayBuffer === 'function') {
      res.statusCode = result.status || 200;
      result.headers.forEach((value, key) => {
        res.setHeader(key, value);
      });
      const buf = Buffer.from(await result.arrayBuffer());
      if (!res.writableEnded) res.end(buf);
      return;
    }

    if (!res.writableEnded) {
      res.end();
    }
  } catch (err) {
    console.error('API handler error:', err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
    }
    if (!res.writableEnded) {
      res.end(JSON.stringify({ error: err?.message || 'Internal server error' }));
    }
  }
}

async function serveStaticFile(req, res, pathname) {
  let targetPath = pathname === '/' ? '/index.html' : pathname;
  targetPath = decodeURIComponent(targetPath);

  // Prevent directory traversal outside ROOT_DIR
  const resolved = path.resolve(ROOT_DIR, '.' + targetPath);
  if (!resolved.startsWith(ROOT_DIR + path.sep) && resolved !== ROOT_DIR) {
    res.statusCode = 403;
    res.end('Forbidden');
    return;
  }

  try {
    let filePath = resolved;
    let stat = await fs.stat(filePath).catch(() => null);

    if (!stat && !path.extname(filePath)) {
      const htmlCandidate = filePath + '.html';
      const htmlStat = await fs.stat(htmlCandidate).catch(() => null);
      if (htmlStat?.isFile()) {
        filePath = htmlCandidate;
        stat = htmlStat;
      }
    }

    if (!stat || !stat.isFile()) {
      res.statusCode = 404;
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.end('Not found');
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    res.statusCode = 200;
    res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');

    if (req.method === 'HEAD') {
      res.end();
      return;
    }

    const data = await fs.readFile(filePath);
    res.end(data);
  } catch (err) {
    console.error('Static file error:', err);
    res.statusCode = 500;
    res.end('Internal server error');
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const pathname = url.pathname;

  // CORS support in case frontend is ever served from another origin
  const origin = req.headers.origin;
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  }

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  const apiHandler = API_ROUTES[pathname];
  if (apiHandler) {
    if (['/api/prices', '/api/market-directory', '/api/market-pairs'].includes(pathname) && !allowLegacyMarketRequest(req, res)) {
      return;
    }
    await forwardToHandler(req, res, url, apiHandler, pathname === '/api/p2p' ? P2P_MAX_BODY_BYTES : undefined);
    return;
  }

  if (pathname.startsWith('/api/markets/')) {
    await forwardToHandler(req, res, url, marketsHandler);
    return;
  }

  await serveStaticFile(req, res, pathname);
});

server.listen(PORT, () => {
  console.log(`Nexus server listening on port ${PORT}`);
});
