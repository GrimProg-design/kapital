/*
  Главный файл: страницы, отрисовка, обработка кликов, запуск.
*/

// Страницы: адрес → [заголовок, подзаголовок, иконка, функция отрисовки]
const PAGES = {
  home: ['Обзор', 'Сколько у тебя денег прямо сейчас', ICONS.home, renderHomePage],
  portfolio: ['Портфель', 'Позиции и история сделок', ICONS.wallet, renderPortfolioPage],
  calc: ['Калькулятор', 'Проценты, цели, усреднение', ICONS.calculator, renderCalculatorPage],
  settings: ['Настройки', 'Профили, ключи, данные', ICONS.settings, renderSettingsPage]
};

function currentPage() {
  const page = location.hash.replace('#', '');
  return PAGES[page] ? page : 'home';
}

// Перерисовать текущую страницу целиком
function render() {
  const page = currentPage();
  const [title, subtitle, , renderPage] = PAGES[page];

  // Меню
  const links = Object.entries(PAGES).map(([key, [name, , icon]]) =>
    `<a href="#${key}" class="${key === page ? 'active' : ''}">${icon}<span>${name}</span></a>`
  ).join('');
  $('#sideNav').innerHTML = links;
  $('#bottomNav').innerHTML = links;

  // Шапка
  $('#pageTitle').textContent = title;
  $('#pageSubtitle').textContent = subtitle;
  $$('#currencySwitch button').forEach(b => b.classList.toggle('active', b.dataset.currency === state.settings.currency));

  // Содержимое
  $('#view').innerHTML = renderPage();
  if (page === 'calc') runCalculator();
  for (const el of $$('[data-spark]')) el.innerHTML = sparklineSvg(prices[el.dataset.spark]?.spark);

  refreshLive();
}

function applyTheme() {
  document.documentElement.dataset.theme = state.settings.theme;
  $('meta[name="theme-color"]').content = state.settings.theme === 'dark' ? '#141413' : '#f6f6f3';
}

// ---------- Клики ----------
// Все кнопки работают через атрибуты data-*, поэтому один обработчик на весь документ
const ACTIONS = {
  'close': () => closeModal(),
  'new-trade': el => openTradeForm({ assetId: el.dataset.asset }),
  'edit-trade': el => openTradeForm({ tradeId: el.dataset.id }),
  'delete-trade': el => deleteTrade(el.dataset.id),
  'open-picker': () => openPicker(),
  'toggle-watch': el => toggleWatch(el.dataset.id),
  'avg-add': () => { averageRows.push({ price: '', sum: '' }); drawAverageRows(); runCalculator(); },
  'avg-remove': el => {
    if (averageRows.length < 2) return;
    averageRows.splice(Number(el.dataset.index), 1);
    drawAverageRows(); runCalculator();
  },
  'add-profile': () => addProfile(),
  'switch-profile': el => switchProfile(el.dataset.id),
  'rename-profile': el => renameProfile(el.dataset.id),
  'delete-profile': el => deleteProfile(el.dataset.id),
  'save-key': () => saveFinnhubKey(),
  'save-rate': () => saveManualRate(),
  'export': () => exportData(),
  'reset': () => resetAll()
};

document.addEventListener('click', e => {
  const target = e.target;

  // Переключатель сом / $
  const currencyButton = target.closest('[data-currency]');
  if (currencyButton) {
    state.settings.currency = currencyButton.dataset.currency;
    saveState(); render(); refreshPositionBox();
    return;
  }

  // Вкладки калькулятора
  const tabButton = target.closest('[data-calc-tab]');
  if (tabButton) { ui.calcTab = tabButton.dataset.calcTab; render(); return; }

  // «Подставить текущую цену» в калькуляторе
  const prefillButton = target.closest('[data-prefill]');
  if (prefillButton) {
    const input = $('#' + prefillButton.dataset.prefill);
    const price = prices[prefillButton.dataset.id]?.price;
    if (input && price != null) { input.value = String(+price.toPrecision(8)); runCalculator(); }
    return;
  }

  // Настройки: режим курса и тема
  const rateModeButton = target.closest('[data-rate-mode]');
  if (rateModeButton) { state.settings.rateMode = rateModeButton.dataset.rateMode; saveState(); render(); return; }

  const themeButton = target.closest('[data-theme-choice]');
  if (themeButton) { state.settings.theme = themeButton.dataset.themeChoice; saveState(); applyTheme(); render(); return; }

  // Кнопки с data-action
  const actionEl = target.closest('[data-action]');
  if (actionEl && ACTIONS[actionEl.dataset.action]) {
    e.stopPropagation();
    ACTIONS[actionEl.dataset.action](actionEl);
    return;
  }

  // Клик по карточке актива (но не по ссылке внутри неё)
  const assetEl = target.closest('[data-open]');
  if (assetEl && !target.closest('a')) openAsset(assetEl.dataset.open);
});

document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && openModals.length) closeModal();
  if (e.key === 'Enter' && e.target.matches('[data-open]')) openAsset(e.target.dataset.open);
});

// Ввод в калькуляторе — пересчитываем сразу
document.addEventListener('input', e => {
  if (currentPage() !== 'calc' || !e.target.closest('#calcForm')) return;
  if (e.target.dataset.avgRow != null) {
    averageRows[Number(e.target.dataset.avgRow)][e.target.dataset.avgField] = e.target.value;
  }
  runCalculator(e.target.id);
});

document.addEventListener('change', e => {
  if (e.target.id === 'importFile' && e.target.files[0]) importData(e.target.files[0]);
  if (currentPage() === 'calc' && e.target.closest('#calcForm')) {
    runCalculator(e.target.id === 'v_asset' ? 'v_som' : e.target.id);
  }
});

// Переход между страницами
window.addEventListener('hashchange', () => {
  closeAllModals();
  render();
  window.scrollTo(0, 0);
});

// Если сайт открыт в двух вкладках — синхронизируем данные
window.addEventListener('storage', e => {
  if (e.key !== STORAGE_KEY) return;
  try {
    state = normalizeState(JSON.parse(e.newValue));
    render();
  } catch (err) {}
});

// ---------- Запуск ----------
applyTheme();
render();
startPriceFeeds();
