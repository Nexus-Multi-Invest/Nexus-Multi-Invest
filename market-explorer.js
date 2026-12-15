const stockDirectory = [
  { symbol: 'AAPL', name: 'Apple Inc.', exchange: 'NASDAQ', country: 'United States', industry: 'Technology', chart: 'NASDAQ:AAPL' },
  { symbol: 'MSFT', name: 'Microsoft Corporation', exchange: 'NASDAQ', country: 'United States', industry: 'Technology', chart: 'NASDAQ:MSFT' },
  { symbol: 'NVDA', name: 'NVIDIA Corporation', exchange: 'NASDAQ', country: 'United States', industry: 'Technology', chart: 'NASDAQ:NVDA' },
  { symbol: 'GOOGL', name: 'Alphabet Inc.', exchange: 'NASDAQ', country: 'United States', industry: 'Technology', chart: 'NASDAQ:GOOGL' },
  { symbol: 'AMZN', name: 'Amazon.com, Inc.', exchange: 'NASDAQ', country: 'United States', industry: 'Consumer Goods', chart: 'NASDAQ:AMZN' },
  { symbol: 'META', name: 'Meta Platforms, Inc.', exchange: 'NASDAQ', country: 'United States', industry: 'Technology', chart: 'NASDAQ:META' },
  { symbol: 'AVGO', name: 'Broadcom Inc.', exchange: 'NASDAQ', country: 'United States', industry: 'Technology', chart: 'NASDAQ:AVGO' },
  { symbol: 'CSCO', name: 'Cisco Systems, Inc.', exchange: 'NASDAQ', country: 'United States', industry: 'Technology', chart: 'NASDAQ:CSCO' },
  { symbol: 'ADBE', name: 'Adobe Inc.', exchange: 'NASDAQ', country: 'United States', industry: 'Technology', chart: 'NASDAQ:ADBE' },
  { symbol: 'INTC', name: 'Intel Corporation', exchange: 'NASDAQ', country: 'United States', industry: 'Technology', chart: 'NASDAQ:INTC' },
  { symbol: 'TSLA', name: 'Tesla, Inc.', exchange: 'NASDAQ', country: 'United States', industry: 'Automotive', chart: 'NASDAQ:TSLA' },
  { symbol: 'COST', name: 'Costco Wholesale Corporation', exchange: 'NASDAQ', country: 'United States', industry: 'Consumer Goods', chart: 'NASDAQ:COST' },
  { symbol: 'PEP', name: 'PepsiCo, Inc.', exchange: 'NASDAQ', country: 'United States', industry: 'Consumer Goods', chart: 'NASDAQ:PEP' },
  { symbol: 'AMGN', name: 'Amgen Inc.', exchange: 'NASDAQ', country: 'United States', industry: 'Healthcare & Pharmaceuticals', chart: 'NASDAQ:AMGN' },
  { symbol: 'SBUX', name: 'Starbucks Corporation', exchange: 'NASDAQ', country: 'United States', industry: 'Consumer Goods', chart: 'NASDAQ:SBUX' },
  { symbol: 'JPM', name: 'JPMorgan Chase & Co.', exchange: 'NYSE', country: 'United States', industry: 'Banking & Finance', chart: 'NYSE:JPM' },
  { symbol: 'BRK.B', name: 'Berkshire Hathaway Inc.', exchange: 'NYSE', country: 'United States', industry: 'Banking & Finance', chart: 'NYSE:BRK.B' },
  { symbol: 'LLY', name: 'Eli Lilly and Company', exchange: 'NYSE', country: 'United States', industry: 'Healthcare & Pharmaceuticals', chart: 'NYSE:LLY' },
  { symbol: 'XOM', name: 'Exxon Mobil Corporation', exchange: 'NYSE', country: 'United States', industry: 'Energy', chart: 'NYSE:XOM' },
  { symbol: 'WMT', name: 'Walmart Inc.', exchange: 'NYSE', country: 'United States', industry: 'Consumer Goods', chart: 'NYSE:WMT' },
  { symbol: 'V', name: 'Visa Inc.', exchange: 'NYSE', country: 'United States', industry: 'Banking & Finance', chart: 'NYSE:V' },
  { symbol: 'JNJ', name: 'Johnson & Johnson', exchange: 'NYSE', country: 'United States', industry: 'Healthcare & Pharmaceuticals', chart: 'NYSE:JNJ' },
  { symbol: 'CAT', name: 'Caterpillar Inc.', exchange: 'NYSE', country: 'United States', industry: 'Industrial', chart: 'NYSE:CAT' },
  { symbol: 'CVX', name: 'Chevron Corporation', exchange: 'NYSE', country: 'United States', industry: 'Energy', chart: 'NYSE:CVX' },
  { symbol: 'PLD', name: 'Prologis, Inc.', exchange: 'NYSE', country: 'United States', industry: 'Real Estate', chart: 'NYSE:PLD' },
  { symbol: 'FCX', name: 'Freeport-McMoRan Inc.', exchange: 'NYSE', country: 'United States', industry: 'Mining', chart: 'NYSE:FCX' },
  { symbol: 'SPY', name: 'SPDR S&P 500 ETF Trust', exchange: 'NYSE Arca', country: 'United States', industry: 'ETFs and other listed funds', chart: 'AMEX:SPY' },
  { symbol: 'QQQ', name: 'Invesco QQQ Trust', exchange: 'NASDAQ', country: 'United States', industry: 'ETFs and other listed funds', chart: 'NASDAQ:QQQ' },
  { symbol: 'HSBA', name: 'HSBC Holdings plc', exchange: 'London Stock Exchange', country: 'United Kingdom', industry: 'Banking & Finance', chart: 'LSE:HSBA' },
  { symbol: 'SHEL', name: 'Shell plc', exchange: 'London Stock Exchange', country: 'United Kingdom', industry: 'Energy', chart: 'LSE:SHEL' },
  { symbol: 'AZN', name: 'AstraZeneca PLC', exchange: 'London Stock Exchange', country: 'United Kingdom', industry: 'Healthcare & Pharmaceuticals', chart: 'LSE:AZN' },
  { symbol: 'ULVR', name: 'Unilever PLC', exchange: 'London Stock Exchange', country: 'United Kingdom', industry: 'Consumer Goods', chart: 'LSE:ULVR' },
  { symbol: 'GSK', name: 'GSK plc', exchange: 'London Stock Exchange', country: 'United Kingdom', industry: 'Healthcare & Pharmaceuticals', chart: 'LSE:GSK' },
  { symbol: 'BP.', name: 'BP p.l.c.', exchange: 'London Stock Exchange', country: 'United Kingdom', industry: 'Energy', chart: 'LSE:BP.' },
  { symbol: 'HSBA', name: 'HSBC Holdings plc', exchange: 'Hong Kong Stock Exchange', country: 'Hong Kong', industry: 'Banking & Finance', chart: 'HKEX:5' },
  { symbol: 'ASML', name: 'ASML Holding N.V.', exchange: 'Euronext Amsterdam', country: 'Netherlands', industry: 'Technology', chart: 'EURONEXT:ASML' },
  { symbol: 'SAP', name: 'SAP SE', exchange: 'XETRA', country: 'Germany', industry: 'Technology', chart: 'XETR:SAP' },
  { symbol: 'SIE', name: 'Siemens AG', exchange: 'XETRA', country: 'Germany', industry: 'Industrial', chart: 'XETR:SIE' },
  { symbol: 'MC', name: 'LVMH Moët Hennessy Louis Vuitton SE', exchange: 'Euronext Paris', country: 'France', industry: 'Consumer Goods', chart: 'EURONEXT:MC' },
  { symbol: 'OR', name: "L'Oréal S.A.", exchange: 'Euronext Paris', country: 'France', industry: 'Consumer Goods', chart: 'EURONEXT:OR' },
  { symbol: 'NOVO B', name: 'Novo Nordisk A/S', exchange: 'Nasdaq Copenhagen', country: 'Denmark', industry: 'Healthcare & Pharmaceuticals', chart: 'OMXCOP:NOVO_B' },
  { symbol: 'NESN', name: 'Nestlé S.A.', exchange: 'SIX Swiss Exchange', country: 'Switzerland', industry: 'Consumer Goods', chart: 'SIX:NESN' },
  { symbol: '7203', name: 'Toyota Motor Corporation', exchange: 'Tokyo Stock Exchange', country: 'Japan', industry: 'Automotive', chart: 'TSE:7203' },
  { symbol: '6758', name: 'Sony Group Corporation', exchange: 'Tokyo Stock Exchange', country: 'Japan', industry: 'Technology', chart: 'TSE:6758' },
  { symbol: '005930', name: 'Samsung Electronics Co., Ltd.', exchange: 'Korea Exchange', country: 'South Korea', industry: 'Technology', chart: 'KRX:005930' },
  { symbol: 'TSM', name: 'Taiwan Semiconductor Manufacturing Co.', exchange: 'NYSE', country: 'Taiwan', industry: 'Technology', chart: 'NYSE:TSM' },
  { symbol: '0700', name: 'Tencent Holdings Limited', exchange: 'Hong Kong Stock Exchange', country: 'China', industry: 'Technology', chart: 'HKEX:700' },
  { symbol: 'BABA', name: 'Alibaba Group Holding Limited', exchange: 'NYSE', country: 'China', industry: 'Consumer Goods', chart: 'NYSE:BABA' },
  { symbol: 'RELIANCE', name: 'Reliance Industries Limited', exchange: 'National Stock Exchange of India', country: 'India', industry: 'Energy', chart: 'NSE:RELIANCE' },
  { symbol: 'INFY', name: 'Infosys Limited', exchange: 'NYSE', country: 'India', industry: 'Technology', chart: 'NYSE:INFY' },
  { symbol: 'CBA', name: 'Commonwealth Bank of Australia', exchange: 'Australian Securities Exchange', country: 'Australia', industry: 'Banking & Finance', chart: 'ASX:CBA' },
  { symbol: 'BHP', name: 'BHP Group Limited', exchange: 'Australian Securities Exchange', country: 'Australia', industry: 'Mining', chart: 'ASX:BHP' },
  { symbol: 'SQURPHARMA', name: 'Square Pharmaceuticals PLC', exchange: 'Dhaka Stock Exchange', country: 'Bangladesh', industry: 'Healthcare & Pharmaceuticals', chart: null },
  { symbol: 'GP', name: 'Grameenphone Ltd.', exchange: 'Dhaka Stock Exchange', country: 'Bangladesh', industry: 'Telecommunications', chart: null },
  { symbol: 'BRACBANK', name: 'BRAC Bank PLC', exchange: 'Dhaka Stock Exchange', country: 'Bangladesh', industry: 'Banking & Finance', chart: null },
  { symbol: 'BEXIMCO', name: 'BEXIMCO Pharmaceuticals Ltd.', exchange: 'Dhaka Stock Exchange', country: 'Bangladesh', industry: 'Healthcare & Pharmaceuticals', chart: null },
  { symbol: 'WALTONHIL', name: 'Walton Hi-Tech Industries PLC', exchange: 'Dhaka Stock Exchange', country: 'Bangladesh', industry: 'Consumer Goods', chart: null },
  { symbol: 'BATBC', name: 'British American Tobacco Bangladesh Company Ltd.', exchange: 'Dhaka Stock Exchange', country: 'Bangladesh', industry: 'Consumer Goods', chart: null },
  { symbol: 'SQURPHARMA', name: 'Square Pharmaceuticals PLC', exchange: 'Chittagong Stock Exchange', country: 'Bangladesh', industry: 'Healthcare & Pharmaceuticals', chart: null },
  { symbol: 'GP', name: 'Grameenphone Ltd.', exchange: 'Chittagong Stock Exchange', country: 'Bangladesh', industry: 'Telecommunications', chart: null },
  { symbol: 'BEXIMCO', name: 'BEXIMCO Pharmaceuticals Ltd.', exchange: 'Chittagong Stock Exchange', country: 'Bangladesh', industry: 'Healthcare & Pharmaceuticals', chart: null }
];

