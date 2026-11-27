/*
  Получение цен.

  Крипта: Binance WebSocket (реальное время) + запрос раз в 30 сек на всякий случай.
          Если Binance недоступен — CoinGecko.
  Акции:  Finnhub — запрос котировок раз в 25 сек + WebSocket сделок (во время торгов США).
  Курс:   доллар → сом раз в 30 минут.
*/

// Состояние подключений. status: 'wait' | 'live' | 'poll' | 'error' | 'nokey' | 'badkey'
const feeds = {
  cryptoSocket: null,
  cryptoStreams: '',
  stockSocket: null,
  stockSocketKey: '',
  stockSubscribed: new Set(),
  cryptoStatus: 'wait',
  stockStatus: 'wait',
  stocksLoading: false
};

function setPrice(assetId, data) {
  if (!assetId) return;
  prices[assetId] = Object.assign(prices[assetId] || {}, data, { time: Date.now() });
  scheduleRefresh();
}

function setStatus(kind, status) {
  if (feeds[kind] === status) return;
  feeds[kind] = status;
  renderConnectionStatus();
}

const trackedCrypto = () => trackedAssets().filter(a => a.type === 'crypto' && a.pair);
const trackedStocks = () => trackedAssets().filter(a => a.type === 'stock');

// ================= КРИПТА =================

// Ответ Binance (ticker 24hr) → наш формат
function applyBinanceTicker(t) {
  setPrice(PAIR_TO_ID[t.symbol], {
    price: +t.lastPrice,
    ref: +t.openPrice,          // цена 24 часа назад
    change: +t.priceChangePercent,
    high: +t.highPrice,
    low: +t.lowPrice,
    volume: +t.quoteVolume
  });
}

async function loadCryptoPrices(onlyMissing = false) {
  let list = trackedCrypto();
  if (onlyMissing) list = list.filter(a => prices[a.id]?.price == null);
  if (!list.length) return;

  try {
    // Один запрос на все монеты
    const symbols = encodeURIComponent(JSON.stringify(list.map(a => a.pair)));
    const data = await fetchJson(`${API.binance}/api/v3/ticker/24hr?symbols=${symbols}`);
    data.forEach(applyBinanceTicker);
    if (feeds.cryptoStatus !== 'live') setStatus('cryptoStatus', 'poll');
  } catch (e) {
    // Не получилось — пробуем по одной, а что не вышло — через CoinGecko
    const results = await Promise.allSettled(list.map(a => fetchJson(`${API.binance}/api/v3/ticker/24hr?symbol=${a.pair}`)));
    const failed = [];
    results.forEach((r, i) => r.status === 'fulfilled' ? applyBinanceTicker(r.value) : failed.push(list[i]));
    if (failed.length < list.length && feeds.cryptoStatus !== 'live') setStatus('cryptoStatus', 'poll');
    if (failed.length) await loadFromCoinGecko(failed.filter(a => a.coingeckoId));
  }
}

async function loadFromCoinGecko(list) {
  if (!list.length) return;
  try {
    const ids = list.map(a => a.coingeckoId).join(',');
    const data = await fetchJson(`${API.coingecko}/simple/price?ids=${ids}&vs_currencies=usd&include_24hr_change=true&include_24hr_vol=true`);
    let ok = 0;
    for (const asset of list) {
      const item = data[asset.coingeckoId];
      if (!item || !item.usd) continue;
      ok++;
      const change = item.usd_24h_change || 0;
      setPrice(asset.id, { price: item.usd, change, ref: item.usd / (1 + change / 100), volume: item.usd_24h_vol });
    }
    if (ok && feeds.cryptoStatus !== 'live') setStatus('cryptoStatus', 'poll');
  } catch (e) {
    if (feeds.cryptoStatus !== 'live') setStatus('cryptoStatus', 'error');
  }
}

