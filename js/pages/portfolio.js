/*
  Страница «Портфель»: позиции, закрытые позиции и история сделок.
*/

function renderPortfolioPage() {
  const portfolio = calcPortfolio();
  const held = heldPositions(portfolio);
  const closed = Object.values(portfolio.positions).filter(p => p.qty === 0 && Math.abs(p.realizedUsd) > 1e-9);
  const trades = sortTradesNewFirst(currentProfile().trades);

  const positionsBlock = held.length
    ? `<div class="card table">
        <div class="table-row table-head">
          <div>Актив</div><div class="col-right">Цена</div><div class="col-right">Средняя</div>
          <div class="col-right">Стоимость</div><div class="col-right">Прибыль</div><div class="col-right">Доля</div>
        </div>
        ${held.map(positionRow).join('')}
      </div>`
    : `<div class="card empty">${ICONS.wallet}<div>Пока пусто. Нажми «Сделка» и запиши, что купил: например, BTC на 1000 сом.</div></div>`;

  const closedBlock = closed.length
    ? `<div class="section-header"><h2>Закрытые позиции</h2></div>
       <div class="card table">${closed.map(closedRow).join('')}</div>`
    : '';

  const historyBlock = trades.length
    ? `<div class="card table"><div class="trades">${trades.map(tradeRow).join('')}</div></div>`
    : `<div class="card empty">Сделок пока нет</div>`;

  return `
    ${totalCard(portfolio, held.length, 'Стоимость портфеля')}

    <div class="section-header">
      <h2>Позиции</h2>
      <button class="btn btn-primary btn-sm" data-action="new-trade">${ICONS.plus}Сделка</button>
    </div>
    ${positionsBlock}
    ${closedBlock}

    <div class="section-header"><h2>История сделок</h2><span class="muted small">${trades.length} шт.</span></div>
    ${historyBlock}`;
}

function positionRow(position) {
  const asset = ASSETS[position.asset];
  if (!asset) return '';
  const id = asset.id;
  return `
    <div class="table-row" data-open="${id}">
      <div class="asset-cell">${assetLogo(asset)}<div><b>${escapeHtml(asset.symbol)}</b><small data-live="qty:${id}">—</small></div></div>
      <div class="col-right hide-narrow"><span data-live="price:${id}">—</span><span class="change sub" data-live="change:${id}">—</span></div>
      <div class="col-right hide-narrow" data-live="avg:${id}">—</div>
      <div class="col-right"><b data-live="value:${id}">—</b><span class="muted sub hide-narrow" data-live="cost:${id}"></span></div>
      <div class="col-right"><span class="change" data-live="profitAbs:${id}">—</span><span class="change sub" data-live="profitPct:${id}">—</span></div>
      <div class="col-right hide-narrow muted" data-live="share:${id}">—</div>
    </div>`;
}

function closedRow(position) {
  const asset = ASSETS[position.asset];
  if (!asset) return '';
  return `
    <div class="table-row" data-open="${asset.id}">
      <div class="asset-cell">${assetLogo(asset)}<div><b>${escapeHtml(asset.symbol)}</b><small>всё продано</small></div></div>
      <div class="hide-narrow"></div><div class="hide-narrow"></div>
      <div class="col-right muted">итог</div>
      <div class="col-right"><span class="change" data-live="realized:${asset.id}">—</span></div>
      <div class="hide-narrow"></div>
    </div>`;
}

// Строка одной сделки. Используется и здесь, и в карточке актива
function tradeRow(trade) {
  const asset = ASSETS[trade.asset];
  if (!asset) return '';

  const rate = Number(trade.rate) || usdRate();
  const sumUsd = trade.qty * trade.price;
  const sumSom = sumUsd * rate;
  const fee = trade.fee ? ` · комиссия ${formatSom(Number(trade.fee))}` : '';
  const sideTag = trade.side === 'buy'
    ? '<span class="tag tag-buy">покупка</span>'
    : '<span class="tag tag-sell">продажа</span>';

  return `
    <div class="trade">
      <div class="trade-date">${formatDate(trade.date)}</div>
      <div class="trade-asset">${assetLogo(asset)}<span>${escapeHtml(asset.symbol)}</span>${sideTag}</div>
      <div class="trade-qty">
        ${formatQty(trade.qty)} ${escapeHtml(asset.symbol)}
        <small>по $${formatNumber(trade.price)} · курс ${numberFormat(2, 2).format(rate)}</small>
      </div>
      <div class="trade-sum">
        ${formatSom(sumSom)}
        <small>${formatUsd(sumUsd)}${fee}</small>
        <small data-live="trade:${trade.id}"></small>
      </div>
      <div class="trade-actions">
        <button class="icon-btn icon-btn-sm" data-action="edit-trade" data-id="${trade.id}" title="Изменить">${ICONS.edit}</button>
        <button class="icon-btn icon-btn-sm" data-action="delete-trade" data-id="${trade.id}" title="Удалить">${ICONS.trash}</button>
      </div>
      ${trade.note ? `<div class="trade-note">${escapeHtml(trade.note)}</div>` : ''}
    </div>`;
}

function deleteTrade(id) {
  const profile = currentProfile();
  const trade = profile.trades.find(t => t.id === id);
  if (!trade) return;

  const asset = ASSETS[trade.asset];
  const what = trade.side === 'buy' ? 'покупку' : 'продажу';
  if (!confirm(`Удалить ${what} ${asset ? asset.symbol : ''} от ${formatDate(trade.date)}?`)) return;

  profile.trades = profile.trades.filter(t => t.id !== id);
  saveState();
  render();
  refreshPositionBox();
  toast('Удалено');
}
