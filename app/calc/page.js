'use client';

import { useState } from 'react';
import { compareOffers, paymentSchedule, earlyPayoff } from '../../lib/calc.js';

const FEEDBACK_URL = process.env.NEXT_PUBLIC_FEEDBACK_URL || 'https://docs.google.com/forms/d/e/1FAIpQLSf6smsqD8pRU0O__mFfQUwlJvbp_ng3dkaS5f304fJLcYrEVw/viewform';

const emptyOffer = (i) => ({
  name: `Предложение ${i + 1}`,
  price: '',
  downPayment: '',
  termMonths: '',
  mode: 'payment', // 'payment' | 'rate'
  monthlyPayment: '',
  annualRate: '',
  oneTimeFee: '',
  insurance: '',
  monthlyFee: '',
});

const money = (n) => (n === null || n === undefined ? '—' : Math.round(n).toLocaleString('ru-RU') + ' ₸');
const pct = (n) => (n === null || n === undefined ? '—' : n.toFixed(1) + '%');

function toCalcInput(o) {
  const n = (v) => (v === '' ? '' : Number(String(v).replace(/\s/g, '').replace(',', '.')));
  return {
    name: o.name,
    price: n(o.price),
    downPayment: n(o.downPayment),
    termMonths: n(o.termMonths),
    monthlyPayment: o.mode === 'payment' ? n(o.monthlyPayment) : '',
    annualRate: o.mode === 'rate' ? n(o.annualRate) : '',
    oneTimeFee: n(o.oneTimeFee),
    insurance: n(o.insurance),
    monthlyFee: n(o.monthlyFee),
  };
}

function Field({ label, value, onChange, placeholder, suffix }) {
  return (
    <label className="field">
      <span>{label}</span>
      <div className="input-wrap">
        <input inputMode="decimal" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
        {suffix && <em>{suffix}</em>}
      </div>
    </label>
  );
}