// WebSocket Binance: присылает новую цену каждую секунду
function connectCryptoSocket() {
  const streams = trackedCrypto().map(a => a.pair.toLowerCase() + '@miniTicker').sort().join('/');

  // Уже подключены к тем же монетам — ничего не делаем
  if (feeds.cryptoSocket && streams === feeds.cryptoStreams && feeds.cryptoSocket.readyState < 2) return;

  closeSocket('cryptoSocket');
  feeds.cryptoStreams = streams;
  if (!streams) return;

  const socket = new WebSocket(`${API.binanceWs}/stream?streams=${streams}`);
  feeds.cryptoSocket = socket;

  socket.onopen = () => setStatus('cryptoStatus', 'live');
  socket.onmessage = event => {
    const d = JSON.parse(event.data).data;
    if (!d || !d.s) return;
    const price = +d.c, open = +d.o;
    setPrice(PAIR_TO_ID[d.s], { price, ref: open, change: open ? (price - open) / open * 100 : 0, high: +d.h, low: +d.l, volume: +d.q });
  };
  socket.onclose = () => {
    if (feeds.cryptoSocket !== socket) return; // закрыли сами
    feeds.cryptoSocket = null;
    setStatus('cryptoStatus', 'poll');
    setTimeout(connectCryptoSocket, 5000);  // переподключаемся
  };
  socket.onerror = () => socket.close();
}

// Мини-графики за 48 часов для карточек крипты
async function loadSparklines(onlyMissing = false) {
  for (const asset of trackedCrypto()) {
    if (onlyMissing && prices[asset.id]?.spark) continue;
    try {
      const candles = await fetchJson(`${API.binance}/api/v3/klines?symbol=${asset.pair}&interval=1h&limit=48`);
      prices[asset.id] = Object.assign(prices[asset.id] || {}, { spark: candles.map(c => +c[4]) });
      drawSparkline(asset.id);
    } catch (e) { /* не страшно, просто не будет графика */ }
  }
}

// ================= АКЦИИ =================

async function loadStockPrices(onlyMissing = false) {
  const key = state.settings.finnhubKey;
  if (!key) { setStatus('stockStatus', 'nokey'); return; }
  if (feeds.stocksLoading) return;
  feeds.stocksLoading = true;

  try {
    let list = trackedStocks();
    if (onlyMissing) list = list.filter(a => !prices[a.id]);
    let ok = 0, failed = 0;

    for (const asset of list) {
      try {
        const q = await fetchJson(`${API.finnhub}/quote?symbol=${encodeURIComponent(asset.symbol)}&token=${encodeURIComponent(key)}`);
        // c — цена, pc — вчерашнее закрытие, dp — изменение в %, h/l/o — макс/мин/открытие дня
        if (q && q.c) {
          ok++;
          setPrice(asset.id, { price: q.c, ref: q.pc, change: q.dp, high: q.h, low: q.l, open: q.o });
        }
      } catch (e) {
        failed++;
        if (/40[13]/.test(e.message)) { setStatus('stockStatus', 'badkey'); return; }
      }
      await sleep(140); // не превышаем лимит бесплатного тарифа
    }

    if (ok && feeds.stockStatus !== 'live') setStatus('stockStatus', 'poll');
    else if (!ok && failed) setStatus('stockStatus', 'error');
  } finally {
    feeds.stocksLoading = false;
  }
}

