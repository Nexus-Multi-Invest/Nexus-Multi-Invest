const params = new URLSearchParams(location.search);
const market = params.get('market') || '';
const id = params.get('id') || '';
const symbol = params.get('symbol') || '';
const name = params.get('name') || symbol || 'Market asset';
const validMarkets = new Set(['stocks', 'commodities', 'crypto']);
const chartSymbols = {
  bitcoin: 'BINANCE:BTCUSDT',
  ethereum: 'BINANCE:ETHUSDT',
  solana: 'BINANCE:SOLUSDT',
  ripple: 'BINANCE:XRPUSDT'
};
const formatMoney = (value, currency) => typeof value === 'number' && Number.isFinite(value)
  ? (() => {
    const options = { maximumFractionDigits: value < 1 ? 6 : 2 };
    const code = typeof currency === 'string' && /^[A-Z0-9]{3,8}$/i.test(currency) ? currency.toUpperCase() : '';
    if (code.length === 3) {
      try {
        return new Intl.NumberFormat('en-US', { ...options, style: 'currency', currency: code }).format(value);
      } catch {
        return `${new Intl.NumberFormat('en-US', options).format(value)} ${code}`;
      }
    }
    const formatted = new Intl.NumberFormat('en-US', options).format(value);
    return code ? `${formatted} ${code}` : formatted;
  })()
  : '—';
const formatCompact = (value) => typeof value === 'number' && Number.isFinite(value) && value > 0
  ? new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 }).format(value)
  : '—';
const safeText = (selector, value) => { document.querySelector(selector).textContent = value; };
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);

function renderChart(chartSymbol) {
  const chart = document.getElementById('assetChart');
  if (!chartSymbol || !/^[A-Z0-9._-]+:[A-Z0-9._-]+$/.test(chartSymbol)) {
    chart.innerHTML = '<div class="flex h-full items-center justify-center px-6 text-center text-xs text-slate-500">A TradingView chart is not configured for this market listing.</div>';
    return;
  }
  chart.innerHTML = '<div id="tradingViewAssetWidget" class="h-full"></div>';
  const mount = () => {
    if (!window.TradingView || !document.getElementById('tradingViewAssetWidget')) return;
    new window.TradingView.widget({
      autosize: true,
      symbol: chartSymbol,
      interval: 'D',
      timezone: 'Etc/UTC',
      theme: 'dark',
      style: '1',
      locale: 'en',
      enable_publishing: false,
      allow_symbol_change: false,
      hide_side_toolbar: true,
      support_host: 'https://www.tradingview.com',
      container_id: 'tradingViewAssetWidget'
    });
  };
  const script = document.createElement('script');
  script.src = 'https://s3.tradingview.com/tv.js';
  script.async = true;
  script.onload = mount;
  script.onerror = () => {
    chart.innerHTML = '<div class="flex h-full items-center justify-center px-6 text-center text-xs text-slate-500">TradingView chart could not be loaded.</div>';
  };
  document.head.append(script);
}

async function loadAsset() {
  safeText('#assetTitle', `${name} (${symbol || '—'})`);
  safeText('#assetCategory', params.get('category') || market || 'Market asset');
  const venue = market === 'stocks'
    ? `${params.get('exchange') || 'Exchange unspecified'} · ${params.get('country') || 'Country unspecified'}`
    : market === 'commodities'
      ? params.get('unit') || 'Commodity listing'
      : 'Global markets · multiple venues';
  safeText('#assetVenue', venue);
  renderChart(market === 'crypto' ? chartSymbols[id] || '' : params.get('chart') || '');

  if (!validMarkets.has(market)) {
    safeText('#assetStatus', 'Market type is missing or invalid. Return to the Market Explorer and select a listing.');
    return;
  }
  const assetId = market === 'crypto' ? id : symbol;
  const validId = market === 'crypto' ? /^[a-z0-9-]{1,80}$/.test(assetId) : /^[A-Za-z0-9._/-]{1,80}$/.test(assetId);
  if (!validId) {
    safeText('#assetStatus', 'This listing has no valid provider identifier; market data is unavailable.');
    return;
  }
  loadHistory(assetId);
  const payload = await refreshAssetQuote(assetId);
  if (market === 'crypto' && payload?.source === 'CoinGecko') await loadMarketPairs(id);
  window.setInterval(() => refreshAssetQuote(assetId), 120_000);
}

async function refreshAssetQuote(assetId) {
  try {
    const response = await fetch(`/api/markets/asset/${encodeURIComponent(assetId)}?market=${encodeURIComponent(market)}`, { headers: { Accept: 'application/json' } });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.detail || payload.error || 'Provider request failed');
    const asset = payload.data?.[0];
    if (!asset || typeof asset.price !== 'number') throw new Error(`No verified ${market} quote is currently available`);
    safeText('#quotePrice', formatMoney(asset.price, asset.quoteCurrency));
    const change = typeof asset.change24h === 'number' ? asset.change24h : null;
    safeText('#quoteChange', change === null ? '—' : `${change > 0 ? '+' : ''}${change.toFixed(2)}%`);
    safeText('#quoteMarketCap', formatCompact(asset.marketCap));
    safeText('#quoteVolume', formatCompact(asset.volume24h));
    const dataTime = asset.lastUpdatedAt ? new Date(asset.lastUpdatedAt).toLocaleString() : 'provider timestamp unavailable';
    const retrievedTime = payload.retrievedAt ? new Date(payload.retrievedAt).toLocaleString() : 'retrieval time unavailable';
    safeText('#assetStatus', `${asset.source || payload.source || 'Market provider'} · ${asset.quoteCurrency || 'Quote currency unspecified'} · ${asset.delay || 'Provider-reported data'} · updated ${dataTime}; retrieved ${retrievedTime}. ${asset.marketStatus === 'unknown' ? 'Market status unavailable.' : ''}${payload.stale ? ' Cached stale response.' : payload.cached ? ' Cached provider response.' : ''} Auto-refresh every 2 minutes.`);
    return payload;
  } catch (error) {
    safeText('#assetStatus', `${market} market data is unavailable: ${error.message}`);
    return null;
  }
}

