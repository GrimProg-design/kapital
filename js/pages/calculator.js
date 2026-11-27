/*
  Страница «Калькулятор».

  Каждый калькулятор — это объект:
    title       — название вкладки
    description — пояснение
    form()      — HTML полей
    result(src) — HTML результата (src — id поля, которое только что изменили)
  Чтобы добавить новый калькулятор, допиши объект в CALCULATORS.
*/

// ---------- Помощники для форм ----------
function numberField(id, label, placeholder = '', value = '') {
  return `<label class="field"><span>${label}</span>
    <input id="${id}" inputmode="decimal" placeholder="${placeholder}" value="${value}"></label>`;
}

function valueOf(id) {
  return parseNum($('#' + id)?.value);
}

function currentRateText() {
  return String(Math.round(usdRate() * 100) / 100);
}

// Кнопки «подставить текущую цену» из списка «Слежу»
function pricePrefill(targetId) {
  const ids = currentProfile().watchlist.filter(id => ASSETS[id] && prices[id]?.price != null).slice(0, 10);
  if (!ids.length) return '';
  const chips = ids.map(id =>
    `<button type="button" class="chip" data-prefill="${targetId}" data-id="${id}">${escapeHtml(ASSETS[id].symbol)}</button>`
  ).join('');
  return `<div class="prefill"><span>Подставить текущую цену:</span>${chips}</div>`;
}

function moneyIn(value, currency) {
  return currency === 'KGS' ? formatSom(value) : formatUsd(value);
}

// Строки для калькулятора усреднения
let averageRows = [{ price: '', sum: '' }, { price: '', sum: '' }];