// WebSocket Finnhub: присылает сделки по акциям, пока открыта биржа США
function connectStockSocket() {
  const key = state.settings.finnhubKey;

  // Ключ убрали или поменяли — закрываем старое подключение
  if (feeds.stockSocket && feeds.stockSocketKey !== key) closeSocket('stockSocket');
  if (!key) { setStatus('stockStatus', 'nokey'); return; }

  if (feeds.stockSocket) { syncStockSubscriptions(); return; }

  const socket = new WebSocket(`${API.finnhubWs}?token=${encodeURIComponent(key)}`);
  feeds.stockSocket = socket;
  feeds.stockSocketKey = key;
  feeds.stockSubscribed = new Set();

  socket.onopen = syncStockSubscriptions;
  socket.onmessage = event => {
    const msg = JSON.parse(event.data);
    if (msg.type !== 'trade' || !msg.data) return;

    // Берём последнюю цену по каждой акции из пачки
    const last = {};
    msg.data.forEach(t => { last[t.s] = t.p; });
    for (const symbol in last) {
      const id = 's:' + symbol;
      if (!ASSETS[id]) continue;
      const ref = prices[id]?.ref;
      setPrice(id, { price: last[symbol], change: ref ? (last[symbol] - ref) / ref * 100 : prices[id]?.change });
    }
    setStatus('stockStatus', 'live');
  };
  socket.onclose = () => {
    if (feeds.stockSocket !== socket) return;
    feeds.stockSocket = null;
    if (feeds.stockStatus === 'live') setStatus('stockStatus', 'poll');
    setTimeout(connectStockSocket, 8000);
  };
  socket.onerror = () => socket.close();
}

// Подписываемся на нужные акции и отписываемся от лишних
function syncStockSubscriptions() {
  const socket = feeds.stockSocket;
  if (!socket || socket.readyState !== WebSocket.OPEN) return;

  const wanted = new Set(trackedStocks().map(a => a.symbol));
  for (const symbol of wanted) {
    if (!feeds.stockSubscribed.has(symbol)) {
      socket.send(JSON.stringify({ type: 'subscribe', symbol }));
      feeds.stockSubscribed.add(symbol);
    }
  }
  for (const symbol of [...feeds.stockSubscribed]) {
    if (!wanted.has(symbol)) {
      socket.send(JSON.stringify({ type: 'unsubscribe', symbol }));
      feeds.stockSubscribed.delete(symbol);
    }
  }
}

function closeSocket(name) {
  const socket = feeds[name];
  feeds[name] = null; // сначала обнуляем, чтобы onclose не начал переподключение
  if (socket) socket.close();
}

// ================= КУРС ДОЛЛАРА =================

async function loadUsdRate() {
  try {
    const data = await fetchJson(API.rate);
    if (data?.rates?.KGS) return saveRate(data.rates.KGS, 'open.er-api.com');
  } catch (e) {}
  try {
    const data = await fetchJson(API.rateBackup);
    if (data?.usd?.kgs) return saveRate(data.usd.kgs, 'currency-api');
  } catch (e) {}
}

function saveRate(value, source) {
  state.cache.rate = Number(value);
  state.cache.rateTime = Date.now();
  state.cache.rateSource = source;
  saveState();
  scheduleRefresh();
}

// ================= ЗАПУСК =================

// Вызывать, когда поменялся список активов (добавили в «Слежу», новая сделка, открыли карточку)
let syncTimer = 0;
function syncFeeds() {
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    connectCryptoSocket();
    connectStockSocket();
    loadCryptoPrices(true);
    loadStockPrices(true);
    loadSparklines(true);
  }, 250);
}

function refreshAllPrices() {
  loadCryptoPrices();
  loadStockPrices();
  loadSparklines();
  connectCryptoSocket();
  connectStockSocket();
}

function startPriceFeeds() {
  prices['c:USDT'] = { price: 1, ref: 1, change: 0, high: 1, low: 1 };

  const rateIsOld = Date.now() - (state.cache.rateTime || 0) > REFRESH.rate;
  if (!state.cache.rate || rateIsOld) loadUsdRate();

  refreshAllPrices();

  // Пока вкладка скрыта — не тратим запросы
  setInterval(() => { if (!document.hidden) loadCryptoPrices(); }, REFRESH.crypto);
  setInterval(() => { if (!document.hidden) loadStockPrices(); }, REFRESH.stocks);
  setInterval(() => { if (!document.hidden) loadSparklines(); }, REFRESH.sparklines);
  setInterval(loadUsdRate, REFRESH.rate);

  // Вернулись на вкладку — сразу обновляем
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refreshAllPrices();
  });
}
