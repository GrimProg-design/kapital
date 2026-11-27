/*
  Общие кусочки интерфейса: иконки, логотипы, мини-графики, диаграмма,
  виджеты TradingView, модальные окна, индикатор связи.
*/

// ---------- Иконки ----------
const ICONS = {
  home: '<svg viewBox="0 0 24 24"><path d="M3.5 10.5 12 3.5l8.5 7V20a1 1 0 0 1-1 1H15v-6H9v6H4.5a1 1 0 0 1-1-1z"/></svg>',
  wallet: '<svg viewBox="0 0 24 24"><path d="M19 7V5.5A1.5 1.5 0 0 0 17.5 4h-12A2.5 2.5 0 0 0 3 6.5v11A2.5 2.5 0 0 0 5.5 20h14a1.5 1.5 0 0 0 1.5-1.5v-10A1.5 1.5 0 0 0 19.5 7H5.5A2.5 2.5 0 0 1 3 4.5"/><circle cx="16.5" cy="13.5" r="1.2"/></svg>',
  calculator: '<svg viewBox="0 0 24 24"><rect x="5" y="3" width="14" height="18" rx="2.5"/><path d="M8.5 7.5h7M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 16h.01M12 16h.01M15.5 16h.01"/></svg>',
  settings: '<svg viewBox="0 0 24 24"><path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  close: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
  edit: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
  pie: '<svg viewBox="0 0 24 24"><path d="M12 3v9h9"/><circle cx="12" cy="12" r="9"/></svg>'
};

// ---------- Логотипы ----------
// Пробуем несколько источников картинок; если ни один не загрузился — остаётся буква на цветном фоне
function logoSources(asset) {
  if (asset.logo) return [asset.logo];
  if (asset.type === 'crypto') {
    const s = asset.symbol.toLowerCase();
    return [
      `https://assets.coincap.io/assets/icons/${s}@2x.png`,
      `https://cdn.jsdelivr.net/gh/spothq/cryptocurrency-icons@master/128/color/${s}.png`
    ];
  }
  return [`https://financialmodelingprep.com/image-stock/${encodeURIComponent(asset.symbol)}.png`];
}

// Оттенок фона по тикеру — у каждого актива свой, но всегда одинаковый
function hueFor(text) {
  let hue = 0;
  for (const ch of text) hue = (hue * 31 + ch.charCodeAt(0)) % 360;
  return hue;
}

function assetLogo(asset, extraClass = '') {
  const [first, ...rest] = logoSources(asset);
  const typeClass = asset.type === 'stock' ? 'logo-stock' : '';
  return `<span class="logo ${typeClass} ${extraClass}" style="--hue:${hueFor(asset.symbol)}">
    <b>${escapeHtml(asset.symbol[0])}</b>
    <img src="${escapeHtml(first)}" data-fallback="${escapeHtml(rest.join('|'))}" alt="" loading="lazy" onload="this.classList.add('loaded')" onerror="onLogoError(this)">
  </span>`;
}

function onLogoError(img) {
  const fallback = (img.dataset.fallback || '').split('|').filter(Boolean);
  if (fallback.length) {
    img.dataset.fallback = fallback.slice(1).join('|');
    img.src = fallback[0];
  } else {
    img.remove();
  }
}

// ---------- Мини-график ----------
let gradientCounter = 0;

