/*
  Окно «Новая сделка» / «Изменить сделку».

  Покупку можно записать двумя способами:
    — по сумме: «потратил 1000 сом», количество посчитается само;
    — по количеству: «купил 0.001 BTC».
  Цена всегда в долларах за 1 штуку, плюс курс доллара в день сделки.
*/

function assetOptions(selectedId) {
  const watchlist = currentProfile().watchlist.filter(id => ASSETS[id]);
  const option = a => `<option value="${a.id}" ${a.id === selectedId ? 'selected' : ''}>${escapeHtml(a.symbol)} — ${escapeHtml(a.name)}</option>`;
  const others = type => Object.values(ASSETS).filter(a => a.type === type && !watchlist.includes(a.id)).map(option).join('');

  return (watchlist.length ? `<optgroup label="Отслеживаю">${watchlist.map(id => option(ASSETS[id])).join('')}</optgroup>` : '')
    + `<optgroup label="Крипта">${others('crypto')}</optgroup>`
    + `<optgroup label="Акции">${others('stock')}</optgroup>`;
}

function openTradeForm({ assetId, tradeId } = {}) {
  const profile = currentProfile();
  const editing = tradeId ? profile.trades.find(t => t.id === tradeId) : null;
  const startAsset = editing ? editing.asset
    : assetId || ui.openedAsset || profile.watchlist.find(id => ASSETS[id]) || 'c:BTC';

  let side = editing ? editing.side : 'buy';
  let mode = editing ? 'qty' : 'sum';

  const box = openModal(`
    ${modalHeader(editing ? 'Изменить сделку' : 'Новая сделка')}
    <form class="modal-body form" id="tradeForm" autocomplete="off" novalidate>
      <div class="segmented segmented-full" data-group="side">
        <button type="button" data-value="buy">Покупка</button>
        <button type="button" data-value="sell">Продажа</button>
      </div>

      <label class="field"><span>Актив</span><select name="asset">${assetOptions(startAsset)}</select></label>

      <div class="segmented segmented-full" data-group="mode">
        <button type="button" data-value="sum">Ввести сумму</button>
        <button type="button" data-value="qty">Ввести количество</button>
      </div>

      <div class="row-2-narrow" data-mode="sum">
        <label class="field"><span id="amountLabel">Сколько потратил</span><input name="amount" inputmode="decimal" placeholder="1000"></label>
        <label class="field"><span>Валюта</span>
          <select name="amountCurrency"><option value="KGS">сом</option><option value="USD">$</option></select></label>
      </div>
      <label class="field" data-mode="qty"><span>Количество, <span data-symbol></span></span>
        <input name="qty" inputmode="decimal" placeholder="0.01"></label>

      <label class="field"><span>Цена за 1 <span data-symbol></span> в момент сделки, $</span>
        <div class="input-with-btn">
          <input name="price" inputmode="decimal" placeholder="Цена в долларах">
          <button type="button" class="btn btn-ghost btn-sm" data-fill="price">Сейчас</button>
        </div>
        <small class="muted" id="priceHint"></small>
      </label>

      <label class="field"><span>Курс доллара в тот день, сом</span>
        <div class="input-with-btn">
          <input name="rate" inputmode="decimal">
          <button type="button" class="btn btn-ghost btn-sm" data-fill="rate">Сейчас</button>
        </div>
      </label>

      <div class="row-2">
        <label class="field"><span>Комиссия, сом</span><input name="fee" inputmode="decimal" placeholder="0"></label>
        <label class="field"><span>Дата</span><input type="date" name="date"></label>
      </div>

      <label class="field"><span>Заметка</span>
        <input name="note" maxlength="140" placeholder="необязательно, например «через P2P»"></label>

      <div class="preview" id="tradePreview"></div>
      <div class="form-error" id="tradeError"></div>

      <div class="form-actions">
        <button type="button" class="btn btn-ghost" data-action="close">Отмена</button>
        <button type="submit" class="btn btn-primary">${editing ? 'Сохранить' : 'Добавить'}</button>
      </div>
    </form>`);

  const form = $('#tradeForm', box);
  const selectedAsset = () => ASSETS[form.asset.value];
  const livePrice = () => prices[form.asset.value]?.price;

  function fillCurrentPrice() {
    const p = livePrice();
    if (p != null) form.price.value = String(+p.toPrecision(8));
  }

  // Начальные значения
  if (editing) {
    form.qty.value = editing.qty;
    form.price.value = editing.price;
    form.rate.value = editing.rate;
    form.fee.value = editing.fee || '';
    form.date.value = editing.date;
    form.note.value = editing.note || '';
  } else {
    fillCurrentPrice();
    form.rate.value = String(Math.round(usdRate() * 100) / 100);
    form.date.value = toDateStr(new Date());
    form.amountCurrency.value = isSom() ? 'KGS' : 'USD';
  }

  // Количество из того, что ввели (по сумме или напрямую)
  function readQty() {
    const price = parseNum(form.price.value);
    const rate = parseNum(form.rate.value);
    if (mode === 'qty') return parseNum(form.qty.value);
    const amount = parseNum(form.amount.value);
    const amountUsd = form.amountCurrency.value === 'KGS' ? amount / rate : amount;
    return amountUsd / price;
  }

  // Перерисовать подписи и предпросмотр
  function update() {
    const asset = selectedAsset();
    $$('[data-group="side"] button', box).forEach(b => b.classList.toggle('active', b.dataset.value === side));
    $$('[data-group="mode"] button', box).forEach(b => b.classList.toggle('active', b.dataset.value === mode));
    $$('[data-mode]', box).forEach(el => { el.style.display = el.dataset.mode === mode ? '' : 'none'; });
    $$('[data-symbol]', box).forEach(el => { el.textContent = asset.symbol; });
    $('#amountLabel', box).textContent = side === 'buy' ? 'Сколько потратил' : 'Сколько получил';

    const live = livePrice();
    $('#priceHint', box).textContent = live != null
      ? `Сейчас ${asset.symbol} стоит $${formatNumber(live)} (${formatNumber(live * usdRate())} сом)`
      : asset.type === 'stock' && !hasFinnhubKey()
        ? 'Живой цены нет (нужен ключ Finnhub), введи цену вручную'
        : 'Живой цены пока нет, введи вручную';

    const price = parseNum(form.price.value);
    const rate = parseNum(form.rate.value);
    const fee = parseNum(form.fee.value) || 0;
    const qty = readQty();
    const preview = $('#tradePreview', box);

    if (!(qty > 0 && price > 0 && rate > 0)) {
      preview.innerHTML = '<span class="muted">Заполни сумму или количество, цену и курс, и я всё посчитаю.</span>';
      return;
    }

    const sumUsd = qty * price;
    const sumSom = sumUsd * rate;
    let html = row(side === 'buy' ? 'Получишь' : 'Продаёшь', `${formatQty(qty)} ${escapeHtml(asset.symbol)}`)
      + row('Сумма сделки', `${formatSom(sumSom)} · ${formatUsd(sumUsd)}`);

    if (side === 'buy' && live != null) {
      const nowSom = qty * live * usdRate();
      const costSom = sumSom + fee;
      const profit = nowSom - costSom;
      html += row('Сейчас это стоит', `${formatSom(nowSom)} (${formatPercent(costSom ? profit / costSom * 100 : 0)})`, signClass(profit));
    }
    if (side === 'sell') {
      html += row('У тебя есть', `${formatQty(availableQty(asset.id, editing))} ${escapeHtml(asset.symbol)}`);
    }
    preview.innerHTML = html;
  }

  // Переключатели и кнопки «Сейчас»
  box.addEventListener('click', e => {
    const segmentButton = e.target.closest('[data-group] button');
    if (segmentButton) {
      const group = segmentButton.parentElement.dataset.group;
      if (group === 'side') side = segmentButton.dataset.value;
      if (group === 'mode' && segmentButton.dataset.value !== mode) {
        carryOverValue();
        mode = segmentButton.dataset.value;
      }
      update();
    }

    const fillButton = e.target.closest('[data-fill]');
    if (fillButton) {
      if (fillButton.dataset.fill === 'price') {
        if (livePrice() == null) toast('Живой цены пока нет', 'error');
        fillCurrentPrice();
      } else {
        form.rate.value = String(Math.round(usdRate() * 100) / 100);
      }
      update();
    }
  });

  // При переключении «сумма ↔ количество» переносим уже введённое значение
  function carryOverValue() {
    const price = parseNum(form.price.value);
    const rate = parseNum(form.rate.value);
    if (mode === 'sum') {
      const qty = readQty();
      if (qty > 0 && isFinite(qty)) form.qty.value = String(+qty.toPrecision(8));
    } else {
      const qty = parseNum(form.qty.value);
      if (qty > 0 && price > 0) {
        const usd = qty * price;
        const amount = form.amountCurrency.value === 'KGS' ? usd * rate : usd;
        form.amount.value = String(Math.round(amount * 100) / 100);
      }
    }
  }

  form.addEventListener('input', update);
  form.asset.addEventListener('change', () => {
    if (!editing) fillCurrentPrice();
    syncFeeds();
    update();
  });

  form.addEventListener('submit', e => {
    e.preventDefault();
    const asset = selectedAsset();
    const price = parseNum(form.price.value);
    const rate = parseNum(form.rate.value);
    const fee = parseNum(form.fee.value) || 0;
    const qty = readQty();
    const showError = text => { $('#tradeError', box).textContent = text; };

    if (!(price > 0)) return showError(`Укажи цену за 1 ${asset.symbol} в долларах`);
    if (!(rate > 0)) return showError('Укажи курс доллара');
    if (!(qty > 0) || !isFinite(qty)) return showError(mode === 'sum' ? 'Укажи сумму' : 'Укажи количество');
    if (!form.date.value) return showError('Укажи дату');
    if (fee < 0) return showError('Комиссия не может быть отрицательной');
    if (side === 'sell' && qty > availableQty(asset.id, editing) * 1.000001) {
      return showError(`Нельзя продать больше, чем есть (у тебя ${formatQty(availableQty(asset.id, editing))} ${asset.symbol})`);
    }

    const trade = {
      id: editing ? editing.id : makeId(),
      asset: asset.id,
      side,
      qty: +qty.toPrecision(12),
      price,
      rate,
      fee,
      date: form.date.value,
      note: form.note.value.trim(),
      created: editing ? editing.created : Date.now()
    };

    if (editing) profile.trades = profile.trades.map(t => t.id === editing.id ? trade : t);
    else profile.trades.push(trade);
    if (!profile.watchlist.includes(asset.id)) profile.watchlist.push(asset.id);

    saveState();
    closeModal();
    syncFeeds();
    render();
    refreshPositionBox();
    toast(editing ? 'Сделка обновлена' : 'Сделка добавлена');
  });

  update();
}

// Сколько штук актива есть на руках (без учёта сделки, которую сейчас редактируем)
function availableQty(assetId, editingTrade) {
  let qty = 0;
  for (const t of currentProfile().trades) {
    if (t.asset !== assetId || (editingTrade && t.id === editingTrade.id)) continue;
    qty += t.side === 'buy' ? t.qty : -t.qty;
  }
  return Math.max(0, qty);
}