const commodityDirectory = [
  { symbol: 'XAUUSD', name: 'Gold', category: 'Precious Metals', exchange: 'COMEX', unit: 'USD / troy ounce', chart: 'TVC:GOLD' },
  { symbol: 'XAGUSD', name: 'Silver', category: 'Precious Metals', exchange: 'COMEX', unit: 'USD / troy ounce', chart: 'TVC:SILVER' },
  { symbol: 'XPTUSD', name: 'Platinum', category: 'Precious Metals', exchange: 'NYMEX', unit: 'USD / troy ounce', chart: null },
  { symbol: 'XPDUSD', name: 'Palladium', category: 'Precious Metals', exchange: 'NYMEX', unit: 'USD / troy ounce', chart: null },
  { symbol: 'CL', name: 'Crude Oil (WTI)', category: 'Energy', exchange: 'NYMEX', unit: 'USD / barrel', chart: 'TVC:USOIL' },
  { symbol: 'BZ', name: 'Brent Crude', category: 'Energy', exchange: 'ICE Futures Europe', unit: 'USD / barrel', chart: 'TVC:UKOIL' },
  { symbol: 'NG', name: 'Natural Gas', category: 'Energy', exchange: 'NYMEX', unit: 'USD / MMBtu', chart: 'TVC:NATGAS' },
  { symbol: 'HO', name: 'Heating Oil', category: 'Energy', exchange: 'NYMEX', unit: 'USD / gallon', chart: null },
  { symbol: 'RB', name: 'Gasoline', category: 'Energy', exchange: 'NYMEX', unit: 'USD / gallon', chart: null },
  { symbol: 'ZW', name: 'Wheat', category: 'Agricultural Products', exchange: 'CBOT', unit: 'USD / bushel', chart: null },
  { symbol: 'ZC', name: 'Corn', category: 'Agricultural Products', exchange: 'CBOT', unit: 'USD / bushel', chart: null },
  { symbol: 'ZS', name: 'Soybeans', category: 'Agricultural Products', exchange: 'CBOT', unit: 'USD / bushel', chart: null },
  { symbol: 'ZR', name: 'Rice', category: 'Agricultural Products', exchange: 'CBOT', unit: 'USD / cwt', chart: null },
  { symbol: 'KC', name: 'Coffee', category: 'Agricultural Products', exchange: 'ICE Futures U.S.', unit: 'US cents / pound', chart: null },
  { symbol: 'CC', name: 'Cocoa', category: 'Agricultural Products', exchange: 'ICE Futures U.S.', unit: 'USD / tonne', chart: null },
  { symbol: 'SB', name: 'Sugar', category: 'Agricultural Products', exchange: 'ICE Futures U.S.', unit: 'US cents / pound', chart: null },
  { symbol: 'CT', name: 'Cotton', category: 'Agricultural Products', exchange: 'ICE Futures U.S.', unit: 'US cents / pound', chart: null },
  { symbol: 'HG', name: 'Copper', category: 'Industrial Metals', exchange: 'COMEX', unit: 'USD / pound', chart: 'TVC:COPPER' },
  { symbol: 'ALI', name: 'Aluminum', category: 'Industrial Metals', exchange: 'London Metal Exchange', unit: 'USD / tonne', chart: null },
  { symbol: 'NI', name: 'Nickel', category: 'Industrial Metals', exchange: 'London Metal Exchange', unit: 'USD / tonne', chart: null },
  { symbol: 'ZNC', name: 'Zinc', category: 'Industrial Metals', exchange: 'London Metal Exchange', unit: 'USD / tonne', chart: null },
  { symbol: 'LEAD', name: 'Lead', category: 'Industrial Metals', exchange: 'London Metal Exchange', unit: 'USD / tonne', chart: null }
];

