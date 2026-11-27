/*
  Окно актива: цена, график TradingView, моя позиция, новости.
*/

function openAsset(id) {
  const asset = ASSETS[id];
  if (!asset) return;

  ui.openedAsset = id;
  syncFeeds();

  const inWatchlist = currentProfile().watchlist.includes(id);
  const watchText = inWatchlist ? 'Не следить' : 'Следить';
  const typeText = asset.type === 'crypto' ? 'крипта' : 'акция';

  // Разная статистика для крипты и акций
  const stats = asset.type === 'crypto'
    ? [['Макс. за 24ч', 'high'], ['Мин. за 24ч', 'low'], ['Объём за 24ч', 'volume'], ['Цена 24ч назад', 'ref']]
    : [['Открытие', 'open'], ['Пред. закрытие', 'ref'], ['Макс. дня', 'high'], ['Мин. дня', 'low']];

  const noKeyNote = asset.type === 'stock' && !hasFinnhubKey()
    ? `<div class="note" style="margin-bottom:14px">График и новости работают и так. Чтобы видеть точную цену и считать прибыль по акциям,
        добавь бесплатный ключ Finnhub в <a href="#settings">настройках</a>.</div>`
    : '';

  const box = openModal(`
    <div class="modal-header">
      ${assetLogo(asset, 'logo-lg')}
      <div class="detail-title">
        <div class="detail-name">${escapeHtml(asset.name)} <span class="tag">${escapeHtml(asset.symbol)} · ${typeText}</span></div>
        <div class="detail-price">
          <b data-live="price:${id}">—</b>
          <span class="change" data-live="change:${id}">—</span>
          <span class="muted small" data-live="price2:${id}"></span>
        </div>
      </div>
      <div class="detail-actions">
        <button class="btn btn-ghost btn-sm hide-mobile" data-action="toggle-watch" data-id="${id}">${watchText}</button>
        <button class="icon-btn" data-action="close">${ICONS.close}</button>
      </div>
    </div>

    <div class="modal-body">
      ${noKeyNote}
      <div class="detail-stats">
        ${stats.map(([label, key]) => `<div class="stat"><span>${label}</span><b data-live="${key}:${id}">—</b></div>`).join('')}
      </div>

      <div class="detail-grid">
        <div class="card chart-card"><div class="tv" id="tvChart"></div></div>
        <div id="positionBox">${positionBox(id)}</div>
      </div>

      <div class="card news-card">
        <div class="card-header">
          <h3>Новости</h3>
          <button class="btn btn-ghost btn-sm show-mobile" data-action="toggle-watch" data-id="${id}">${watchText}</button>
        </div>
        <div id="newsBox" class="news"><div class="loading">Загружаю новости…</div></div>
      </div>
    </div>`, 'modal-wide', () => { ui.openedAsset = null; });

  insertTradingView($('#tvChart', box), 'embed-widget-advanced-chart.js', {
    autosize: true,
    symbol: asset.tvSymbol,
    interval: asset.type === 'crypto' ? '60' : 'D',
    timezone: 'Asia/Bishkek',
    theme: isDarkTheme() ? 'dark' : 'light',
    style: '1',
    locale: 'ru',
    backgroundColor: cssVar('--surface'),
    gridColor: cssVar('--line'),
    hide_side_toolbar: true,
    allow_symbol_change: false,
    save_image: false,
    calendar: false,
    withdateranges: true,
    support_host: 'https://www.tradingview.com'
  });

  loadNews(asset, $('#newsBox', box));
  refreshLive();
}

