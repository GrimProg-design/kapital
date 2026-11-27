/*
  Страница «Настройки»: профили, ключ Finnhub, курс доллара, тема, резервная копия.
*/

function renderSettingsPage() {
  const s = state.settings;
  const profiles = Object.entries(state.profiles);

  const profileList = profiles.map(([id, p]) => `
    <div class="profile-item ${id === state.activeProfile ? 'active' : ''}" data-action="switch-profile" data-id="${id}">
      <span class="profile-dot"></span>
      <b>${escapeHtml(p.name)}</b>
      <span class="muted small">${p.trades.length} сд.</span>
      <button class="icon-btn icon-btn-sm" data-action="rename-profile" data-id="${id}">${ICONS.edit}</button>
      ${profiles.length > 1 ? `<button class="icon-btn icon-btn-sm" data-action="delete-profile" data-id="${id}">${ICONS.trash}</button>` : ''}
    </div>`).join('');

  const autoRate = state.cache.rate
    ? `: сейчас <b>${numberFormat(2, 2).format(state.cache.rate)}</b> (${escapeHtml(state.cache.rateSource || '')}, ${timeAgo(state.cache.rateTime)})`
    : '';

  return `
    <div class="settings-grid">
      <section class="card">
        <div class="card-header"><h3>Профили</h3>
          <button class="btn btn-ghost btn-sm" data-action="add-profile">${ICONS.plus}Новый</button></div>
        <p>Если пользуетесь одним устройством вдвоём, у каждого свой портфель. На разных телефонах данные и так раздельные.</p>
        ${profileList}
      </section>

      <section class="card">
        <div class="card-header"><h3>Ключ для акций (Finnhub)</h3></div>
        <p>Крипта работает без ключа. Для живых цен акций и новостей списком нужен бесплатный ключ Finnhub.
          Это не брокер: ничего покупать не нужно, просто регистрация по почте.</p>
        <ol class="steps">
          <li>Открой <a href="https://finnhub.io/register" target="_blank" rel="noopener">finnhub.io/register</a> и зарегистрируйся</li>
          <li>В Dashboard скопируй <b>API Key</b></li>
          <li>Вставь сюда и нажми «Сохранить»</li>
        </ol>
        <div class="input-with-btn">
          <input id="finnhubKey" placeholder="API key" value="${escapeHtml(s.finnhubKey)}" autocomplete="off" spellcheck="false">
          <button class="btn btn-primary btn-sm" data-action="save-key">Сохранить</button>
        </div>
        <div class="key-status" id="keyStatus">
          <span class="muted">${s.finnhubKey ? 'Ключ сохранён' : 'Ключа нет: у акций есть только график и новости TradingView'}</span>
        </div>
      </section>

      <section class="card">
        <div class="card-header"><h3>Курс доллара</h3></div>
        <p>По нему цены переводятся в сомы. Автокурс обновляется каждые 30 минут${autoRate}.</p>
        <div class="segmented">
          <button data-rate-mode="auto" class="${s.rateMode === 'auto' ? 'active' : ''}">Автоматически</button>
          <button data-rate-mode="manual" class="${s.rateMode === 'manual' ? 'active' : ''}">Свой курс</button>
        </div>
        ${s.rateMode === 'manual' ? `
          <div class="input-with-btn" style="margin-top:12px">
            <input id="manualRate" inputmode="decimal" value="${s.manualRate}">
            <button class="btn btn-primary btn-sm" data-action="save-rate">Сохранить</button>
          </div>` : ''}
        <p class="small" style="margin:10px 0 0">Например, если меняешь в обменнике или через P2P, поставь свой курс.</p>
      </section>

      <section class="card">
        <div class="card-header"><h3>Внешний вид</h3></div>
        <div class="segmented">
          <button data-theme-choice="light" class="${s.theme === 'light' ? 'active' : ''}">Светлая</button>
          <button data-theme-choice="dark" class="${s.theme === 'dark' ? 'active' : ''}">Тёмная</button>
        </div>
      </section>

      <section class="card">
        <div class="card-header"><h3>Данные</h3></div>
        <p>Всё хранится только в этом браузере. Время от времени скачивай копию, и так же переноси данные на другой телефон.</p>
        <div class="btn-row">
          <button class="btn btn-ghost btn-sm" data-action="export">Скачать копию</button>
          <label class="btn btn-ghost btn-sm">Загрузить копию<input type="file" id="importFile" accept=".json,application/json" hidden></label>
          <button class="btn btn-danger btn-sm" data-action="reset">Стереть всё</button>
        </div>
      </section>

      <section class="card">
        <div class="card-header"><h3>Откуда данные</h3></div>
        <p>Крипта: Binance в реальном времени (запасной источник CoinGecko). Акции: Finnhub, в реальном времени во время торгов в США
          (примерно 18:30–01:00 по Бишкеку). Графики и новости: TradingView. Курс: open.er-api.com.</p>
        <div class="note">Это личный трекер, а не финансовый совет. Цены могут немного отличаться от твоего обменника или биржи.</div>
      </section>
    </div>`;
}