const cryptoCategoryById = new Map([
  ['bitcoin', 'Bitcoin and major cryptocurrencies'],
  ['ethereum', 'Ethereum ecosystem'],
  ['wrapped-bitcoin', 'Bitcoin and major cryptocurrencies'],
  ['solana', 'Layer 1 networks'],
  ['binancecoin', 'Layer 1 networks'],
  ['ripple', 'Layer 1 networks'],
  ['cardano', 'Layer 1 networks'],
  ['avalanche-2', 'Layer 1 networks'],
  ['tron', 'Layer 1 networks'],
  ['polkadot', 'Layer 1 networks'],
  ['chainlink', 'AI and data tokens'],
  ['matic-network', 'Layer 2 networks'],
  ['arbitrum', 'Layer 2 networks'],
  ['optimism', 'Layer 2 networks'],
  ['immutable-x', 'Layer 2 networks'],
  ['uniswap', 'DeFi tokens'],
  ['aave', 'DeFi tokens'],
  ['maker', 'DeFi tokens'],
  ['lido-dao', 'DeFi tokens'],
  ['the-graph', 'AI and data tokens'],
  ['fetch-ai', 'AI and data tokens'],
  ['render-token', 'AI and data tokens'],
  ['binance-usd', 'Stablecoins'],
  ['tether', 'Stablecoins'],
  ['usd-coin', 'Stablecoins'],
  ['dai', 'Stablecoins'],
  ['okb', 'Exchange tokens'],
  ['kucoin-shares', 'Exchange tokens'],
  ['unus-sed-leo', 'Exchange tokens'],
  ['the-open-network', 'Layer 1 networks'],
  ['near', 'Layer 1 networks'],
  ['cosmos', 'Layer 1 networks'],
  ['internet-computer', 'Layer 1 networks'],
  ['aptos', 'Layer 1 networks'],
  ['sui', 'Layer 1 networks'],
  ['dogecoin', 'Meme coins'],
  ['shiba-inu', 'Meme coins'],
  ['pepe', 'Meme coins'],
  ['floki', 'Meme coins'],
  ['the-sandbox', 'Gaming and metaverse tokens'],
  ['decentraland', 'Gaming and metaverse tokens'],
  ['axie-infinity', 'Gaming and metaverse tokens'],
  ['gala', 'Gaming and metaverse tokens'],
  ['immutable-x', 'Gaming and metaverse tokens']
]);

