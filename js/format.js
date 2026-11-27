/*
  Мелкие помощники: поиск элементов, форматирование чисел и дат, запросы, уведомления.
*/

// ---------- DOM ----------
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

function escapeHtml(text) {
  const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return String(text ?? '').replace(/[&<>"']/g, ch => map[ch]);
}

function makeId() {
  return Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-5);
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// "1 000,5" → 1000.5. Пустая строка → NaN
function parseNum(value) {
  if (value == null) return NaN;
  const clean = String(value).replace(/[\s ]/g, '').replace(',', '.');
  return clean === '' ? NaN : Number(clean);
}

// ---------- Даты ----------
function toDateStr(date) {
  const pad = n => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function formatDate(str) {
  if (!str) return '';
  const [y, m, d] = str.split('-');
  return `${d}.${m}.${y}`;
}

function timeAgo(timestamp) {
  const sec = (Date.now() - timestamp) / 1000;
  if (sec < 60) return 'только что';
  if (sec < 3600) return Math.floor(sec / 60) + ' мин назад';
  if (sec < 86400) return Math.floor(sec / 3600) + ' ч назад';
  return Math.floor(sec / 86400) + ' дн назад';
}

// ---------- Числа ----------
const MINUS = '−';
const formatters = {};

function numberFormat(minDigits, maxDigits) {
  const key = minDigits + '_' + maxDigits;
  if (!formatters[key]) {
    formatters[key] = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: minDigits, maximumFractionDigits: maxDigits });
  }
  return formatters[key];
}

const compactFormat = new Intl.NumberFormat('ru-RU', { notation: 'compact', maximumFractionDigits: 1 });

// Сколько знаков после запятой нужно: у дешёвых монет (PEPE, SHIB) их много
function digitsFor(x) {
  const abs = Math.abs(x);
  if (!isFinite(abs) || abs === 0 || abs >= 1) return 2;
  if (abs >= 0.01) return 4;
  return Math.min(10, Math.ceil(-Math.log10(abs)) + 3);
}

function formatNumber(x, digits) {
  if (x == null || !isFinite(x)) return '—';
  if (digits == null) digits = digitsFor(x);
  const text = numberFormat(Math.min(2, digits), digits).format(Math.abs(x));
  return (x < 0 ? MINUS : '') + text;
}

// Суммы в сомах: крупные без копеек
function formatSom(som) {
  if (!isFinite(som)) return '—';
  const abs = Math.abs(som);
  const text = abs >= 1000 ? numberFormat(0, 0).format(abs) : numberFormat(0, 2).format(abs);
  return (som < 0 ? MINUS : '') + text + ' сом';
}

function formatUsd(usd) {
  if (!isFinite(usd)) return '—';
  const abs = Math.abs(usd);
  const text = abs > 0 && abs < 1 ? numberFormat(2, 4).format(abs) : numberFormat(2, 2).format(abs);
  return (usd < 0 ? MINUS : '') + '$' + text;
}

function formatQty(qty) {
  if (!isFinite(qty)) return '—';
  const abs = Math.abs(qty);
  if (abs >= 1000) return numberFormat(0, 2).format(qty);
  if (abs >= 1) return numberFormat(0, 4).format(qty);
  return numberFormat(0, 8).format(qty);
}

function formatPercent(x) {
  if (x == null || !isFinite(x)) return '—';
  const sign = x > 0.0049 ? '+' : x < -0.0049 ? MINUS : '';
  return sign + numberFormat(2, 2).format(Math.abs(x)) + '%';
}

function formatCompact(x) {
  return compactFormat.format(x);
}

// 'up', 'down' или '' — для цвета
function signClass(x) {
  if (x > 1e-9) return 'up';
  if (x < -1e-9) return 'down';
  return '';
}

// ---------- Сеть ----------
// fetch с таймаутом, сразу возвращает JSON
async function fetchJson(url, timeoutMs = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

// ---------- Уведомления ----------
function toast(message, type) {
  const el = document.createElement('div');
  el.className = 'toast' + (type === 'error' ? ' toast-error' : '');
  el.textContent = message;
  $('#toasts').appendChild(el);
  setTimeout(() => el.remove(), 3200);
}
