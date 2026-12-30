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
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    const res = await fetch(url, { redirect: 'follow', signal: controller.signal });
    clearTimeout(timer);
    return res.url || url;
  } catch {
    return url;
  }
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

  const finalUrl = await resolveUrl(url.trim());

  return res.json({
    ok: false,
    blockedOrDynamic: true,
    resolvedUrl: finalUrl,
    message: 'Shein تمنع قراءة السلة تلقائياً من السيرفر بدون جلسة متصفح/تطبيق.'
  });
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