const cryptoCategories = [
  'Bitcoin and major cryptocurrencies', 'Ethereum ecosystem', 'Layer 1 networks',
  'Layer 2 networks', 'DeFi tokens', 'Exchange tokens', 'AI and data tokens',
  'Gaming and metaverse tokens', 'Meme coins', 'Stablecoins', 'Other listed cryptocurrencies'
];
const industryCategories = [
  'Technology', 'Banking & Finance', 'Healthcare & Pharmaceuticals', 'Energy',
  'Automotive', 'Telecommunications', 'Consumer Goods', 'Real Estate', 'Industrial',
  'Mining', 'ETFs and other listed funds'
];
const commodityCategories = ['Precious Metals', 'Energy', 'Agricultural Products', 'Industrial Metals'];
const stockRegions = [
  { name: 'US Stocks', countries: ['United States'] },
  { name: 'UK Stocks', countries: ['United Kingdom'] },
  { name: 'European Stocks', countries: ['Netherlands', 'Germany', 'France', 'Denmark', 'Switzerland'] },
  { name: 'Asian Stocks', countries: ['Hong Kong', 'Japan', 'South Korea', 'Taiwan', 'China', 'India'] },
  { name: 'Bangladesh Stocks', countries: ['Bangladesh'] },
  { name: 'Other major international exchanges', countries: ['Australia'] }
];

let activeMarket = 'stocks';
let cryptoAssets = [];
let cryptoPage = 0;
let cryptoHasMore = false;
let cryptoLoading = false;
let activeCryptoSource = '';
let lastUpdatedAt = '';
const MARKET_REFRESH_INTERVAL_MS = 120_000;
const stockQuotes = new Map();
const commodityQuotes = new Map();
const categoryLoadState = new Map();

const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);

function formatCurrency(value, currency = 'USD') {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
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
}

function formatQuotePrice(asset) {
  if (typeof asset.price !== 'number' || !Number.isFinite(asset.price)) return '—';
  const options = { maximumFractionDigits: asset.price < 1 ? 6 : 2 };
  const code = typeof asset.quoteCurrency === 'string' && /^[A-Z0-9]{3,8}$/i.test(asset.quoteCurrency)
    ? asset.quoteCurrency.toUpperCase()
    : '';
  if (code.length === 3) {
    try {
      return new Intl.NumberFormat('en-US', { ...options, style: 'currency', currency: code }).format(asset.price);
    } catch {
      return `${new Intl.NumberFormat('en-US', options).format(asset.price)} ${code}`;
    }
  }
  const formatted = new Intl.NumberFormat('en-US', options).format(asset.price);
  return code ? `${formatted} ${code}` : formatted;
}

function formatCompact(value) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return '—';
  return new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 }).format(value);
}

function formatChange(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  return `${value > 0 ? '+' : ''}${value.toFixed(2)}%`;
}

function currentAssets() {
  if (activeMarket === 'stocks') return stockDirectory.map((asset) => ({ ...asset, ...(stockQuotes.get(asset.symbol.toUpperCase()) || {}) }));
  if (activeMarket === 'commodities') return commodityDirectory.map((asset) => ({ ...asset, ...(commodityQuotes.get(asset.symbol.toUpperCase()) || {}) }));
  return cryptoAssets;
}

function optionList(select, values, placeholder) {
  const selected = select.value;
  select.replaceChildren(new Option(placeholder, ''));
  [...new Set(values)].sort((a, b) => a.localeCompare(b)).forEach((value) => select.add(new Option(value, value)));
  if ([...select.options].some((option) => option.value === selected)) select.value = selected;
}

