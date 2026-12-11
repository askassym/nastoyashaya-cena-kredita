// /api/explain — единственное место, где вызывается Gemini.
// Ключ GEMINI_API_KEY живёт только на сервере (Vercel → Settings → Environment Variables).
// Gemini получает ГОТОВЫЕ цифры из lib/calc.js и только объясняет их. Он ничего не считает.

const MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';

// Vercel: даём функции до 60 сек (Gemini иногда думает долго)
export const maxDuration = 60;

const schema = {
  type: 'OBJECT',
  properties: {
    summary: { type: 'STRING', description: '2–3 предложения: главный вывод сравнения' },
    offers: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: { name: { type: 'STRING' }, comment: { type: 'STRING' } },
        required: ['name', 'comment'],
      },
    },
    warnings: { type: 'ARRAY', items: { type: 'STRING' }, description: 'на что обратить внимание' },
    questions: { type: 'ARRAY', items: { type: 'STRING' }, description: '3–5 вопросов продавцу или банку' },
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
- questions: 3–5 конкретных вопросов, которые стоит задать продавцу или банку перед подписанием.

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
    return Response.json(parsed);
  } catch (e) {
    console.error('explain failed:', e?.message);
    return Response.json({ error: 'Объяснение сейчас недоступно' }, { status: 502 });
  }
}
