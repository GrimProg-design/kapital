/*
  Живое обновление цифр без перерисовки страницы.

  В HTML ставим атрибут data-live="ключ", например:
    <b data-live="price:c:BTC"></b>   — цена биткоина
    <b data-live="total"></b>         — сколько всего денег
  Когда приходит новая цена, refreshLive() пересчитывает портфель и обновляет текст этих элементов.
*/

// Возвращает { text, sign } для ключа. sign — 'up' / 'down' / '' (для цвета)
function liveValue(key, portfolio) {
  const colon = key.indexOf(':');
  const kind = colon < 0 ? key : key.slice(0, colon);
  const id = colon < 0 ? null : key.slice(colon + 1);

  const live = id ? prices[id] : null;
  const pos = id ? portfolio.positions[id] : null;
  const total = portfolio.total;

  switch (kind) {
    // --- цена и рынок ---
    case 'price':  return { text: formatPrice(live?.price) };
    case 'price2': return { text: formatPriceOther(live?.price) };
    case 'change': return live?.change != null ? { text: formatPercent(live.change), sign: signClass(live.change) } : { text: '—', sign: '' };
    case 'high':   return { text: live?.high ? formatPrice(live.high) : '—' };
    case 'low':    return { text: live?.low ? formatPrice(live.low) : '—' };
    case 'open':   return { text: live?.open ? formatPrice(live.open) : '—' };
    case 'ref':    return { text: live?.ref ? formatPrice(live.ref) : '—' };
    case 'volume': return { text: live?.volume ? '$' + formatCompact(live.volume) : '—' };

    // --- моя позиция по активу ---
    case 'value':   return { text: pos ? money(pos.valueUsd, pos.valueSom) : '—' };
    case 'cost':    return { text: pos ? money(pos.costUsd, pos.costSom) : '—' };
    case 'qty':     return { text: pos ? formatQty(pos.qty) + ' ' + ASSETS[id].symbol : '—' };
    case 'avg':     return { text: pos && pos.qty > 0 ? (isSom() ? formatNumber(pos.avgSom) + ' сом' : '$' + formatNumber(pos.avgUsd)) : '—' };
    case 'profit':  return pos ? { text: moneySigned(pos.profitUsd, pos.profitSom) + '  (' + formatPercent(profitPercentOf(pos)) + ')', sign: signClass(profitOf(pos)) } : { text: '—', sign: '' };
    case 'profitAbs': return pos ? { text: moneySigned(pos.profitUsd, pos.profitSom), sign: signClass(profitOf(pos)) } : { text: '—', sign: '' };
    case 'profitPct': return pos ? { text: formatPercent(profitPercentOf(pos)), sign: signClass(profitOf(pos)) } : { text: '—', sign: '' };
    case 'share':   return { text: pos && total.valueUsd > 0 ? numberFormat(0, 1).format(pos.valueUsd / total.valueUsd * 100) + '%' : '—' };
    case 'realized': {
      if (!pos) return { text: '—', sign: '' };
      const value = isSom() ? pos.realizedSom : pos.realizedUsd;
      return { text: moneySigned(pos.realizedUsd, pos.realizedSom), sign: signClass(value) };
    }

    // --- одна сделка: сколько эта покупка стоит сейчас ---
    case 'trade': return tradeNowValue(portfolio.tradesById[id]);

    // --- весь портфель ---
    case 'total': return { text: money(total.valueUsd, total.valueSom) };
    case 'totalProfit': {
      const cost = isSom() ? total.costSom : total.costUsd;
      const profit = profitOf(total);
      return { text: moneySigned(total.profitUsd, total.profitSom) + '  (' + formatPercent(cost ? profit / cost * 100 : 0) + ')', sign: signClass(profit) };
    }
    case 'invested': return { text: money(total.costUsd, total.costSom) };
    case 'day': {
      const before = total.valueUsd - total.dayUsd;
      const pct = before > 0 ? ' · ' + formatPercent(total.dayUsd / before * 100) : '';
      return { text: moneySigned(total.dayUsd) + pct, sign: signClass(total.dayUsd) };
    }
    case 'totalRealized': {
      const value = isSom() ? total.realizedSom : total.realizedUsd;
      return { text: moneySigned(total.realizedUsd, total.realizedSom), sign: signClass(value) };
    }
    case 'rate': return { text: numberFormat(2, 2).format(usdRate()) + ' сом' };
  }
  return null;
}

function tradeNowValue(trade) {
  if (!trade || trade.side !== 'buy') return { text: '' };
  const live = prices[trade.asset];
  if (!live || live.price == null) return { text: '' };

  const fee = Number(trade.fee) || 0;
  const rate = Number(trade.rate) || usdRate();
  const nowUsd = trade.qty * live.price;
  const nowSom = nowUsd * usdRate();
  const costUsd = trade.qty * trade.price + fee / rate;
  const costSom = trade.qty * trade.price * rate + fee;

  const profit = isSom() ? nowSom - costSom : nowUsd - costUsd;
  const cost = isSom() ? costSom : costUsd;
  return { text: 'сейчас ' + money(nowUsd, nowSom) + ' · ' + formatPercent(cost ? profit / cost * 100 : 0), sign: signClass(profit) };
}

// Обновить все [data-live] на странице
function refreshLive() {
  const portfolio = calcPortfolio();

  for (const el of $$('[data-live]')) {
    const key = el.dataset.live;
    const result = liveValue(key, portfolio);
    if (!result) continue;

    if (el.textContent !== result.text) {
      if (key.startsWith('price:')) flashPrice(el, key.slice(6));
      el.textContent = result.text;
    }
    if ('sign' in result) {
      el.classList.toggle('up', result.sign === 'up');
      el.classList.toggle('down', result.sign === 'down');
    }
  }

  // Ползунок «мин—макс за день» у акций
  for (const el of $$('[data-range]')) {
    const live = prices[el.dataset.range];
    if (live && live.high > live.low) {
      const pos = (live.price - live.low) / (live.high - live.low) * 100;
      el.style.setProperty('--pos', Math.max(0, Math.min(100, pos)) + '%');
    }
  }

  renderConnectionStatus();
}

// Зелёная/красная вспышка, когда цена поменялась
function flashPrice(el, assetId) {
  const newPrice = prices[assetId]?.price;
  const oldPrice = Number(el.dataset.lastPrice);
  if (oldPrice && newPrice && newPrice !== oldPrice) {
    el.classList.remove('flash-up', 'flash-down');
    void el.offsetWidth; // перезапуск анимации
    el.classList.add(newPrice > oldPrice ? 'flash-up' : 'flash-down');
  }
  if (newPrice) el.dataset.lastPrice = newPrice;
}

// Цены могут приходить десятки раз в секунду — обновляем экран не чаще ~2 раз в секунду
let refreshQueued = false;
let lastRefresh = 0;
function scheduleRefresh() {
  if (refreshQueued) return;
  refreshQueued = true;
  const wait = Math.max(0, 450 - (Date.now() - lastRefresh));
  setTimeout(() => {
    requestAnimationFrame(() => {
      refreshQueued = false;
      lastRefresh = Date.now();
      refreshLive();
    });
  }, wait);
}
