/*
  Настройки проекта: адреса сервисов, частота обновлений, списки активов.
  Чтобы добавить монету или компанию в стандартный список — допиши строку в CRYPTO_LIST или STOCK_LIST.
*/

const API = {
  binance: 'https://data-api.binance.vision',      // цены крипты (публичный, без ключа)
  binanceWs: 'wss://data-stream.binance.vision',   // крипта в реальном времени
  finnhub: 'https://finnhub.io/api/v1',            // акции и новости (нужен бесплатный ключ)
  finnhubWs: 'wss://ws.finnhub.io',                // акции в реальном времени
  coingecko: 'https://api.coingecko.com/api/v3',   // запасной источник для крипты
  rate: 'https://open.er-api.com/v6/latest/USD',   // курс доллара к сому
  rateBackup: 'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json',
  tradingView: 'https://s3.tradingview.com/external-embedding/'
};

const STORAGE_KEY = 'kapital_v1';
const DEFAULT_RATE = 87.4; // курс на случай, если интернет-курс не загрузился
const DEFAULT_WATCHLIST = ['c:BTC', 'c:ETH', 'c:TON', 's:AAPL', 's:NVDA', 's:TSLA'];

// Как часто обновлять данные (в миллисекундах)
const REFRESH = {
  crypto: 30 * 1000,
  stocks: 25 * 1000,
  sparklines: 10 * 60 * 1000,
  rate: 30 * 60 * 1000
};

// Цвета для круговой диаграммы
const CHART_COLORS = ['#3d7f62', '#d39b3a', '#c6705c', '#6c8aa8', '#9a7fb8', '#5aa6a2', '#b08a5a', '#9e9e96'];

// [тикер, название, id на CoinGecko]
const CRYPTO_LIST = [
  ['BTC', 'Bitcoin', 'bitcoin'],
  ['ETH', 'Ethereum', 'ethereum'],
  ['USDT', 'Tether (доллар)', 'tether'],
  ['SOL', 'Solana', 'solana'],
  ['BNB', 'BNB', 'binancecoin'],
  ['XRP', 'XRP', 'ripple'],
  ['TON', 'Toncoin', 'the-open-network'],
  ['DOGE', 'Dogecoin', 'dogecoin'],
  ['ADA', 'Cardano', 'cardano'],
  ['TRX', 'TRON', 'tron'],
  ['AVAX', 'Avalanche', 'avalanche-2'],
  ['LINK', 'Chainlink', 'chainlink'],
  ['DOT', 'Polkadot', 'polkadot'],
  ['LTC', 'Litecoin', 'litecoin'],
  ['BCH', 'Bitcoin Cash', 'bitcoin-cash'],
  ['SHIB', 'Shiba Inu', 'shiba-inu'],
  ['PEPE', 'Pepe', 'pepe'],
  ['SUI', 'Sui', 'sui'],
  ['NEAR', 'NEAR Protocol', 'near'],
  ['APT', 'Aptos', 'aptos'],
  ['ATOM', 'Cosmos', 'cosmos'],
  ['XLM', 'Stellar', 'stellar'],
  ['UNI', 'Uniswap', 'uniswap'],
  ['ARB', 'Arbitrum', 'arbitrum'],
  ['OP', 'Optimism', 'optimism'],
  ['ETC', 'Ethereum Classic', 'ethereum-classic'],
  ['FIL', 'Filecoin', 'filecoin'],
  ['HBAR', 'Hedera', 'hedera-hashgraph'],
  ['INJ', 'Injective', 'injective-protocol'],
  ['NOT', 'Notcoin', 'notcoin'],
  ['WIF', 'dogwifhat', 'dogwifcoin'],
  ['TRUMP', 'Official Trump', 'official-trump']
];

// [тикер, название, биржа для графика TradingView]
const STOCK_LIST = [
  ['AAPL', 'Apple', 'NASDAQ'],
  ['MSFT', 'Microsoft', 'NASDAQ'],
  ['NVDA', 'NVIDIA', 'NASDAQ'],
  ['TSLA', 'Tesla', 'NASDAQ'],
  ['AMZN', 'Amazon', 'NASDAQ'],
  ['GOOGL', 'Alphabet (Google)', 'NASDAQ'],
  ['META', 'Meta (Facebook)', 'NASDAQ'],
  ['NFLX', 'Netflix', 'NASDAQ'],
  ['AMD', 'AMD', 'NASDAQ'],
  ['INTC', 'Intel', 'NASDAQ'],
  ['AVGO', 'Broadcom', 'NASDAQ'],
  ['PLTR', 'Palantir', 'NASDAQ'],
  ['COIN', 'Coinbase', 'NASDAQ'],
  ['MSTR', 'Strategy (MicroStrategy)', 'NASDAQ'],
  ['PYPL', 'PayPal', 'NASDAQ'],
  ['ABNB', 'Airbnb', 'NASDAQ'],
  ['SBUX', 'Starbucks', 'NASDAQ'],
  ['PEP', 'PepsiCo', 'NASDAQ'],
  ['SHOP', 'Shopify', 'NASDAQ'],
  ['QQQ', 'Invesco QQQ (Nasdaq-100)', 'NASDAQ'],
  ['SPY', 'SPDR S&P 500 ETF', 'AMEX'],
  ['UBER', 'Uber', 'NYSE'],
  ['BABA', 'Alibaba', 'NYSE'],
  ['KO', 'Coca-Cola', 'NYSE'],
  ['MCD', "McDonald's", 'NYSE'],
  ['NKE', 'Nike', 'NYSE'],
  ['DIS', 'Disney', 'NYSE'],
  ['JPM', 'JPMorgan Chase', 'NYSE'],
  ['V', 'Visa', 'NYSE'],
  ['MA', 'Mastercard', 'NYSE'],
  ['ORCL', 'Oracle', 'NYSE'],
  ['SPOT', 'Spotify', 'NYSE'],
  ['BRK.B', 'Berkshire Hathaway B', 'NYSE'],
  ['WMT', 'Walmart', '']
];