function setMarketFilters() {
  const categories = activeMarket === 'stocks' ? industryCategories
    : activeMarket === 'commodities' ? commodityCategories : cryptoCategories;
  document.getElementById('categoryFilter').replaceChildren(
    new Option('All categories', ''),
    ...categories.map((category) => new Option(category, category))
  );
  const assets = currentAssets();
  const regionFilter = document.getElementById('regionFilter');
  regionFilter.replaceChildren(new Option('All regions', ''), ...stockRegions.map((region) => new Option(region.name, region.name)));
  optionList(document.getElementById('countryFilter'), assets.map((asset) => asset.country || '').filter(Boolean), 'All countries');
  optionList(document.getElementById('exchangeFilter'), assets.map((asset) => asset.exchange || '').filter(Boolean), 'All exchanges');
  regionFilter.disabled = activeMarket !== 'stocks';
  document.getElementById('countryFilter').disabled = activeMarket !== 'stocks';
  document.getElementById('exchangeFilter').disabled = activeMarket === 'crypto';
  document.getElementById('loadMore').classList.toggle('hidden', activeMarket !== 'crypto' || !cryptoHasMore);
}

function assetCategory(asset) {
  if (activeMarket === 'stocks') return asset.industry;
  if (activeMarket === 'commodities') return asset.category;
  return asset.category || cryptoCategoryById.get(asset.id) || 'Other listed cryptocurrencies';
}

function filteredAssets() {
  const query = document.getElementById('assetSearch').value.trim().toLowerCase();
  const category = document.getElementById('categoryFilter').value;
  const region = document.getElementById('regionFilter').value;
  const country = document.getElementById('countryFilter').value;
  const exchange = document.getElementById('exchangeFilter').value;
  const sort = document.getElementById('sortFilter').value;
  const assets = currentAssets().filter((asset) => {
    const categoryMatches = !category || assetCategory(asset) === category;
    const regionMatches = !region || stockRegions.find((entry) => entry.name === region)?.countries.includes(asset.country);
    const countryMatches = !country || asset.country === country;
    const exchangeMatches = !exchange || asset.exchange === exchange;
    const searchMatches = !query || `${asset.name} ${asset.symbol} ${asset.id || ''}`.toLowerCase().includes(query);
    return categoryMatches && regionMatches && countryMatches && exchangeMatches && searchMatches;
  });
  const sortKey = { price: 'price', change: 'change24h', marketCap: 'marketCap', volume: 'volume24h' }[sort];
  if (sort === 'name') assets.sort((a, b) => a.name.localeCompare(b.name));
  else if (activeMarket === 'crypto' && sortKey) assets.sort((a, b) => (b[sortKey] ?? -Infinity) - (a[sortKey] ?? -Infinity));
  else if (activeMarket === 'stocks') assets.sort((a, b) => a.name.localeCompare(b.name));
  else assets.sort((a, b) => a.name.localeCompare(b.name));
  return assets;
}

function assetDetailHref(asset) {
  const query = new URLSearchParams({
    market: activeMarket,
    id: asset.id || '',
    symbol: asset.symbol || '',
    name: asset.name || '',
    category: assetCategory(asset) || '',
    exchange: asset.exchange || '',
    country: asset.country || '',
    unit: asset.unit || '',
    chart: asset.chart || '',
    source: asset.source || ''
  });
  return `asset.html?${query}`;
}

