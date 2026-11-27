/*
  Страница «Обзор»: сколько всего денег, распределение и карточки отслеживаемых активов.
*/

function renderHomePage() {
  const portfolio = calcPortfolio();
  const held = heldPositions(portfolio);
  const watchlist = currentProfile().watchlist.filter(id => ASSETS[id]);

  return `
    <div class="overview">
      ${totalCard(portfolio, held.length)}
      <section class="card">
        <div class="card-header"><h3>Распределение</h3><a href="#portfolio" class="small">Портфель →</a></div>
        ${allocationChart(held)}
      </section>
    </div>

    <div class="section-header">
      <h2>Слежу</h2>
      <button class="btn btn-ghost btn-sm" data-action="open-picker">${ICONS.plus}Добавить</button>
    </div>
    <div class="asset-grid">
      ${watchlist.map(id => assetCard(id, portfolio)).join('')}
      <button class="asset-card asset-card-add" data-action="open-picker">${ICONS.plus}<span>Компания или крипта</span></button>
    </div>`;
}

// Большая карточка с общей суммой. Используется и на странице «Портфель»
function totalCard(portfolio, heldCount, title = 'Всего в активах') {
  let hint = '';
  if (!heldCount) {
    hint = `<div class="hint">
      <span>Добавь свою первую покупку, и я буду считать прибыль в реальном времени.</span>
      <button class="btn btn-primary btn-sm" data-action="new-trade">${ICONS.plus}Первая сделка</button>
    </div>`;
  } else if (portfolio.total.noPrice) {
    hint = `<div class="hint">По ${portfolio.total.noPrice} акт. нет живой цены, пока считаю по цене покупки.
      ${hasFinnhubKey() ? '' : 'Для акций добавь ключ Finnhub в настройках.'}</div>`;
  }

  return `
    <section class="card hero">
      <div class="hero-label-row"><span>${title}</span><span data-status class="status"></span></div>
      <div class="hero-value" data-live="total">—</div>
      <div class="hero-profit">
        <span class="pill" data-live="totalProfit">—</span>
        <span class="muted small">прибыль за всё время</span>
      </div>
      <div class="stats">
        <div class="stat"><span>Вложено</span><b data-live="invested">—</b></div>
        <div class="stat"><span>За 24 часа</span><b data-live="day">—</b></div>
        <div class="stat"><span>Зафиксировано</span><b data-live="totalRealized">—</b></div>
        <div class="stat"><span>Курс доллара</span><b data-live="rate">—</b></div>
      </div>
      ${hint}
    </section>`;
}

function allocationChart(held) {
  if (!held.length) {
    return `<div class="empty">${ICONS.pie}<div>Здесь появится, как распределены твои деньги</div></div>`;
  }

  // Больше 7 активов — мелкие объединяем в «Другие»
  let parts = held.map((p, i) => ({ id: p.asset, value: p.valueUsd, color: CHART_COLORS[i % CHART_COLORS.length] }));
  if (parts.length > 7) {
    const rest = parts.slice(6);
    parts = parts.slice(0, 6);
    parts.push({ id: null, value: rest.reduce((s, p) => s + p.value, 0), color: CHART_COLORS[7], count: rest.length });
  }

  const total = parts.reduce((s, p) => s + p.value, 0) || 1;
  const word = held.length === 1 ? 'актив' : held.length < 5 ? 'актива' : 'активов';

  const legend = parts.map(p => {
    const share = numberFormat(0, 1).format(p.value / total * 100) + '%';
    const name = p.id ? escapeHtml(ASSETS[p.id]?.symbol || '?') : `Другие (${p.count})`;
    const open = p.id ? `data-open="${p.id}"` : '';
    return `<div class="legend-item" ${open}><i style="background:${p.color}"></i><b>${name}</b><span>${share}</span></div>`;
  }).join('');

  return `
    <div class="allocation">
      <div class="donut-wrap">
        ${donutSvg(parts)}
        <div class="donut-center"><div><b>${held.length}</b>${word}</div></div>
      </div>
      <div class="legend">${legend}</div>
    </div>`;
}

// Карточка одного актива
function assetCard(id, portfolio) {
  const asset = ASSETS[id];
  const position = portfolio.positions[id];
  const iHaveIt = position && position.qty > 0;

  // Средняя часть: у крипты мини-график, у акций — ползунок «мин—макс за день»
  let middle;
  if (asset.type === 'crypto') {
    middle = `<div class="sparkline" data-spark="${id}"></div>`;
  } else if (!hasFinnhubKey()) {
    middle = `<div class="no-key"><span>Для цены нужен <a href="#settings">ключ</a></span></div>`;
  } else {
    middle = `<div class="day-range">
      <div class="range-track" data-range="${id}"><i></i></div>
      <div class="range-labels"><span data-live="low:${id}">—</span><span>день</span><span data-live="high:${id}">—</span></div>
    </div>`;
  }

  const holding = iHaveIt ? `
    <div class="asset-holding">
      <span>У меня <b data-live="value:${id}">—</b></span>
      <span class="change" data-live="profitPct:${id}">—</span>
    </div>` : '';

  return `
    <div class="asset-card" data-open="${id}" role="button" tabindex="0">
      <div class="asset-card-top">
        ${assetLogo(asset)}
        <div class="asset-name"><b>${escapeHtml(asset.symbol)}</b><small>${escapeHtml(asset.name)}</small></div>
        <span class="change" data-live="change:${id}">—</span>
      </div>
      <div class="asset-price" data-live="price:${id}">—</div>
      <span class="change asset-change-mobile" data-live="change:${id}">—</span>
      ${middle}
      ${holding}
    </div>`;
}