// Блок «Моя позиция»
function positionBox(id) {
  const asset = ASSETS[id];
  const position = calcPortfolio().positions[id];
  const header = `<div class="card-header"><h3>Моя позиция</h3>
    <button class="btn btn-primary btn-sm" data-action="new-trade" data-asset="${id}">${ICONS.plus}Сделка</button></div>`;

  if (!position) {
    const example = asset.type === 'crypto' ? 'купил на 1000 сом' : 'купил 1 акцию';
    return `<div class="card position">${header}
      <div class="muted" style="font-size:14px">Ты пока не записывал сделки по ${escapeHtml(asset.symbol)}.
        Добавь покупку, например «${example}», и здесь будет видна прибыль в реальном времени.</div></div>`;
  }

  const trades = sortTradesNewFirst(currentProfile().trades.filter(t => t.asset === id));
  const realized = Math.abs(position.realizedUsd) > 1e-9
    ? `<div class="kv"><span>Зафиксировано</span><b data-live="realized:${id}">—</b></div>` : '';

  return `<div class="card position">${header}
    <div class="muted small">Сейчас стоит</div>
    <div class="position-value" data-live="value:${id}">—</div>
    <div class="change" style="font-size:14px" data-live="profit:${id}">—</div>
    <div class="position-list">
      <div class="kv"><span>Количество</span><b data-live="qty:${id}">—</b></div>
      <div class="kv"><span>Средняя цена</span><b data-live="avg:${id}">—</b></div>
      <div class="kv"><span>Вложено</span><b data-live="cost:${id}">—</b></div>
      <div class="kv"><span>Доля портфеля</span><b data-live="share:${id}">—</b></div>
      ${realized}
    </div>
    <h4>Сделки</h4>
    <div class="trades trades-compact">${trades.map(tradeRow).join('')}</div>
  </div>`;
}

// Обновить блок позиции, если окно актива открыто (после новой/удалённой сделки)
function refreshPositionBox() {
  const box = $('#positionBox');
  if (box && ui.openedAsset) {
    box.innerHTML = positionBox(ui.openedAsset);
    refreshLive();
  }
}

// ---------- Новости ----------
// С ключом Finnhub — красивый список, без ключа — лента TradingView
async function loadNews(asset, container) {
  const key = state.settings.finnhubKey;
  if (key) {
    try {
      const news = asset.type === 'stock'
        ? await loadStockNews(asset, key)
        : await loadCryptoNews(asset, key);
      if (news && news.length) {
        container.innerHTML = news.slice(0, 20).map(newsItem).join('');
        return;
      }
    } catch (e) { /* покажем TradingView */ }
  }

  container.style.height = '560px';
  insertTradingView(container, 'embed-widget-timeline.js', {
    feedMode: 'symbol',
    symbol: asset.tvSymbol,
    isTransparent: true,
    displayMode: 'regular',
    width: '100%',
    height: '100%',
    colorTheme: isDarkTheme() ? 'dark' : 'light',
    locale: 'ru'
  });
}

function loadStockNews(asset, key) {
  const to = toDateStr(new Date());
  const from = toDateStr(new Date(Date.now() - 10 * 86400000));
  return fetchJson(`${API.finnhub}/company-news?symbol=${encodeURIComponent(asset.symbol)}&from=${from}&to=${to}&token=${encodeURIComponent(key)}`);
}

// Finnhub отдаёт общие крипто-новости — оставляем только те, где упоминается монета
async function loadCryptoNews(asset, key) {
  const all = await fetchJson(`${API.finnhub}/news?category=crypto&token=${encodeURIComponent(key)}`);
  const words = [asset.symbol, asset.name.split(' ')[0]]
    .filter(w => w.length > 1)
    .map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const pattern = new RegExp('\\b(' + words.join('|') + ')\\b', 'i');
  const found = (all || []).filter(n => pattern.test(`${n.headline} ${n.summary} ${n.related || ''}`));
  return found.length >= 3 ? found : null;
}

function newsItem(n) {
  const image = n.image ? `<img src="${escapeHtml(n.image)}" alt="" loading="lazy" onerror="this.remove()">` : '';
  return `<a class="news-item" href="${escapeHtml(n.url)}" target="_blank" rel="noopener noreferrer">
    ${image}
    <div>
      <h5>${escapeHtml(n.headline)}</h5>
      <p>${escapeHtml(n.summary)}</p>
      <small>${escapeHtml(n.source)} · ${timeAgo(n.datetime * 1000)}</small>
    </div>
  </a>`;
}
