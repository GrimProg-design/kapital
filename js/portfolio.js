/*
  Расчёт портфеля по методу средней цены.

  Для каждой позиции храним себестоимость и в долларах, и в сомах (по курсу на день сделки).
  Поэтому прибыль в сомах честно учитывает и рост актива, и изменение курса доллара.
*/

function calcPortfolio() {
  const trades = sortTradesOldFirst(currentProfile().trades);
  const positions = {};
  const tradesById = {};

  // 1. Проходим сделки по порядку и считаем количество и себестоимость
  for (const t of trades) {
    tradesById[t.id] = t;

    if (!positions[t.asset]) {
      positions[t.asset] = { asset: t.asset, qty: 0, costUsd: 0, costSom: 0, realizedUsd: 0, realizedSom: 0, count: 0 };
    }
    const p = positions[t.asset];
    p.count++;

    const fee = Number(t.fee) || 0;
    const rate = Number(t.rate) || usdRate();

    if (t.side === 'buy') {
      p.qty += t.qty;
      p.costUsd += t.qty * t.price + fee / rate;
      p.costSom += t.qty * t.price * rate + fee;
    } else {
      if (p.qty <= 0) continue;
      const soldQty = Math.min(t.qty, p.qty);
      const part = soldQty / p.qty;              // какую долю позиции продали
      const soldCostUsd = p.costUsd * part;
      const soldCostSom = p.costSom * part;

      p.realizedUsd += soldQty * t.price - fee / rate - soldCostUsd;
      p.realizedSom += soldQty * t.price * rate - fee - soldCostSom;
      p.qty -= soldQty;
      p.costUsd -= soldCostUsd;
      p.costSom -= soldCostSom;
    }
  }

  // 2. Считаем текущую стоимость по живым ценам
  const rate = usdRate();
  const total = { valueUsd: 0, valueSom: 0, costUsd: 0, costSom: 0, realizedUsd: 0, realizedSom: 0, dayUsd: 0, held: 0, noPrice: 0 };

  for (const p of Object.values(positions)) {
    if (p.qty < 1e-12) { p.qty = 0; p.costUsd = 0; p.costSom = 0; }

    const live = prices[p.asset];
    if (live && live.price != null) {
      p.valueUsd = p.qty * live.price;
      p.dayUsd = live.ref ? p.qty * (live.price - live.ref) : 0; // изменение за сутки
    } else {
      // живой цены нет — считаем по цене покупки
      p.valueUsd = p.costUsd;
      p.dayUsd = 0;
      if (p.qty > 0) total.noPrice++;
    }
    p.valueSom = p.valueUsd * rate;
    p.profitUsd = p.valueUsd - p.costUsd;
    p.profitSom = p.valueSom - p.costSom;
    p.avgUsd = p.qty > 0 ? p.costUsd / p.qty : 0;
    p.avgSom = p.qty > 0 ? p.costSom / p.qty : 0;

    if (p.qty > 0) {
      total.held++;
      total.valueUsd += p.valueUsd;
      total.valueSom += p.valueSom;
      total.costUsd += p.costUsd;
      total.costSom += p.costSom;
      total.dayUsd += p.dayUsd;
    }
    total.realizedUsd += p.realizedUsd;
    total.realizedSom += p.realizedSom;
  }
  total.profitUsd = total.valueUsd - total.costUsd;
  total.profitSom = total.valueSom - total.costSom;

  return { positions, total, tradesById };
}

// Позиции, которые сейчас есть на руках, от самой дорогой к дешёвой
function heldPositions(portfolio) {
  return Object.values(portfolio.positions)
    .filter(p => p.qty > 0)
    .sort((a, b) => b.valueUsd - a.valueUsd);
}

// Прибыль и % прибыли в выбранной валюте
function profitOf(item) {
  return isSom() ? item.profitSom : item.profitUsd;
}
function profitPercentOf(item) {
  const cost = isSom() ? item.costSom : item.costUsd;
  return cost > 0 ? profitOf(item) / cost * 100 : 0;
}

function sortTradesOldFirst(list) {
  return [...list].sort((a, b) => (a.date || '').localeCompare(b.date || '') || (a.created || 0) - (b.created || 0));
}
function sortTradesNewFirst(list) {
  return sortTradesOldFirst(list).reverse();
}

// ---------- Форматирование денег в выбранной валюте ----------
// usd и som передаём оба, потому что себестоимость в сомах считается по курсу на день покупки
function money(usd, som) {
  if (som == null) som = usd * usdRate();
  return isSom() ? formatSom(som) : formatUsd(usd);
}

function moneySigned(usd, som) {
  if (som == null) som = usd * usdRate();
  const value = isSom() ? som : usd;
  return (value > 0.004 ? '+' : '') + money(usd, som);
}

function formatPrice(usd) {
  if (usd == null || !isFinite(usd)) return '—';
  if (!isSom()) return '$' + formatNumber(usd);
  const som = usd * usdRate();
  return (Math.abs(som) >= 1000 ? numberFormat(0, 0).format(som) : formatNumber(som)) + ' сом';
}

// Цена во второй валюте (мелким текстом)
function formatPriceOther(usd) {
  if (usd == null || !isFinite(usd)) return '';
  return isSom() ? '$' + formatNumber(usd) : formatNumber(usd * usdRate()) + ' сом';
}
