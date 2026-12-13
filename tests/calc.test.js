// Автотесты: 5 ручных тест-кейсов, посчитанных в Excel (файл Etap4_TestPlan.xlsx, лист «Тест-кейсы»).
// Запуск: npm test   (перед каждым push)
// Кейсы A–C — реальные предложения; ожидаемые числа посчитаны формулами Google Sheets (PMT, RATE).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculateOffer, paymentSchedule, validateOffer, compareOffers } from '../lib/calc.js';

const within1pct = (actual, expected, label) => {
  // для почти нулевых значений (рассрочка 0%) сравниваем абсолютную разницу
  const err = Math.abs(expected) < 1 ? Math.abs(actual - expected) : Math.abs(actual - expected) / Math.abs(expected);
  assert.ok(err < 0.01, `${label}: приложение ${actual}, Excel ${expected}`);
};

const cases = [
  // Реальные предложения (скриншоты 03.12.2026): Samsung Galaxy A57 256GB, 279 890 ₸
  { name: 'A: Mechta.kz, рассрочка 0-0-24', offer: { price: 279890, downPayment: 0, termMonths: 24, monthlyPayment: 11663 }, overpayment: 22, ear: 0.0075459001544153637 },
  { name: 'B: кредит Halyk 33%, 24 мес', offer: { price: 279890, downPayment: 0, termMonths: 24, annualRate: 33 }, overpayment: 106147.49681541894, ear: 38.47837754724361 },
  { name: 'C: кредит Halyk 38%, 24 мес', offer: { price: 279890, downPayment: 0, termMonths: 24, annualRate: 38 }, overpayment: 123907.77210995439, ear: 45.369328271676991 },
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

test('Первый взнос: уменьшает сумму кредита и переплату, ставка не меняется (отзыв тестера)', () => {
  const withDown = calculateOffer({ price: 279890, downPayment: 50000, termMonths: 24, annualRate: 38 });
  const noDown = calculateOffer({ price: 279890, downPayment: 0, termMonths: 24, annualRate: 38 });
  assert.equal(withDown.loan, 229890);
  assert.ok(withDown.overpayment < noDown.overpayment);
  assert.ok(Math.abs(withDown.effectiveAnnualRate - noDown.effectiveAnnualRate) < 1e-6);
  assert.ok(Math.abs(withDown.overpaymentPctOfLoan - (withDown.overpayment / 229890) * 100) < 1e-9);
});

test('Пустая карточка — не ошибка; одно предложение считается (отзыв: сравнивали только одно)', () => {
  const r = compareOffers([{ price: 279890, termMonths: 24, annualRate: 38 }, { price: '', termMonths: '', monthlyPayment: '', annualRate: '', downPayment: '' }]);
  assert.equal(r.results[0].ok, true);
  assert.equal(r.results[1].empty, true);
  assert.equal(r.cheapestName !== undefined, true);
});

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
