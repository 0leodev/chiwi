import https from 'node:https';

const BCV_URL = 'https://www.bcv.org.ve/';
const CURRENCIES = {
  USD: 'dolar',
  EUR: 'euro',
  CNY: 'yuan',
  TRY: 'lira',
  RUB: 'rublo',
};

function fetchHtml(url, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      {
        // The BCV server omits its intermediate certificate, so the chain
        // cannot be verified with the default CA store.
        rejectUnauthorized: false,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; bcv-converter/1.0)',
          Accept: 'text/html',
        },
      },
      (res) => {
        if (res.statusCode !== 200) {
          res.resume();
          reject(new Error(`bcv.org.ve responded with HTTP ${res.statusCode}`));
          return;
        }
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          body += chunk;
        });
        res.on('end', () => resolve(body));
      },
    );
    req.setTimeout(timeoutMs, () => {
      req.destroy(new Error('bcv.org.ve request timed out'));
    });
    req.on('error', reject);
  });
}

function parseRate(html, elementId) {
  const match = html.match(
    new RegExp(`id="${elementId}"[\\s\\S]{0,1200}?<strong[^>]*>\\s*([\\d.,]+)\\s*</strong>`),
  );
  if (!match) return null;
  const value = Number.parseFloat(match[1].replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(value) && value > 0 ? value : null;
}

function parseEffectiveDate(html) {
  const match = html.match(
    /class="date-display-single"[^>]*content="(\d{4}-\d{2}-\d{2})T/,
  ) ?? html.match(/content="(\d{4}-\d{2}-\d{2})T[^"]*"[^>]*class="date-display-single"/);
  return match ? match[1] : null;
}

export function parseBcvHtml(html, now = new Date()) {
  const rates = {};
  for (const [code, id] of Object.entries(CURRENCIES)) {
    const rate = parseRate(html, id);
    if (rate !== null) rates[code] = rate;
  }
  if (Object.keys(rates).length === 0) {
    throw new Error('bcv.org.ve returned no valid currency rates');
  }
  return {
    rates,
    effectiveDate: parseEffectiveDate(html) ?? now.toISOString().slice(0, 10),
    updatedAt: now.toISOString(),
    source: 'bcv.org.ve',
    isPartial: Object.keys(rates).length < Object.keys(CURRENCIES).length,
  };
}

export default async function handler(_req, res) {
  try {
    const html = await fetchHtml(BCV_URL);
    const snapshot = parseBcvHtml(html);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
    res.status(200).json(snapshot);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.status(502).json({ error: `Unable to fetch official BCV rates: ${message}` });
  }
}