function renderRows() {
  const rows = document.getElementById('assetRows');
  const assets = filteredAssets();
  document.getElementById('resultCount').textContent = `${assets.length.toLocaleString()} shown${activeMarket === 'crypto' ? ` · ${cryptoAssets.length.toLocaleString()} loaded` : ''}`;
  document.getElementById('pageLabel').textContent = activeMarket === 'crypto' && cryptoPage
    ? `CoinGecko directory · page ${cryptoPage} · up to ${cryptoAssets.length.toLocaleString()} assets loaded`
    : '';
  if (!assets.length) {
    rows.innerHTML = `<tr><td colspan="8" class="px-4 py-10 text-center text-sm text-slate-400">${activeMarket === 'crypto' && !cryptoAssets.length ? 'Crypto directory is unavailable. Try again shortly.' : 'No assets match these filters.'}</td></tr>`;
    return;
  }
  rows.innerHTML = assets.map((asset) => {
    const crypto = activeMarket === 'crypto';
    const stock = activeMarket === 'stocks';
    const price = formatQuotePrice(asset);
    const change = typeof asset.change24h === 'number' ? formatChange(asset.change24h) : '—';
    const changeClass = typeof asset.change24h === 'number' && asset.change24h >= 0 ? 'text-emerald-400' : 'text-rose-400';
    const status = asset.stale ? 'Stale cached quote'
      : asset.cached ? 'Cached provider quote'
        : crypto ? `${asset.marketStatus === 'open-24-7' ? '24/7' : 'Provider'} · ${asset.dataStatus || 'provider snapshot'}`
          : asset.marketStatus === 'open' ? 'Open' : asset.marketStatus === 'closed' ? 'Closed' : 'Status unavailable';
    const freshnessLabel = asset.stale ? 'Stale cached quote' : asset.cached ? 'Cached provider quote' : '';
    const updated = asset.lastUpdatedAt ? new Date(asset.lastUpdatedAt).toLocaleString() : 'timestamp unavailable';
    const statusText = [freshnessLabel || status, asset.source, asset.delay, updated].filter(Boolean).join(' · ');
    const logo = crypto && asset.image
      ? `<img src="${escapeHtml(asset.image)}" alt="" loading="lazy" class="h-7 w-7 rounded-full">`
      : `<span class="flex h-7 w-7 items-center justify-center rounded-full bg-sky-500/10 text-[10px] font-bold text-sky-300">${escapeHtml(asset.symbol.slice(0, 3).toUpperCase())}</span>`;
    const venue = stock ? `${asset.exchange} · ${asset.country}` : crypto ? 'Global · multiple venues' : `${asset.exchange} · ${asset.unit}`;
    return `<tr class="transition hover:bg-slate-800/35" data-asset-key="${escapeHtml(asset.id || `${asset.exchange}:${asset.symbol}`)}">
      <td class="px-4 py-3"><a href="${escapeHtml(assetDetailHref(asset))}" class="flex items-center gap-2.5 rounded focus:outline-none focus:ring-1 focus:ring-sky-400">${logo}<div><div class="font-semibold text-white">${escapeHtml(asset.name)}</div><div class="mt-0.5 text-[10px] uppercase text-slate-500">${escapeHtml(asset.symbol)}${crypto ? '' : ` · ${escapeHtml(asset.exchange)}`}</div></div></a></td>
      <td class="px-4 py-3 text-slate-400">${escapeHtml(assetCategory(asset))}</td>
      <td class="px-4 py-3 text-slate-400">${escapeHtml(venue)}</td>
      <td class="px-4 py-3 text-right font-semibold ${typeof asset.price === 'number' ? 'text-slate-100' : 'text-slate-500'}">${price}</td>
      <td class="px-4 py-3 text-right font-semibold ${typeof asset.change24h === 'number' ? changeClass : 'text-slate-500'}">${change}</td>
      <td class="px-4 py-3 text-right text-slate-400">${crypto ? formatCompact(asset.marketCap) : '—'}</td>
      <td class="px-4 py-3 text-right text-slate-400">${crypto ? formatCompact(asset.volume24h) : '—'}</td>
      <td class="px-4 py-3"><span class="inline-flex items-center gap-1.5 whitespace-nowrap text-[10px] ${typeof asset.price === 'number' ? 'text-emerald-300' : 'text-amber-300'}"><span class="h-1.5 w-1.5 rounded-full ${typeof asset.price === 'number' ? 'bg-emerald-400' : 'bg-amber-400'}"></span>${escapeHtml(statusText)}</span></td>
    </tr>`;
  }).join('');
  rows.querySelectorAll('tr[data-asset-key]').forEach((row) => {
    row.addEventListener('click', () => {
      const selected = assets.find((asset) => (asset.id || `${asset.exchange}:${asset.symbol}`) === row.dataset.assetKey);
      if (selected) showAssetDetails(selected);
    });
  });
  renderPerformanceComparison();
}

function renderPerformanceComparison() {
  const gainers = document.getElementById('topGainers');
  const losers = document.getElementById('topLosers');
  if (activeMarket !== 'crypto') {
    gainers.textContent = 'Performance comparison unavailable until a licensed stock or commodity quote provider is connected.';
    losers.textContent = 'Performance comparison unavailable until a licensed stock or commodity quote provider is connected.';
    return;
  }
  const comparable = cryptoAssets.filter((asset) => Number.isFinite(asset.change24h));
  if (!comparable.length) {
    gainers.textContent = 'No provider performance data is available yet.';
    losers.textContent = 'No provider performance data is available yet.';
    return;
  }
  const renderLeaderRows = (items) => items.map((asset) =>
    `<a href="${escapeHtml(assetDetailHref(asset))}" class="flex items-center justify-between gap-3 py-1 text-slate-300 hover:text-white"><span class="truncate">${escapeHtml(asset.name)} <span class="text-slate-500">${escapeHtml(asset.symbol.toUpperCase())}</span></span><span class="shrink-0 font-semibold ${asset.change24h >= 0 ? 'text-emerald-400' : 'text-rose-400'}">${formatChange(asset.change24h)}</span></a>`
  ).join('');
  const top = [...comparable].sort((a, b) => b.change24h - a.change24h);
  gainers.innerHTML = renderLeaderRows(top.slice(0, 5));
  losers.innerHTML = renderLeaderRows(top.slice(-5).reverse());
}

function renderQuoteCoverage() {
  const stockCount = [...stockQuotes.values()].filter((quote) => typeof quote.price === 'number').length;
  const commodityCount = [...commodityQuotes.values()].filter((quote) => typeof quote.price === 'number').length;
  const coverage = document.getElementById('quoteCoverage');
  coverage.textContent = `Stocks ${stockCount}/${stockDirectory.length} · Commodities ${commodityCount}/${commodityDirectory.length}`;
  coverage.className = `mt-1 font-bold ${stockCount || commodityCount ? 'text-emerald-300' : 'text-amber-300'}`;
}

