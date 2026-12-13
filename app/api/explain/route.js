// /api/explain — единственное место, где вызывается Gemini.
// Ключ GEMINI_API_KEY живёт только на сервере (Vercel → Settings → Environment Variables).
// Gemini получает ГОТОВЫЕ цифры из lib/calc.js и только объясняет их. Он ничего не считает.

const MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';

// Vercel: даём функции до 60 сек (Gemini иногда думает долго)
export const maxDuration = 60;

const schema = {
  type: 'OBJECT',
  properties: {
    summary: { type: 'STRING', description: '1–2 коротких предложения: какое предложение дешевле и на сколько тенге' },
    offers: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: { name: { type: 'STRING' }, comment: { type: 'STRING', description: 'одно предложение, до 20 слов' } },
        required: ['name', 'comment'],
      },
    },
    warnings: { type: 'ARRAY', items: { type: 'STRING' }, description: '0–2 конкретных предупреждения про ЭТИ предложения; пусто, если нечего сказать' },
    questions: { type: 'ARRAY', items: { type: 'STRING' }, description: 'ровно 3 вопроса продавцу или банку, по этим условиям' },
  },
  required: ['summary', 'offers', 'warnings', 'questions'],
};

const fmt = (n) => (n === null || n === undefined ? 'н/д' : Math.round(n).toLocaleString('ru-RU'));
const pct = (n) => (n === null || n === undefined ? 'н/д' : n.toFixed(1) + '%');

export async function POST(req) {
  if (!process.env.GEMINI_API_KEY) {
    return Response.json({ error: 'Объяснение сейчас недоступно' }, { status: 503 });
  }

  let body;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: 'Неверный запрос' }, { status: 400 });
  }

  const results = Array.isArray(body?.results) ? body.results.slice(0, 3) : [];
  const lang = body?.lang === 'kk' ? 'kk' : 'ru';
  if (!results.length || results.some((r) => typeof r?.overpayment !== 'number')) {
    return Response.json({ error: 'Нет результатов расчёта' }, { status: 400 });
  }

  const table = results
    .map(
      (r, i) =>
        `${i + 1}. «${String(r.name || `Предложение ${i + 1}`).slice(0, 40)}»: цена ${fmt(r.price)} ₸, первый взнос ${fmt(r.downPayment)} ₸, сумма кредита ${fmt(r.loan)} ₸, ` +
        `срок ${r.termMonths} мес, платёж ${fmt(r.monthlyTotal)} ₸/мес, разовая комиссия ${fmt(r.oneTimeFee)} ₸, страховка ${fmt(r.insurance)} ₸, ` +
        `итого заплатит ${fmt(r.totalPaid)} ₸, переплата ${fmt(r.overpayment)} ₸ (${pct(r.overpaymentPct)} от цены), ` +
        `эффективная годовая ставка ${pct(r.effectiveAnnualRate)}`
    )
    .join('\n');

  const prompt = `Ты объясняешь сравнение предложений рассрочки/кредита обычной семье в Казахстане.
Язык ответа: ${lang === 'kk' ? 'казахский' : 'русский'}. Пиши просто, как другу, без терминов или объясняй их.

Правила:
- Все цифры уже посчитаны программой. НЕ пересчитывай и НЕ придумывай новые числа. Можно повторять только числа из таблицы.
- Не оценивай банки и магазины по названию. Сравнивай предложения, а не компании.
- Не давай финансовый совет «берите X». Объясни, в чём разница и что проверить.
- Если эффективная ставка заметно выше, чем выглядит предложение (например, «0%» с комиссией), обязательно объясни почему.
- questions: ровно 3 конкретных вопроса продавцу или банку, привязанных к этим условиям (комиссия, страховка, досрочное погашение и т.п.).

Стиль (тестеры жаловались на «воду»):
- Коротко. Без вступлений вроде «Мы сравнили два предложения». Сразу вывод: что дешевле и на сколько тенге.
- Каждая фраза должна содержать конкретику из таблицы (сумму, ставку, срок). Никаких общих советов вроде «внимательно читайте договор» или «проверяйте график платежей».
- Не пересказывай всю таблицу — пользователь её видит. Объясняй только то, что не очевидно (например, почему «0%» на деле дороже).
- warnings: только если есть реальный подвох в ЭТИХ условиях; иначе пустой список.

Результаты расчёта:
${table}`;

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json', responseSchema: schema, temperature: 0.3 },
        }),
        signal: AbortSignal.timeout(45000),
      }
    );
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      throw new Error(`Gemini ${res.status}: ${detail.slice(0, 300)}`);
    }
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    const parsed = JSON.parse(text);
    // страховка от длинных ответов: обрезаем списки
    parsed.warnings = (parsed.warnings || []).slice(0, 2);
    parsed.questions = (parsed.questions || []).slice(0, 3);
    return Response.json(parsed);
  } catch (e) {
    console.error('explain failed:', e?.message);
    return Response.json({ error: 'Объяснение сейчас недоступно' }, { status: 502 });
  }
}