// ---------- Действия ----------
function addProfile() {
  const name = prompt('Имя профиля', 'Друг');
  if (!name) return;
  const id = makeId();
  state.profiles[id] = { name: name.trim().slice(0, 30), watchlist: ['c:BTC', 'c:ETH'], trades: [] };
  state.activeProfile = id;
  saveState(); syncFeeds(); render();
}

function switchProfile(id) {
  state.activeProfile = id;
  saveState(); syncFeeds(); render();
  toast('Профиль: ' + currentProfile().name);
}

function renameProfile(id) {
  const name = prompt('Новое имя', state.profiles[id].name);
  if (!name) return;
  state.profiles[id].name = name.trim().slice(0, 30);
  saveState(); render();
}

function deleteProfile(id) {
  if (!confirm(`Удалить профиль «${state.profiles[id].name}» со всеми сделками?`)) return;
  delete state.profiles[id];
  if (state.activeProfile === id) state.activeProfile = Object.keys(state.profiles)[0];
  saveState(); syncFeeds(); render();
}

async function saveFinnhubKey() {
  const key = $('#finnhubKey').value.trim();
  const status = $('#keyStatus');

  if (!key) {
    state.settings.finnhubKey = '';
    saveState(); connectStockSocket();
    status.innerHTML = '<span class="muted">Ключ удалён</span>';
    return;
  }

  status.innerHTML = '<span class="muted">Проверяю…</span>';
  try {
    const quote = await fetchJson(`${API.finnhub}/quote?symbol=AAPL&token=${encodeURIComponent(key)}`);
    if (!quote || !quote.c) throw new Error('пустой ответ');
    state.settings.finnhubKey = key;
    saveState();
    feeds.stockStatus = 'wait';
    connectStockSocket();
    loadStockPrices();
    status.innerHTML = '<span class="up">Ключ работает ✓</span>';
  } catch (e) {
    status.innerHTML = '<span class="down">Ключ не подошёл. Проверь, что скопировал его полностью.</span>';
  }
}

function saveManualRate() {
  const value = parseNum($('#manualRate').value);
  if (!(value > 0)) return toast('Неверный курс', 'error');
  state.settings.manualRate = value;
  saveState(); render();
  toast('Курс сохранён');
}

function exportData() {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `kapital-${toDateStr(new Date())}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 2000);
}

function importData(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      if (!data || !data.profiles) throw new Error('не тот файл');
      if (!confirm('Заменить текущие данные данными из файла?')) return;
      state = normalizeState(data);
      saveState(); applyTheme(); syncFeeds(); render();
      toast('Данные загружены');
    } catch (e) {
      toast('Файл не подходит', 'error');
    }
  };
  reader.readAsText(file);
}

function resetAll() {
  if (!confirm('Точно стереть все данные? Сделки нельзя будет вернуть.')) return;
  localStorage.removeItem(STORAGE_KEY);
  state = createDefaultState();
  saveState(); applyTheme(); syncFeeds(); render();
}
