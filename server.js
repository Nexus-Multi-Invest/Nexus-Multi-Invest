import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import authHandler from './api/auth.js';
import dashboardHandler from './api/dashboard.js';
import adminHandler from './api/admin.js';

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
          change24h: typeof entry.usd_24h_change === 'number' ? entry.usd_24h_change : 0,
          volume24h: typeof entry.usd_24h_vol === 'number' ? entry.usd_24h_vol : 0,
          marketCap: typeof entry.usd_market_cap === 'number' ? entry.usd_market_cap : 0,
          lastUpdatedAt: entry.last_updated_at ? new Date(entry.last_updated_at * 1000).toISOString() : new Date().toISOString()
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
  '/api/prices': pricesHandler
};

async function readBodyBuffer(req) {
  if (typeof req.arrayBuffer === 'function' && !req.readable) {
    const ab = await req.arrayBuffer();
    return Buffer.from(ab);
  }

  const chunks = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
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

async function forwardToHandler(req, res, url, handler) {
  const rawBuffer = await readBodyBuffer(req);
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
    await forwardToHandler(req, res, url, apiHandler);
    return;
  }

  await serveStaticFile(req, res, pathname);
});

server.listen(PORT, () => {
  console.log(`Nexus server listening on port ${PORT}`);
});
