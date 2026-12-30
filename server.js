import express from 'express';
import fetch from 'node-fetch';

const app = express();
app.use(express.json());

const PORT = process.env.PORT || 3000;
const ADMIN_PASS = process.env.ADMIN_PASS || 'Moga2001Moga';

let config = {
  rate: Number(process.env.DEFAULT_RATE) || 1500,
  delivery: Number(process.env.DEFAULT_DELIVERY) || 5000
};

// فك رابط المختصر (مثل onelink.shein.com) قدر الإمكان
async function resolveUrl(url) {
  try {
    const res = await fetch(url, { redirect: 'follow', timeout: 10000 });
    return res.url || url;
  } catch {
    return url;
  }
}

// نقطة فحص السيرفر
app.get('/api/health', (req, res) => {
  res.json({ ok: true, config });
});

// جلب الإعدادات العامة (بدون باسورد)
app.get('/api/config', (req, res) => {
  res.json(config);
});

// تحديث الإعدادات محمية بكلمة المرور
app.post('/api/config', (req, res) => {
  const { password, rate, delivery } = req.body || {};
  if (password !== ADMIN_PASS) {
    return res.status(401).json({ ok: false, error: 'كلمة المرور غير صحيحة' });
  }
  if (Number(rate) > 0) config.rate = Number(rate);
  if (Number(delivery) >= 0) config.delivery = Number(delivery);
  return res.json({ ok: true, config });
});

// محاولة قراءة الرابط (ملاحظة: Shein غالباً تمنع السحب المباشر بدون جلسة/متصفح)
app.post('/api/parse-cart', async (req, res) => {
  const { url } = req.body || {};
  if (!url || typeof url !== 'string') {
    return res.status(400).json({ ok: false, error: 'الرابط مطلوب' });
  }

  const finalUrl = await resolveUrl(url.trim());

  // هنا نرجّع حالة واضحة للواجهة: هل تم السحب أم تحتاج تأكيد/إدخال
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