async function loadHistory(assetId) {
  const chart = document.getElementById('historyChart');
  try {
    const query = new URLSearchParams({
      market,
      interval: '1day',
      outputsize: '100',
      days: '30'
    });
    const response = await fetch(`/api/markets/history/${encodeURIComponent(assetId)}?${query}`, { headers: { Accept: 'application/json' } });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.detail || payload.error || 'Provider history request failed');
    const values = Array.isArray(payload.data)
      ? payload.data
      : (payload.prices || []).map(([time, close]) => ({ time: new Date(time).toISOString(), close }));
    const points = values.filter((point) => Number.isFinite(point.close) && Number.isFinite(Date.parse(point.time)));
    if (points.length < 2) throw new Error('The provider returned fewer than two historical prices');
    const prices = points.map((point) => point.close);
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    const span = max - min || 1;
    const polyline = prices.map((price, index) => {
      const x = 8 + (index / (prices.length - 1)) * 624;
      const y = 104 - ((price - min) / span) * 88;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(' ');
    chart.innerHTML = `<svg viewBox="0 0 640 120" class="h-full w-full" role="presentation" preserveAspectRatio="none">
      <line x1="8" y1="16" x2="632" y2="16" stroke="#1e293b"/><line x1="8" y1="60" x2="632" y2="60" stroke="#1e293b"/><line x1="8" y1="104" x2="632" y2="104" stroke="#1e293b"/>
      <polyline points="${polyline}" fill="none" stroke="#38bdf8" stroke-width="2"/>
      <text x="8" y="12" fill="#94a3b8" font-size="9">${formatMoney(max)}</text><text x="8" y="118" fill="#94a3b8" font-size="9">${formatMoney(min)}</text>
    </svg>`;
    safeText('#historySource', `${payload.source || 'Market provider'} · ${points.length} provider points`);
  } catch (error) {
    chart.textContent = `Historical data unavailable: ${error.message}`;
    safeText('#historySource', 'Unavailable');
  }
}

async function loadMarketPairs(coinId) {
  const container = document.getElementById('marketPairs');
  container.innerHTML = '<div class="text-xs text-slate-400">Loading available market pairs from CoinGecko…</div>';
  try {
    const response = await fetch(`/api/market-pairs?id=${encodeURIComponent(coinId)}`, { headers: { Accept: 'application/json' } });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.detail || payload.error || 'Pair data request failed');
    const tickers = payload.tickers || [];
    if (!tickers.length) {
      container.innerHTML = '<div class="text-xs text-slate-400">No market pairs are currently available from CoinGecko for this asset.</div>';
      return;
    }
    container.innerHTML = `
      <h2 class="mb-2 font-bold text-white">Available market pairs <span class="text-xs font-normal text-slate-500">· CoinGecko</span></h2>
      <div class="pairs-scroll rounded-xl border border-slate-800">
        <table class="w-full min-w-[480px] text-left text-xs">
          <thead class="bg-slate-900/80 text-[10px] uppercase tracking-wider text-slate-500"><tr><th class="px-3 py-2">Exchange</th><th class="px-3 py-2">Pair</th><th class="px-3 py-2">24h volume (USD)</th><th class="px-3 py-2">Trust</th></tr></thead>
          <tbody class="divide-y divide-slate-800/70">${tickers.map((ticker) => {
            const exchange = escapeHtml(ticker.exchange || 'Unknown exchange');
            const pair = `${escapeHtml(ticker.base)}/${escapeHtml(ticker.target)}`;
            const volume = formatCompact(ticker.volumeUsd);
            const trust = escapeHtml(ticker.trustScore || 'Not rated');
            const exchangeCell = ticker.tradeUrl
              ? `<a href="${escapeHtml(ticker.tradeUrl)}" target="_blank" rel="noopener noreferrer" class="text-sky-300 hover:underline">${exchange}</a>`
              : exchange;
            return `<tr><td class="px-3 py-2 text-slate-300">${exchangeCell}</td><td class="px-3 py-2 font-semibold text-white">${pair}</td><td class="px-3 py-2 text-slate-400">${volume}</td><td class="px-3 py-2 text-slate-400">${trust}</td></tr>`;
          }).join('')}</tbody>
        </table>
      </div>
      <p class="mt-2 text-[10px] text-slate-500">Pairs and exchange details are provider-reported and may be incomplete or delayed.</p>`;
  } catch (error) {
    container.textContent = `Market pairs unavailable: ${error.message}`;
    container.className = 'mt-4 text-xs text-slate-400';
  }
}

if (window.lucide) lucide.createIcons();
loadAsset();