export default function CalcPage() {
  const [offers, setOffers] = useState([emptyOffer(0), emptyOffer(1)]);
  const [result, setResult] = useState(null);
  const [explain, setExplain] = useState(null); // {loading} | {error} | {data}
  const [lang, setLang] = useState('ru');
  const [scheduleIdx, setScheduleIdx] = useState(null);
  const [payoffMonth, setPayoffMonth] = useState('');
  const [payoffFee, setPayoffFee] = useState('');

  const update = (i, key, val) => setOffers((prev) => prev.map((o, k) => (k === i ? { ...o, [key]: val } : o)));

  const onCompare = () => {
    setExplain(null);
    setScheduleIdx(null);
    setResult(compareOffers(offers.map(toCalcInput)));
  };

  const onExplain = async () => {
    const valid = result.results.filter((r) => r.ok);
    setExplain({ loading: true });
    try {
      const res = await fetch('/api/explain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ results: valid, lang }),
      });
      const data = await res.json();
      if (!res.ok || data.error) throw new Error(data.error);
      setExplain({ data });
    } catch {
      setExplain({ error: 'Объяснение сейчас недоступно. Цифры в таблице выше всё равно верные.' });
    }
  };

  const validResults = result ? result.results.filter((r) => r.ok) : [];
  const schedule = scheduleIdx !== null ? paymentSchedule(toCalcInput(offers[scheduleIdx])) : null;
  const toNum = (v) => (v === '' ? '' : Number(String(v).replace(/\s/g, '').replace(',', '.')));
  const payoff =
    scheduleIdx !== null && payoffMonth !== ''
      ? earlyPayoff(toCalcInput(offers[scheduleIdx]), toNum(payoffMonth), toNum(payoffFee))
      : null;

  return (
    <main className="container">
      <a href="/" className="back">← На главную</a>
      <h1>Сравнить предложения</h1>
      <p className="warn">⚠️ Не вводите настоящие имена, телефоны, номера карт и документов.</p>

      <div className="offers">
        {offers.map((o, i) => (
          <section className="card" key={i}>
            <div className="card-head">
              <input className="name" value={o.name} maxLength={40} onChange={(e) => update(i, 'name', e.target.value)} />
              {offers.length > 1 && (
                <button className="link" onClick={() => setOffers(offers.filter((_, k) => k !== i))}>убрать</button>
              )}
            </div>
            <Field label="Цена товара" value={o.price} onChange={(v) => update(i, 'price', v)} placeholder="450 000" suffix="₸" />
            <Field label="Первый взнос" value={o.downPayment} onChange={(v) => update(i, 'downPayment', v)} placeholder="0" suffix="₸" />
            <Field label="Срок" value={o.termMonths} onChange={(v) => update(i, 'termMonths', v)} placeholder="12" suffix="мес" />
            <div className="toggle">
              <button className={o.mode === 'payment' ? 'on' : ''} onClick={() => update(i, 'mode', 'payment')}>Знаю платёж</button>
              <button className={o.mode === 'rate' ? 'on' : ''} onClick={() => update(i, 'mode', 'rate')}>Знаю ставку</button>
            </div>
            {o.mode === 'payment' ? (
              <Field label="Ежемесячный платёж" value={o.monthlyPayment} onChange={(v) => update(i, 'monthlyPayment', v)} placeholder="42 000" suffix="₸" />
            ) : (
              <Field label="Ставка в год" value={o.annualRate} onChange={(v) => update(i, 'annualRate', v)} placeholder="24" suffix="%" />
            )}
            <details>
              <summary>Комиссии и страховка</summary>
              <Field label="Разовая комиссия" value={o.oneTimeFee} onChange={(v) => update(i, 'oneTimeFee', v)} placeholder="0" suffix="₸" />
              <Field label="Страховка" value={o.insurance} onChange={(v) => update(i, 'insurance', v)} placeholder="0" suffix="₸" />
              <Field label="Комиссия каждый месяц" value={o.monthlyFee} onChange={(v) => update(i, 'monthlyFee', v)} placeholder="0" suffix="₸" />
            </details>
          </section>
        ))}
      </div>

      <div className="actions">
        {offers.length < 3 && (
          <button className="secondary" onClick={() => setOffers([...offers, emptyOffer(offers.length)])}>+ Добавить предложение</button>
        )}
        <button className="primary" onClick={onCompare}>Сравнить</button>
      </div>

      {result && (
        <>
          {result.results.map((r, i) =>
            r.ok || r.empty ? null : (
              <div className="error" key={i}>
                <b>{offers[i].name}:</b> {r.errors.join('; ')}
              </div>
            )
          )}

          {validResults.length === 0 && result.results.every((r) => r.empty) && (
            <div className="error">Заполните хотя бы одно предложение: цену, срок и платёж или ставку.</div>
          )}
          {validResults.length === 1 && (
            <div className="hint">
              💡 Вы посчитали одно предложение. Добавьте второе (например, рассрочку 0% или другой банк), чтобы увидеть, какое
              выгоднее, — для этого калькулятор и сделан.
            </div>
          )}
          {validResults.length > 0 && (
            <section>
              <h2>Результат</h2>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th></th>
                      {validResults.map((r) => (
                        <th key={r.name} className={r.name === result.cheapestName && validResults.length > 1 ? 'best' : ''}>{r.name}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    <tr><td>Цена</td>{validResults.map((r) => <td key={r.name}>{money(r.price)}</td>)}</tr>
                    <tr><td>Первый взнос</td>{validResults.map((r) => <td key={r.name}>{money(r.downPayment)}</td>)}</tr>
                    <tr><td>Сумма кредита <small>(цена − взнос)</small></td>{validResults.map((r) => <td key={r.name}>{money(r.loan)}</td>)}</tr>
                    <tr><td>Платёж в месяц</td>{validResults.map((r) => <td key={r.name}>{money(r.monthlyTotal)}</td>)}</tr>
                    <tr><td>Итого заплатите <small>(с учётом взноса)</small></td>{validResults.map((r) => <td key={r.name}>{money(r.totalPaid)}</td>)}</tr>
                    <tr className="hl"><td>Переплата</td>{validResults.map((r) => <td key={r.name}>{money(r.overpayment)}<br /><small>{pct(r.overpaymentPctOfLoan)} от суммы кредита</small></td>)}</tr>
                    <tr className="hl"><td>Эффективная ставка в год</td>{validResults.map((r) => <td key={r.name}>{pct(r.effectiveAnnualRate)}</td>)}</tr>
                  </tbody>
                </table>
              </div>
              <p className="muted">
                Переплата = всё, что заплатите (взнос + платежи + комиссии) − цена товара. Первый взнос уменьшает сумму кредита, поэтому
                переплата меньше. Эффективная ставка от взноса не зависит: это «цена денег», которые вы берёте в долг.
              </p>
              {validResults.length > 1 && <p className="muted">Зелёным отмечено предложение с наименьшей переплатой.</p>}

              <h3>График платежей</h3>
              <div className="toggle">
                {offers.map((o, i) =>
                  result.results[i].ok ? (
                    <button key={i} className={scheduleIdx === i ? 'on' : ''} onClick={() => setScheduleIdx(scheduleIdx === i ? null : i)}>{o.name}</button>
                  ) : null
                )}
              </div>
              {schedule?.ok && (
                <div className="table-wrap schedule">
                  <table>
                    <thead><tr><th>Мес</th><th>Платёж</th><th>Проценты</th><th>Основной долг</th><th>Остаток</th></tr></thead>
                    <tbody>
                      {schedule.rows.map((row) => (
                        <tr key={row.month}>
                          <td>{row.month}</td><td>{money(row.payment + row.fee)}</td><td>{money(row.interest)}</td><td>{money(row.principal)}</td><td>{money(row.balance)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {schedule?.ok && (
                <div className="card payoff">
                  <h3>Досрочное погашение</h3>
                  <p className="muted">Что будет, если внести несколько платежей, а потом сразу отдать весь остаток долга.</p>
                  <div className="payoff-fields">
                    <Field label="Закрыть после платежа №" value={payoffMonth} onChange={setPayoffMonth} placeholder="6" suffix="мес" />
                    <Field label="Комиссия банка за досрочку (если есть)" value={payoffFee} onChange={setPayoffFee} placeholder="0" suffix="₸" />
                  </div>
                  {payoff && !payoff.ok && <div className="error">{payoff.errors.join('; ')}</div>}
                  {payoff?.ok && (
                    <table>
                      <tbody>
                        <tr><td>Остаток долга после {payoff.afterMonth}-го платежа</td><td>{money(payoff.remaining)}</td></tr>
                        <tr><td>Итого заплатите при досрочке</td><td>{money(payoff.totalPaid)}</td></tr>
                        <tr><td>Итого без досрочки</td><td>{money(payoff.fullTotalPaid)}</td></tr>
                        <tr className="hl"><td>Экономия</td><td>{money(payoff.savings)}</td></tr>
                      </tbody>
                    </table>
                  )}
                  {payoff?.ok && Math.abs(payoff.savings) < 1 && (
                    <p className="muted">При рассрочке 0% досрочное погашение не экономит деньги: процентов нет.</p>
                  )}
                </div>
              )}

              <h2>Объяснение простыми словами</h2>
              <div className="actions">
                <select value={lang} onChange={(e) => setLang(e.target.value)}>
                  <option value="ru">Русский</option>
                  <option value="kk">Қазақша</option>
                </select>
                <button className="primary" onClick={onExplain} disabled={explain?.loading}>
                  {explain?.loading ? 'ИИ думает…' : 'Объяснить'}
                </button>
              </div>
              {explain?.error && <div className="error">{explain.error}</div>}
              {explain?.data && (
                <div className="ai">
                  <div className="card"><h4>Главное</h4><p>{explain.data.summary}</p></div>
                  {explain.data.offers?.length > 1 && explain.data.offers.map((o, i) => (
                    <div className="card" key={i}><h4>{o.name}</h4><p>{o.comment}</p></div>
                  ))}
                  {explain.data.warnings?.length > 0 && (
                    <div className="card"><h4>На что обратить внимание</h4><ul>{explain.data.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul></div>
                  )}
                  <div className="card"><h4>Что спросить у продавца или банка</h4><ul>{explain.data.questions?.map((q, i) => <li key={i}>{q}</li>)}</ul></div>
                </div>
              )}
            </section>
          )}
        </>
      )}

      <footer>
        <a className="feedback" href={FEEDBACK_URL} target="_blank" rel="noreferrer">Оставить отзыв</a>
        <p className="muted">Образовательный инструмент, не финансовый совет. Данные никуда не сохраняются.</p>
      </footer>
    </main>
  );
}
