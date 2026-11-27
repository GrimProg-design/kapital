/*
  Данные приложения.

  ASSETS  — все известные активы (стандартные + добавленные вручную)
  state   — то, что сохраняется в localStorage: профили, сделки, настройки
  prices  — живые цены, в localStorage не сохраняются

  Сделка (trade) выглядит так:
  { id, asset: 'c:BTC', side: 'buy'|'sell', qty, price ($ за 1 шт), rate (курс $ в сомах),
    fee (комиссия в сомах), date: '2026-11-28', note, created }
*/

// ---------- Активы ----------
const ASSETS = {};        // 'c:BTC' → { id, type, symbol, name, ... }
const PAIR_TO_ID = {};    // 'BTCUSDT' → 'c:BTC'

function addCrypto(symbol, name, coingeckoId, extra = {}) {
  const asset = {
    id: 'c:' + symbol,
    type: 'crypto',
    symbol,
    name,
    coingeckoId,
    pair: symbol + 'USDT',              // пара на Binance
    tvSymbol: 'BINANCE:' + symbol + 'USDT', // символ для графика TradingView
    ...extra
  };
  ASSETS[asset.id] = asset;
  if (asset.pair) PAIR_TO_ID[asset.pair] = asset.id;
}

function addStock(symbol, name, exchange, extra = {}) {
  ASSETS['s:' + symbol] = {
    id: 's:' + symbol,
    type: 'stock',
    symbol,
    name,
    tvSymbol: exchange ? exchange + ':' + symbol : symbol,
    ...extra
  };
}

function addCustomAsset(item) {
  if (item.type === 'crypto') addCrypto(item.symbol, item.name || item.symbol, null, { custom: true });
  else addStock(item.symbol, item.name || item.symbol, item.exchange || '', { custom: true, logo: item.logo || '' });
}

for (const [symbol, name, cgId] of CRYPTO_LIST) {
  if (symbol === 'USDT') {
    // USDT всегда стоит ~1$, на Binance пары USDT/USDT нет
    addCrypto(symbol, name, cgId, { pair: null, fixedPrice: 1, tvSymbol: 'COINBASE:USDTUSD' });
  } else {
    addCrypto(symbol, name, cgId);
  }
}
for (const [symbol, name, exchange] of STOCK_LIST) addStock(symbol, name, exchange);

// ---------- Состояние ----------
function defaultSettings() {
  return {
    finnhubKey: '',
    theme: 'light',
    currency: 'KGS',      // 'KGS' или 'USD'
    rateMode: 'auto',     // 'auto' или 'manual'
    manualRate: DEFAULT_RATE
  };
}

function createDefaultState() {
  const profileId = makeId();
  return {
    version: 1,
    activeProfile: profileId,
    profiles: {
      [profileId]: { name: 'Я', watchlist: [...DEFAULT_WATCHLIST], trades: [] }
    },
    customAssets: [],
    settings: defaultSettings(),
    cache: { rate: null, rateTime: 0, rateSource: '' }
  };
}

// Приводим сохранённые данные к нужному виду (на случай старой версии или битого файла)
function normalizeState(data) {
  if (!data || typeof data !== 'object' || !data.profiles || !Object.keys(data.profiles).length) {
    return createDefaultState();
  }
  // совместимость с первой версией сайта (короткие названия полей)
  if (!data.activeProfile && data.active) data.activeProfile = data.active;
  if (!data.customAssets && data.custom) data.customAssets = data.custom;
  const oldSettings = data.settings || {};
  if (oldSettings.key && !oldSettings.finnhubKey) oldSettings.finnhubKey = oldSettings.key;
  if (oldSettings.cur && !oldSettings.currency) oldSettings.currency = oldSettings.cur;

  data.settings = { ...defaultSettings(), ...oldSettings };
  data.cache = data.cache || {};
  data.customAssets = Array.isArray(data.customAssets) ? data.customAssets : [];

  for (const profile of Object.values(data.profiles)) {
    profile.name = profile.name || 'Профиль';
    profile.watchlist = profile.watchlist || profile.watch || [];
    profile.trades = profile.trades || profile.txs || [];
    delete profile.watch;
    delete profile.txs;
  }
  if (!data.profiles[data.activeProfile]) data.activeProfile = Object.keys(data.profiles)[0];

  data.customAssets.forEach(addCustomAsset);
  return data;
}

function loadState() {
  try {
    return normalizeState(JSON.parse(localStorage.getItem(STORAGE_KEY)));
  } catch (e) {
    return createDefaultState();
  }
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {
    toast('Не удалось сохранить: ' + e.message, 'error');
  }
}

let state = loadState();
const prices = {};  // 'c:BTC' → { price, ref, change, high, low, open, volume, spark }

// Временные вещи, которые не нужно сохранять
const ui = {
  openedAsset: null,   // какой актив сейчас открыт в окне
  calcTab: 'trade'     // открытая вкладка калькулятора
};

// ---------- Короткие помощники ----------
function currentProfile() {
  return state.profiles[state.activeProfile];
}

function usdRate() {
  if (state.settings.rateMode === 'manual') return Number(state.settings.manualRate) || DEFAULT_RATE;
  return state.cache.rate || Number(state.settings.manualRate) || DEFAULT_RATE;
}

function isSom() {
  return state.settings.currency === 'KGS';
}

function hasFinnhubKey() {
  return Boolean(state.settings.finnhubKey);
}

// Все активы, которые нужно обновлять: из списка «Слежу», из сделок и открытый сейчас
function trackedAssets() {
  const profile = currentProfile();
  const ids = new Set([...profile.watchlist, ...profile.trades.map(t => t.asset)]);
  if (ui.openedAsset) ids.add(ui.openedAsset);
  return [...ids].map(id => ASSETS[id]).filter(Boolean);
}