function sparklineSvg(values) {
  if (!values || values.length < 2) return '';
  const w = 200, h = 46;
  const min = Math.min(...values), max = Math.max(...values), range = max - min || 1;

  const points = values.map((v, i) => [i / (values.length - 1) * w, h - 3 - (v - min) / range * (h - 6)]);
  const line = points.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
  const color = values[values.length - 1] >= values[0] ? 'var(--up)' : 'var(--down)';
  const gradientId = 'spark' + (++gradientCounter);

  return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">
    <defs><linearGradient id="${gradientId}" x1="0" x2="0" y1="0" y2="1">
      <stop offset="0" stop-color="${color}" stop-opacity=".18"/><stop offset="1" stop-color="${color}" stop-opacity="0"/>
    </linearGradient></defs>
    <path d="${line} L${w} ${h} L0 ${h}Z" fill="url(#${gradientId})" stroke="none"/>
    <path d="${line}" stroke="${color}" stroke-width="1.8" fill="none" vector-effect="non-scaling-stroke"/>
  </svg>`;
}

function drawSparkline(assetId) {
  for (const el of $$(`[data-spark="${assetId}"]`)) el.innerHTML = sparklineSvg(prices[assetId]?.spark);
}

// ---------- Круговая диаграмма ----------
// parts: [{ value, color }]
function donutSvg(parts) {
  const total = parts.reduce((sum, p) => sum + p.value, 0) || 1;
  const circumference = 2 * Math.PI * 40;
  const gap = parts.length > 1 ? 1.4 : 0;
  let offset = 0;

  const segments = parts.map(p => {
    const length = p.value / total * circumference;
    const svg = `<circle r="40" cx="50" cy="50" fill="none" stroke="${p.color}" stroke-width="13"
      stroke-dasharray="${Math.max(length - gap, 0.01)} ${circumference}" stroke-dashoffset="${-offset}"/>`;
    offset += length;
    return svg;
  }).join('');

  return `<svg viewBox="0 0 100 100" class="donut"><g transform="rotate(-90 50 50)">
    <circle r="40" cx="50" cy="50" fill="none" stroke="var(--line)" stroke-width="13"/>${segments}
  </g></svg>`;
}

// ---------- TradingView ----------
function cssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

function insertTradingView(container, widgetFile, config) {
  container.innerHTML = `<div class="tradingview-widget-container" style="height:100%;width:100%">
    <div class="tradingview-widget-container__widget" style="height:100%;width:100%"></div></div>`;
  const script = document.createElement('script');
  script.src = API.tradingView + widgetFile;
  script.async = true;
  script.innerHTML = JSON.stringify(config);
  container.firstElementChild.appendChild(script);
}

function isDarkTheme() {
  return state.settings.theme === 'dark';
}

// Строка «название — значение» (в калькуляторе и окне сделки)
function row(label, value, cls = '') {
  return `<div class="kv"><span>${label}</span><b class="${cls}">${value}</b></div>`;
}

// ---------- Модальные окна ----------
// Окна могут открываться друг поверх друга (карточка актива → новая сделка)
const openModals = [];

function openModal(html, extraClass = '', onClose = null) {
  const overlay = document.createElement('div');
  overlay.className = 'modal';
  overlay.innerHTML = `<div class="modal-box ${extraClass}">${html}</div>`;
  overlay.addEventListener('mousedown', e => { if (e.target === overlay) closeModal(); });

  document.body.appendChild(overlay);
  document.body.classList.add('no-scroll');
  openModals.push({ overlay, onClose });
  return overlay.firstElementChild;
}

function closeModal() {
  const top = openModals.pop();
  if (!top) return;
  top.overlay.remove();
  if (top.onClose) top.onClose();
  if (!openModals.length) document.body.classList.remove('no-scroll');
}

function closeAllModals() {
  while (openModals.length) closeModal();
}

function modalHeader(title) {
  return `<div class="modal-header"><h3>${title}</h3>
    <button class="icon-btn" data-action="close">${ICONS.close}</button></div>`;
}

// ---------- Индикатор связи ----------
const STATUS_TEXT = {
  wait: ['', 'подключение…'],
  live: ['live', 'онлайн'],
  poll: ['poll', 'обновляется'],
  error: ['error', 'нет связи'],
  nokey: ['error', 'нужен ключ'],
  badkey: ['error', 'ключ неверный']
};

function renderConnectionStatus() {
  const crypto = STATUS_TEXT[feeds.cryptoStatus] || STATUS_TEXT.wait;
  const stock = STATUS_TEXT[feeds.stockStatus] || STATUS_TEXT.wait;

  const footer = $('#sidebarFooter');
  if (footer) {
    footer.innerHTML = `
      <div>Профиль: <b>${escapeHtml(currentProfile().name)}</b></div>
      <div class="status ${crypto[0]}"><i></i>Крипта: ${crypto[1]}</div>
      <div class="status ${stock[0]}"><i></i>Акции: ${stock[1]}</div>
      <div>1 $ = <b>${numberFormat(2, 2).format(usdRate())} сом</b></div>`;
  }

  // Общий индикатор на главной: самый «живой» из двух
  let overall = 'error';
  if (crypto[0] === 'live' || stock[0] === 'live') overall = 'live';
  else if (crypto[0] === 'poll' || stock[0] === 'poll') overall = 'poll';
  const label = { live: 'в реальном времени', poll: 'обновляется', error: 'нет связи' }[overall];

  for (const el of $$('[data-status]')) {
    el.className = 'status ' + overall;
    el.innerHTML = '<i></i>' + label;
  }
}
