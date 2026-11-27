/*
  Окно «Что отслеживать?»: поиск по списку и добавление любого тикера вручную.
*/

function openPicker() {
  let tab = 'all';
  let query = '';

  const box = openModal(`
    ${modalHeader('Что отслеживать?')}
    <div class="modal-body">
      <div class="search">${ICONS.search}<input id="pickerSearch" placeholder="Bitcoin, TON, AAPL, Tesla…" autocomplete="off"></div>
      <div class="segmented" id="pickerTabs">
        <button data-tab="all" class="active">Все</button>
        <button data-tab="crypto">Крипта</button>
        <button data-tab="stock">Акции</button>
      </div>
      <div class="picker-list" id="pickerList"></div>
    </div>`);

  const list = $('#pickerList', box);

  function draw() {
    const watchlist = currentProfile().watchlist;
    const q = query.trim().toLowerCase();

    const found = Object.values(ASSETS).filter(a =>
      (tab === 'all' || a.type === tab) &&
      (!q || a.symbol.toLowerCase().includes(q) || a.name.toLowerCase().includes(q))
    );

    let html = found.slice(0, 120).map(a => {
      const watching = watchlist.includes(a.id);
      return `<div class="picker-item">
        ${assetLogo(a)}
        <div class="asset-name"><b>${escapeHtml(a.symbol)}</b><small>${escapeHtml(a.name)} · ${a.type === 'crypto' ? 'крипта' : 'акция'}</small></div>
        <button class="btn btn-sm ${watching ? 'btn-active' : 'btn-ghost'}" data-pick="${a.id}">
          ${watching ? ICONS.check + 'Слежу' : ICONS.plus + 'Следить'}
        </button>
      </div>`;
    }).join('');

    // Нет в списке — предлагаем добавить по тикеру
    const ticker = query.trim().toUpperCase().replace(/[^A-Z0-9.\-]/g, '');
    if (ticker && !found.some(a => a.symbol === ticker)) {
      if (tab !== 'stock') html += customRow(ticker, 'crypto', `Найти ${ticker}/USDT на Binance`);
      if (tab !== 'crypto') html += customRow(ticker, 'stock', `Добавить акцию по тикеру ${ticker}`);
    }

    list.innerHTML = html || '<div class="empty">Ничего не нашёл</div>';
  }

  function customRow(ticker, type, text) {
    return `<div class="picker-item">
      <span class="logo" style="--hue:${hueFor(ticker)}"><b>${escapeHtml(ticker[0])}</b></span>
      <div class="asset-name"><b>${escapeHtml(ticker)}</b><small>${text}</small></div>
      <button class="btn btn-sm btn-ghost" data-custom="${type}" data-symbol="${escapeHtml(ticker)}">Добавить</button>
    </div>`;
  }

  $('#pickerSearch', box).addEventListener('input', e => { query = e.target.value; draw(); });

  $('#pickerTabs', box).addEventListener('click', e => {
    const button = e.target.closest('button');
    if (!button) return;
    tab = button.dataset.tab;
    $$('#pickerTabs button', box).forEach(b => b.classList.toggle('active', b === button));
    draw();
  });

  list.addEventListener('click', async e => {
    const button = e.target.closest('button');
    if (!button) return;
    if (button.dataset.pick) {
      toggleWatch(button.dataset.pick);
      draw();
    } else if (button.dataset.custom) {
      button.disabled = true;
      button.textContent = 'Ищу…';
      await addCustomTicker(button.dataset.custom, button.dataset.symbol);
      draw();
    }
  });

  draw();
  // На телефоне не открываем клавиатуру сразу
  if (!window.matchMedia('(max-width: 700px)').matches) $('#pickerSearch', box).focus();
}

function toggleWatch(id) {
  const watchlist = currentProfile().watchlist;
  const index = watchlist.indexOf(id);
  if (index >= 0) watchlist.splice(index, 1);
  else watchlist.push(id);

  saveState();
  syncFeeds();
  render();

  // Обновить текст кнопки в открытом окне актива
  for (const button of $$(`[data-action="toggle-watch"][data-id="${id}"]`)) {
    button.textContent = watchlist.includes(id) ? 'Не следить' : 'Следить';
  }
}

// Добавить монету или акцию, которой нет в стандартном списке
async function addCustomTicker(type, symbol) {
  symbol = String(symbol).toUpperCase().replace(/[^A-Z0-9.\-]/g, '');
  if (!symbol) return;
  const id = (type === 'crypto' ? 'c:' : 's:') + symbol;

  if (!ASSETS[id]) {
    const item = { type, symbol, name: symbol };

    if (type === 'crypto') {
      // Проверяем, что такая пара есть на Binance
      try {
        const ticker = await fetchJson(`${API.binance}/api/v3/ticker/price?symbol=${symbol}USDT`);
        if (!ticker || !ticker.price) throw new Error();
      } catch (e) {
        toast(`Не нашёл пару ${symbol}/USDT на Binance`, 'error');
        return;
      }
    } else if (hasFinnhubKey()) {
      // Проверяем тикер и берём название с логотипом
      const key = encodeURIComponent(state.settings.finnhubKey);
      try {
        const quote = await fetchJson(`${API.finnhub}/quote?symbol=${encodeURIComponent(symbol)}&token=${key}`);
        if (!quote || !quote.c) throw new Error();
      } catch (e) {
        toast(`Тикер ${symbol} не найден на биржах США`, 'error');
        return;
      }
      try {
        const profile = await fetchJson(`${API.finnhub}/stock/profile2?symbol=${encodeURIComponent(symbol)}&token=${key}`);
        if (profile && profile.name) {
          item.name = profile.name;
          item.logo = profile.logo || '';
          const exchange = (profile.exchange || '').toUpperCase();
          item.exchange = exchange.includes('NASDAQ') ? 'NASDAQ' : exchange.includes('NEW YORK') ? 'NYSE' : '';
        }
      } catch (e) { /* без названия тоже можно */ }
    }

    state.customAssets.push(item);
    addCustomAsset(item);
  }

  if (!currentProfile().watchlist.includes(id)) currentProfile().watchlist.push(id);
  saveState();
  syncFeeds();
  render();
  toast(`${symbol} добавлен`);
}