function showAssetDetails(asset) {
  const crypto = activeMarket === 'crypto';
  const stock = activeMarket === 'stocks';
  const category = assetCategory(asset);
  const venue = stock ? `${asset.exchange}, ${asset.country}` : crypto ? 'Global markets' : `${asset.exchange} · ${asset.unit}`;
  const quotePrice = formatQuotePrice(asset);
  const quote = crypto
    ? `${quotePrice} · ${formatChange(asset.change24h)} (24h) · market cap ${formatCurrency(asset.marketCap, asset.quoteCurrency)} · volume ${formatCurrency(asset.volume24h, asset.quoteCurrency)}`
    : stock
      ? `${asset.symbol} listed on ${venue}. ${typeof asset.price === 'number' ? `${quotePrice} · ${formatChange(asset.change24h)}` : 'Quote unavailable until a licensed stock data feed is connected.'}`
      : `${asset.symbol} · ${venue}. ${typeof asset.price === 'number' ? `${quotePrice} · ${formatChange(asset.change24h)}` : 'Quote unavailable until a licensed commodity data feed is connected.'}`;
  document.getElementById('detailTitle').textContent = `${asset.name} (${asset.symbol})`;
  const freshness = asset.stale ? 'stale cached data' : asset.cached ? 'cached provider data' : 'provider update';
  const source = asset.source || (crypto ? activeCryptoSource : 'No quote source');
  document.getElementById('detailSource').textContent = typeof asset.price === 'number'
    ? `Source: ${source} · ${freshness} · ${asset.quoteCurrency || 'Quote currency unspecified'} · ${asset.delay || 'Provider delay unspecified'}${asset.lastUpdatedAt ? ` · ${new Date(asset.lastUpdatedAt).toLocaleString()}` : ''}`
    : crypto ? `Source: ${source}` : 'Listing metadata · no quote feed';
  document.getElementById('detailSummary').textContent = `${category} · ${venue}. ${quote}`;
  loadTradingViewChart(asset);
}

function loadTradingViewChart(asset) {
  const chartSymbol = activeMarket === 'crypto'
    ? ({ bitcoin: 'BINANCE:BTCUSDT', ethereum: 'BINANCE:ETHUSDT', solana: 'BINANCE:SOLUSDT', ripple: 'BINANCE:XRPUSDT' }[asset.id] || '')
    : asset.chart || '';
  const container = document.getElementById('tradingViewChart');
  if (!chartSymbol) {
    container.innerHTML = '<div class="flex h-full items-center justify-center px-6 text-center text-xs text-slate-500">TradingView does not have a configured symbol for this listing.</div>';
    return;
  }
  container.innerHTML = '<div id="tradingViewWidget" class="h-full"></div>';
  const mountWidget = () => {
    const target = document.getElementById('tradingViewWidget');
    if (!target || !window.TradingView) return;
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
      container_id: 'tradingViewWidget'
    });
  };
  if (window.TradingView) {
    mountWidget();
    return;
  }
  const existing = document.querySelector('script[data-tradingview-widget]');
  if (existing) {
    existing.addEventListener('load', mountWidget, { once: true });
    return;
  }
  const script = document.createElement('script');
  script.src = 'https://s3.tradingview.com/tv.js';
  script.async = true;
  script.dataset.tradingviewWidget = 'true';
  script.onload = mountWidget;
  script.onerror = () => {
    container.innerHTML = '<div class="flex h-full items-center justify-center px-6 text-center text-xs text-slate-500">TradingView chart could not be loaded.</div>';
  };
  document.head.append(script);
}

async function loadCryptoPage(page, append = false) {
  if (cryptoLoading) return;
  cryptoLoading = true;
  document.getElementById('dataStatus').textContent = 'Loading live market snapshots from CoinGecko…';
  document.getElementById('loadMore').disabled = true;
  try {
    const response = await fetch(`/api/markets/crypto?page=${page}&per_page=100&currency=usd`, { headers: { Accept: 'application/json' } });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.detail || payload.error || 'Market data request failed');
    if (!Array.isArray(payload.data)) throw new Error('The market provider returned an invalid directory');
    const dedupe = new Map((append ? cryptoAssets : []).map((coin) => [coin.id, coin]));
    payload.data.forEach((coin) => dedupe.set(coin.id, { ...coin, cached: payload.cached, stale: payload.stale }));
    cryptoAssets = [...dedupe.values()];
    cryptoPage = page;
    cryptoHasMore = payload.data.length === payload.pageSize && page < 100;
    activeCryptoSource = payload.source || 'CoinGecko';
    lastUpdatedAt = payload.updatedAt || '';
    document.getElementById('cryptoSummary').textContent = `${cryptoAssets.length.toLocaleString()} provider-listed assets loaded`;
    const updateText = lastUpdatedAt ? new Date(lastUpdatedAt).toLocaleString() : 'timestamp unavailable';
    const retrievalText = payload.retrievedAt ? new Date(payload.retrievedAt).toLocaleString() : 'retrieval time unavailable';
    document.getElementById('updatedAt').textContent = `${activeCryptoSource} asset update · ${updateText} · retrieved ${retrievalText}${payload.stale ? ' · cached stale data' : payload.cached ? ' · cached provider response' : ''}`;
    document.getElementById('dataStatus').textContent = `${payload.attribution || `Data provided by ${activeCryptoSource}.`}${payload.stale ? ' Last cached data is stale because the provider is unavailable.' : ''} Auto-refreshes every 2 minutes.`;
    document.getElementById('loadMore').classList.toggle('hidden', !cryptoHasMore);
    document.getElementById('loadMore').textContent = 'Load more crypto';
    setMarketFilters();
    renderRows();
  } catch (error) {
    document.getElementById('dataStatus').textContent = `Crypto market data unavailable: ${error.message} Retrying automatically every 2 minutes.`;
    if (append && cryptoAssets.length) {
      cryptoAssets = cryptoAssets.map((coin) => ({ ...coin, cached: true, stale: true }));
      setMarketFilters();
      renderRows();
    } else if (!append) {
      cryptoAssets = [];
      cryptoHasMore = false;
      setMarketFilters();
      renderRows();
    }
    if (activeMarket === 'crypto') {
      document.getElementById('loadMore').textContent = 'Retry crypto data';
      document.getElementById('loadMore').classList.remove('hidden');
    }
  } finally {
    cryptoLoading = false;
    document.getElementById('loadMore').disabled = false;
  }
}