// ---------- Калькуляторы ----------
const CALCULATORS = {

  trade: {
    title: 'Сделка',
    description: 'Вложил сумму по одной цене, продал по другой. Сколько заработал?',
    form: () => `
      <div class="row-2-narrow">
        ${numberField('t_amount', 'Вкладываю', '1000', '1000')}
        <label class="field"><span>Валюта</span>
          <select id="t_currency"><option value="KGS">сом</option><option value="USD">$</option></select></label>
      </div>
      <div class="row-2">
        ${numberField('t_buy', 'Цена покупки, $', 'например 90000')}
        ${numberField('t_sell', 'Цена продажи, $', 'например 100000')}
      </div>
      ${pricePrefill('t_buy')}
      <div class="row-2">
        ${numberField('t_fee', 'Комиссия за сделку, %', '0.1', '0.1')}
        ${numberField('t_rate', 'Курс $, сом', '', currentRateText())}
      </div>`,
    result: () => {
      const amount = valueOf('t_amount');
      const buy = valueOf('t_buy');
      const sell = valueOf('t_sell');
      const fee = (valueOf('t_fee') || 0) / 100;
      const rate = valueOf('t_rate') || usdRate();
      const currency = $('#t_currency').value;
      if (!(amount > 0 && buy > 0 && sell > 0)) return null;

      const amountUsd = currency === 'KGS' ? amount / rate : amount;
      const qty = amountUsd * (1 - fee) / buy;             // комиссия при покупке
      const backUsd = qty * sell * (1 - fee);              // комиссия при продаже
      const back = currency === 'KGS' ? backUsd * rate : backUsd;
      const profit = back - amount;

      return `
        <div class="muted small">Прибыль</div>
        <div class="result-big ${signClass(profit)}">${profit > 0 ? '+' : ''}${moneyIn(profit, currency)}</div>
        ${row('Доходность', formatPercent(profit / amount * 100), signClass(profit))}
        ${row('Получишь при продаже', moneyIn(back, currency))}
        ${row('Купишь штук', formatQty(qty))}
        ${row('Цена безубытка (с комиссией)', '$' + formatNumber(buy / ((1 - fee) * (1 - fee))))}
        ${row('Рост цены', formatPercent((sell / buy - 1) * 100))}`;
    }
  },

  percent: {
    title: 'Проценты',
    description: 'На сколько выросло, сколько процентов от числа, сколько нужно отбить после падения.',
    form: () => `
      <div class="row-2">${numberField('p_from', 'Было', '100')}${numberField('p_to', 'Стало', '125')}</div>
      <div id="p_result1" class="preview"></div>
      <div class="row-2">${numberField('p_pct', 'Процент, %', '15')}${numberField('p_num', 'От числа', '2000')}</div>
      <div id="p_result2" class="preview"></div>
      ${numberField('p_drop', 'Упало на, %', '30')}
      <div id="p_result3" class="preview"></div>`,
    result: () => {
      const from = valueOf('p_from'), to = valueOf('p_to');
      const pct = valueOf('p_pct'), n = valueOf('p_num');
      const drop = valueOf('p_drop');

      $('#p_result1').innerHTML = from && isFinite(to)
        ? row('Изменение', formatPercent((to - from) / from * 100), signClass(to - from)) + row('Разница', formatNumber(to - from))
        : '<span class="muted">Введи «было» и «стало»</span>';

      $('#p_result2').innerHTML = isFinite(pct) && isFinite(n)
        ? row(`${formatNumber(pct)}% от ${formatNumber(n)}`, formatNumber(n * pct / 100))
          + row(`${formatNumber(n)} + ${formatNumber(pct)}%`, formatNumber(n * (1 + pct / 100)))
          + row(`${formatNumber(n)} − ${formatNumber(pct)}%`, formatNumber(n * (1 - pct / 100)))
        : '<span class="muted">Введи процент и число</span>';

      $('#p_result3').innerHTML = drop > 0 && drop < 100
        ? row('Чтобы вернуться в ноль, нужен рост', formatPercent((1 / (1 - drop / 100) - 1) * 100), 'up')
        : '<span class="muted">Например: упало на 50%, значит нужно +100%, чтобы отбить</span>';

      return '<span class="muted">Результаты прямо под полями слева</span>';
    }
  },

  target: {
    title: 'Цель',
    description: 'По какой цене продавать, чтобы получить нужную прибыль.',
    form: () => `
      <div class="row-2">${numberField('g_avg', 'Моя цена покупки, $', 'например 60000')}${numberField('g_now', 'Текущая цена, $')}</div>
      ${pricePrefill('g_now')}
      <div class="row-2">${numberField('g_pct', 'Хочу прибыль, %', '20', '20')}${numberField('g_invested', 'Вложил, сом', '1000', '1000')}</div>
      ${numberField('g_fee', 'Комиссия при продаже, %', '0.1', '0.1')}`,
    result: () => {
      const avg = valueOf('g_avg');
      const now = valueOf('g_now');
      const want = (valueOf('g_pct') || 0) / 100;
      const invested = valueOf('g_invested');
      const fee = (valueOf('g_fee') || 0) / 100;
      if (!(avg > 0)) return null;

      const target = avg * (1 + want) / (1 - fee);
      let html = `<div class="muted small">Продавать по цене</div><div class="result-big">$${formatNumber(target)}</div>`;
      if (now > 0) {
        html += row('Нужно вырасти от текущей', formatPercent((target / now - 1) * 100), signClass(target - now));
        html += row('Сейчас ты в', formatPercent((now * (1 - fee) / avg - 1) * 100), signClass(now * (1 - fee) - avg));
      }
      if (invested > 0) {
        html += row('Прибыль при цели', formatSom(invested * want), 'up');
        html += row('Получишь всего', formatSom(invested * (1 + want)));
      }
      return html + row('Безубыток с комиссией', '$' + formatNumber(avg / (1 - fee)));
    }
  },

  average: {
    title: 'Усреднение',
    description: 'Покупал несколько раз по разной цене? Посчитаю среднюю цену и сколько докупить.',
    form: () => `
      <div id="avgRows" class="form" style="gap:8px"></div>
      <button type="button" class="btn btn-ghost btn-sm" data-action="avg-add" style="align-self:flex-start">${ICONS.plus}Ещё покупка</button>
      <div class="row-2">${numberField('a_now', 'Текущая цена, $')}${numberField('a_target', 'Хочу среднюю цену, $')}</div>
      ${pricePrefill('a_now')}
      ${numberField('a_buyAt', 'Докупать буду по цене, $')}`,
    result: () => {
      let spent = 0, qty = 0;
      for (const r of averageRows) {
        const price = parseNum(r.price), sum = parseNum(r.sum);
        if (price > 0 && sum > 0) { spent += sum; qty += sum / price; }
      }
      if (!(qty > 0)) return null;

      const avg = spent / qty;
      const now = valueOf('a_now');
      const target = valueOf('a_target');
      const buyAt = valueOf('a_buyAt') || now;

      let html = `<div class="muted small">Средняя цена</div><div class="result-big">$${formatNumber(avg)}</div>`
        + row('Вложено всего', formatUsd(spent))
        + row('Количество', formatQty(qty));

      if (now > 0) {
        const profit = qty * now - spent;
        html += row('Сейчас стоит', formatUsd(qty * now));
        html += row('Прибыль', formatUsd(profit) + ' (' + formatPercent(profit / spent * 100) + ')', signClass(profit));
      }
      if (target > 0 && buyAt > 0) {
        if (buyAt < target && target < avg) {
          // (spent + x) / (qty + x / buyAt) = target  →  x = (target·qty − spent) / (1 − target/buyAt)
          const extra = (target * qty - spent) / (1 - target / buyAt);
          html += row(`Чтобы средняя стала $${formatNumber(target)}, докупи на`, formatUsd(extra) + ' ≈ ' + formatSom(extra * usdRate()), 'up');
        } else {
          html += row('Докупка', '<span class="muted">цена докупки должна быть ниже желаемой средней, а она — ниже текущей средней</span>');
        }
      }
      return html;
    }
  },

  compound: {
    title: 'Сложный процент',
    description: 'Как вырастут деньги, если регулярно докладывать и получать процент.',
    form: () => `
      <div class="row-2">${numberField('c_start', 'Стартовая сумма, сом', '10000', '10000')}${numberField('c_monthly', 'Докладываю в месяц, сом', '5000', '5000')}</div>
      <div class="row-2">${numberField('c_rate', 'Доходность в год, %', '15', '15')}${numberField('c_years', 'Сколько лет', '5', '5')}</div>`,
    result: () => {
      const start = valueOf('c_start') || 0;
      const monthly = valueOf('c_monthly') || 0;
      const yearRate = (valueOf('c_rate') || 0) / 100;
      const years = Math.min(50, Math.floor(valueOf('c_years') || 0));
      if (!(years > 0) || (start <= 0 && monthly <= 0)) return null;

      const monthRate = Math.pow(1 + yearRate, 1 / 12) - 1;
      let balance = start, invested = start;
      const byYear = [];
      for (let month = 1; month <= years * 12; month++) {
        balance = balance * (1 + monthRate) + monthly;
        invested += monthly;
        if (month % 12 === 0) byYear.push({ year: month / 12, balance, invested });
      }

      const max = byYear[byYear.length - 1].balance || 1;
      const bars = byYear.slice(0, 15).map(y => `
        <div class="bar"><span>${y.year} г.</span>
          <div><i style="width:${y.invested / max * 100}%"></i><i style="width:${Math.max(0, y.balance - y.invested) / max * 100}%"></i></div>
          <b>${formatSom(y.balance)}</b></div>`).join('');
      const yearsWord = years === 1 ? 'год' : years < 5 ? 'года' : 'лет';

      return `<div class="muted small">Через ${years} ${yearsWord}</div><div class="result-big">${formatSom(balance)}</div>
        ${row('Вложишь', formatSom(invested))}
        ${row('Заработаешь на процентах', formatSom(balance - invested), 'up')}
        <div class="bars">${bars}</div>`;
    }
  },

  convert: {
    title: 'Конвертер',
    description: 'Сом ↔ доллар ↔ монеты или акции по живому курсу.',
    form: () => {
      const options = currentProfile().watchlist.filter(id => ASSETS[id])
        .map(id => `<option value="${id}">${escapeHtml(ASSETS[id].symbol)} — ${escapeHtml(ASSETS[id].name)}</option>`).join('');
      return `
        <label class="field"><span>Актив</span><select id="v_asset">${options}</select></label>
        ${numberField('v_som', 'Сом', '1000', '1000')}
        ${numberField('v_usd', 'Доллары')}
        ${numberField('v_qty', 'Количество')}
        ${numberField('v_rate', 'Курс $, сом', '', currentRateText())}`;
    },
    result: (source) => {
      const id = $('#v_asset')?.value;
      if (!id) return '<span class="muted">Сначала добавь активы в «Слежу»</span>';
      const price = prices[id]?.price;
      if (price == null) return '<span class="muted">Нет живой цены для этого актива</span>';

      const rate = valueOf('v_rate') || usdRate();
      const setField = (fieldId, v) => { if (isFinite(v)) $('#' + fieldId).value = String(+v.toPrecision(10)); };
      const round2 = v => Math.round(v * 100) / 100;
      let som = valueOf('v_som'), usd = valueOf('v_usd'), qty = valueOf('v_qty');

      // Пересчитываем остальные поля от того, которое изменили
      if (source === 'v_usd') {
        som = usd * rate; qty = usd / price;
        setField('v_som', round2(som)); setField('v_qty', qty);
      } else if (source === 'v_qty') {
        usd = qty * price; som = usd * rate;
        setField('v_usd', round2(usd)); setField('v_som', round2(som));
      } else {
        usd = som / rate; qty = usd / price;
        setField('v_usd', round2(usd)); setField('v_qty', qty);
      }

      const symbol = escapeHtml(ASSETS[id].symbol);
      return `<div class="muted small">1 ${symbol} сейчас</div><div class="result-big">$${formatNumber(price)}</div>
        ${row('В сомах', formatNumber(price * rate) + ' сом')}
        ${row(`${formatSom(som)} это`, `${formatQty(qty)} ${symbol}`)}
        ${row('Курс доллара', numberFormat(2, 2).format(rate) + ' сом')}`;
    }
  }
};

