// Автотесты: 5 ручных тест-кейсов, посчитанных в Excel (файл Etap4_TestPlan.xlsx, лист «Тест-кейсы»).
// Запуск: npm test   (перед каждым push)
// Когда заменишь кейсы 1–3 на реальные предложения — обнови цифры и здесь.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculateOffer, paymentSchedule, validateOffer } from '../lib/calc.js';

const within1pct = (actual, expected, label) => {
  const err = expected === 0 ? Math.abs(actual) : Math.abs(actual - expected) / Math.abs(expected);
  assert.ok(err < 0.01, `${label}: приложение ${actual}, Excel ${expected}`);
};

const cases = [
  { name: 'A: платёж известен', offer: { price: 450000, downPayment: 0, termMonths: 12, monthlyPayment: 42000 }, overpayment: 54000, ear: 23.6983841706824 },
  { name: 'B: ставка 24%', offer: { price: 600000, downPayment: 100000, termMonths: 24, annualRate: 24 }, overpayment: 134453.167038999, ear: 26.8241794562549 },
  { name: 'C: платёж + комиссия', offer: { price: 350000, downPayment: 50000, termMonths: 6, monthlyPayment: 52000, oneTimeFee: 5000 }, overpayment: 17000, ear: 21.3360729470729 },
  { name: '0% без комиссии', offer: { price: 300000, downPayment: 0, termMonths: 12, annualRate: 0 }, overpayment: 0, ear: 0 },
  { name: '«0%» с комиссией и страховкой', offer: { price: 300000, downPayment: 0, termMonths: 12, annualRate: 0, oneTimeFee: 15000, insurance: 9000 }, overpayment: 24000, ear: 16.8579457361759 },
];

for (const c of cases) {
  test(`Тест-кейс ${c.name}`, () => {
    const r = calculateOffer(c.offer);
    assert.equal(r.ok, true);
    within1pct(r.overpayment, c.overpayment, 'переплата');
    within1pct(r.effectiveAnnualRate, c.ear, 'эффективная ставка');
  });
}

test('Пустое поле и отрицательные числа дают ошибки, а не NaN', () => {
  assert.ok(validateOffer({ price: '', termMonths: 12, annualRate: 10 }).length > 0);
  assert.ok(validateOffer({ price: 100000, downPayment: -1000, termMonths: 0, annualRate: 10 }).length >= 2);
  assert.equal(calculateOffer({ price: 100000, termMonths: 12 }).ok, false); // нет ни платежа, ни ставки
});

test('График платежей: долг гасится до нуля, сумма основного долга = сумме кредита', () => {
  const s = paymentSchedule({ price: 600000, downPayment: 100000, termMonths: 24, annualRate: 24 });
  assert.equal(s.rows.length, 24);
  assert.ok(Math.abs(s.rows.at(-1).balance) < 0.01);
  const principal = s.rows.reduce((a, r) => a + r.principal, 0);
  assert.ok(Math.abs(principal - 500000) < 0.01);
});