async function loadCategoryQuotes(market, force = false) {
  const state = categoryLoadState.get(market) || { loadedAt: 0, loading: false };
  if (state.loading || (!force && Date.now() - state.loadedAt < 120_000)) return;
  categoryLoadState.set(market, { ...state, loading: true });
  const assets = market === 'stocks' ? stockDirectory : commodityDirectory;
  const symbols = [...new Set(assets.map((asset) => asset.symbol))];
  if (activeMarket === market) document.getElementById('dataStatus').textContent = `Requesting ${market} quotes from configured market-data providers…`;
  try {
    const response = await fetch(`/api/markets/${market}?symbols=${encodeURIComponent(symbols.join(','))}`, { headers: { Accept: 'application/json' } });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || 'Market data request failed');
    const quoteMap = market === 'stocks' ? stockQuotes : commodityQuotes;
    for (const quote of payload.data || []) quoteMap.set(quote.symbol.toUpperCase(), {
      ...quote,
      cached: payload.cached,
      stale: payload.stale
    });
    renderQuoteCoverage();
    categoryLoadState.set(market, { loadedAt: Date.now(), loading: false });
    if (activeMarket === market) {
      const delay = payload.data?.find((quote) => quote.delay)?.delay || 'Provider delay unspecified';
      document.getElementById('dataStatus').textContent = `${market} quotes · ${payload.source} · ${payload.providerStatus} · ${delay}${payload.warnings?.length ? ` · ${payload.warnings.join('; ')}` : ''} Auto-refreshes every 2 minutes.`;
      document.getElementById('updatedAt').textContent = `Provider: ${payload.source} · received ${new Date().toLocaleString()}. ${payload.data?.find((quote) => quote.lastUpdatedAt)?.lastUpdatedAt ? `Latest quote timestamp ${new Date(payload.data.find((quote) => quote.lastUpdatedAt).lastUpdatedAt).toLocaleString()}.` : 'Provider did not supply quote timestamps.'}`;
      renderRows();
    }
  } catch (error) {
    categoryLoadState.set(market, { loadedAt: Date.now(), loading: false });
    const quoteMap = market === 'stocks' ? stockQuotes : commodityQuotes;
    for (const asset of market === 'stocks' ? stockDirectory : commodityDirectory) {
      const quote = quoteMap.get(asset.symbol.toUpperCase());
      if (quote) quoteMap.set(asset.symbol.toUpperCase(), { ...quote, cached: true, stale: true });
    }
    renderQuoteCoverage();
    if (activeMarket === market) {
      document.getElementById('dataStatus').textContent = `${market} data unavailable: ${error.message} Retrying automatically every 2 minutes.`;
      document.getElementById('updatedAt').textContent = 'No provider quote was returned; no prices have been estimated.';
      renderRows();
    }
  }
}

function activateMarket(market) {
  activeMarket = market;
  document.getElementById('memberDashboardLink').href = `dashboard.html?market=${encodeURIComponent(market)}`;
  document.querySelectorAll('.market-tab').forEach((button) => {
    const selected = button.dataset.market === market;
    button.classList.toggle('tab-active', selected);
    button.classList.toggle('text-slate-400', !selected);
    button.setAttribute('aria-selected', String(selected));
  });
  document.getElementById('sortFilter').disabled = market !== 'crypto';
  document.getElementById('dataStatus').textContent = market === 'crypto'
    ? 'CoinGecko market data is loading.'
    : 'Listing directory only. Live quotes and exchange status require a licensed provider feed.';
  if (market !== 'crypto') renderPerformanceComparison();
  setMarketFilters();
  renderRows();
  if (market === 'crypto' && !cryptoAssets.length) loadCryptoPage(1);
  if (market === 'stocks' || market === 'commodities') loadCategoryQuotes(market);
}

document.querySelectorAll('.market-tab').forEach((button) => {
  button.addEventListener('click', () => activateMarket(button.dataset.market));
});
['assetSearch', 'categoryFilter', 'regionFilter', 'countryFilter', 'exchangeFilter', 'sortFilter'].forEach((id) => {
  document.getElementById(id).addEventListener(id === 'assetSearch' ? 'input' : 'change', renderRows);
});
document.getElementById('loadMore').addEventListener('click', () => {
  if (cryptoHasMore) loadCryptoPage(cryptoPage + 1, true);
  else loadCryptoPage(1);
});
document.getElementById('loadMore').classList.add('hidden');
const initialMarket = new URLSearchParams(location.search).get('market');
activateMarket(['stocks', 'commodities', 'crypto'].includes(initialMarket) ? initialMarket : 'stocks');
if (window.lucide) lucide.createIcons();
window.setInterval(() => {
  if (activeMarket === 'stocks' || activeMarket === 'commodities') loadCategoryQuotes(activeMarket, true);
  else if (activeMarket === 'crypto') loadCryptoPage(cryptoPage || 1, cryptoPage > 1);
}, MARKET_REFRESH_INTERVAL_MS);