// ---------- Страница ----------
function renderCalculatorPage() {
  const calc = CALCULATORS[ui.calcTab];
  const tabs = Object.entries(CALCULATORS).map(([key, c]) =>
    `<button data-calc-tab="${key}" class="${key === ui.calcTab ? 'active' : ''}">${c.title}</button>`
  ).join('');

  return `
    <div class="tabs">${tabs}</div>
    <div class="calc-grid">
      <section class="card">
        <div class="card-header"><h3>${calc.title}</h3></div>
        <p class="calc-desc">${calc.description}</p>
        <div id="calcForm" class="form">${calc.form()}</div>
      </section>
      <section class="card">
        <div class="card-header"><h3>Результат</h3></div>
        <div class="result" id="calcResult"></div>
      </section>
    </div>`;
}

function drawAverageRows() {
  const container = $('#avgRows');
  if (!container) return;
  container.innerHTML = averageRows.map((r, i) => `
    <div class="avg-row">
      <i>${i + 1}</i>
      <input data-avg-row="${i}" data-avg-field="price" inputmode="decimal" placeholder="Цена, $" value="${escapeHtml(r.price)}">
      <input data-avg-row="${i}" data-avg-field="sum" inputmode="decimal" placeholder="Сумма, $" value="${escapeHtml(r.sum)}">
      <button type="button" class="icon-btn icon-btn-sm" data-action="avg-remove" data-index="${i}">${ICONS.close}</button>
    </div>`).join('');
}

// Пересчитать открытый калькулятор
function runCalculator(source) {
  if (ui.calcTab === 'average' && !$('#avgRows')?.children.length) drawAverageRows();
  const output = $('#calcResult');
  if (!output) return;
  const html = CALCULATORS[ui.calcTab].result(source);
  output.innerHTML = html == null
    ? '<div class="result-empty">Заполни поля слева, и результат появится здесь.</div>'
    : html;
}
