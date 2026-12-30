import express from 'express';
import cors from 'cors';

const app = express();

app.use(cors({ origin: '*', methods: ['GET', 'POST', 'OPTIONS'], allowedHeaders: ['Content-Type'] }));
app.options('*', cors());
app.use(express.json());

const PORT = process.env.PORT || 3000;
const ADMIN_PASS = process.env.ADMIN_PASS || 'Moga2001Moga';

let config = {
  rate: Number(process.env.DEFAULT_RATE) || 1500,
  delivery: Number(process.env.DEFAULT_DELIVERY) || 5000
};

async function resolveUrl(url) {
  const headersList = [
    {
      'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'ar,en-US;q=0.9,en;q=0.8'
    },
    {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.9,ar;q=0.8'
    }
  ];

  for (const headers of headersList) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);
      const res = await fetch(url, { redirect: 'follow', signal: controller.signal, headers });
      clearTimeout(timer);
      const html = await res.text();
      return { finalUrl: res.url || url, status: res.status, html };
    } catch {
      // جرّب الهيدر الثاني
    }
  }

  return { finalUrl: url, status: 0, html: '' };
}

function extractFromHtml(html) {
  if (!html) return { title: '', pricesUsd: [], items: [] };

  const titleMatch =
    html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i) ||
    html.match(/<title[^>]*>([^<]+)<\/title>/i);
  const title = titleMatch ? titleMatch[1].trim() : '';

  const pricesUsd = [];
  const patterns = [
    /"salePrice"\s*:\s*\{[^}]*"amount"\s*:\s*"?([\d.]+)"?/gi,
    /"retailPrice"\s*:\s*\{[^}]*"amount"\s*:\s*"?([\d.]+)"?/gi,
    /"amountWithSymbol"\s*:\s*"?\$\s*([\d.]+)"?/gi,
    /property=["']product:price:amount["'][^>]+content=["']([\d.]+)["']/gi,
    /"price"\s*:\s*"?([\d]+(?:\.[\d]{1,2})?)"?/gi
  ];

  for (const re of patterns) {
    let m;
    while ((m = re.exec(html)) !== null) {
      const val = Number(m[1]);
      if (val > 0 && val < 5000) pricesUsd.push(val);
    }
  }

  // محاولة التقاط أسماء/أسعار من JSON-LD إن وُجدت
  const items = [];
  const ldMatches = html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);
  for (const match of ldMatches) {
    try {
      const data = JSON.parse(match[1]);
      const list = Array.isArray(data) ? data : [data];
      for (const obj of list) {
        if (obj && obj['@type'] === 'Product') {
          const p = Number(obj.offers?.price || obj.offers?.[0]?.price || 0);
          items.push({
            name: obj.name || title || 'منتج Shein',
            priceUsd: p > 0 ? p : (pricesUsd[0] || 0),
            qty: 1
          });
        }
      }
    } catch {
      // تجاهل JSON غير صالح
    }
  }

  return {
    title,
    pricesUsd: [...new Set(pricesUsd)],
    items
  };
}

app.get('/api/health', (req, res) => {
  res.json({ ok: true, config });
});

app.get('/api/config', (req, res) => {
  res.json(config);
});

app.post('/api/config', (req, res) => {
  const { password, rate, delivery } = req.body || {};
  if (password !== ADMIN_PASS) {
    return res.status(401).json({ ok: false, error: 'كلمة المرور غير صحيحة' });
  }
  if (Number(rate) > 0) config.rate = Number(rate);
  if (Number(delivery) >= 0) config.delivery = Number(delivery);
  return res.json({ ok: true, config });
});

app.post('/api/parse-cart', async (req, res) => {
  const { url } = req.body || {};
  if (!url || typeof url !== 'string') {
    return res.status(400).json({ ok: false, error: 'الرابط مطلوب' });
  }

  const targetUrl = url.trim();
  const { finalUrl, status, html } = await resolveUrl(targetUrl);
  const extracted = extractFromHtml(html);

  if (extracted.items.length > 0) {
    return res.json({
      ok: true,
      mode: 'product_or_structured',
      resolvedUrl: finalUrl,
      title: extracted.title,
      items: extracted.items
    });
  }

  if (extracted.pricesUsd.length > 0) {
    return res.json({
      ok: true,
      mode: 'detected_price',
      resolvedUrl: finalUrl,
      title: extracted.title,
      detectedPriceUsd: extracted.pricesUsd[0],
      items: [
        {
          name: extracted.title || 'سلة / منتج Shein',
          priceUsd: extracted.pricesUsd[0],
          qty: 1
        }
      ]
    });
  }

  return res.json({
    ok: false,
    blockedOrDynamic: true,
    status,
    resolvedUrl: finalUrl,
    title: extracted.title,
    message: 'الرابط رجّع بدون أسعار مباشرة (غالباً محمي أو يتطلب جلسة داخل التطبيق).'
  });
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
