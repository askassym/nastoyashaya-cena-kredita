// Все формулы проекта находятся здесь. Gemini ничего не считает: он получает готовые результаты.
//
// Предложение (offer):
//   name            — подпись («Магазин А, 12 мес»), без названий банков в оценках
//   price           — цена товара, ₸
//   downPayment     — первый взнос, ₸
//   termMonths      — срок, месяцев
//   monthlyPayment  — ежемесячный платёж, ₸ (если известен)
//   annualRate      — номинальная годовая ставка, % (если платёж не известен)
//   oneTimeFee      — разовая комиссия при оформлении, ₸ (платится сразу)
//   insurance       — страховка, ₸ (платится сразу)
//   monthlyFee      — ежемесячная комиссия, ₸ (сверх платежа)
//
// Нужно указать либо monthlyPayment, либо annualRate.

const num = (v) => (v === '' || v === null || v === undefined ? 0 : Number(v));

export function validateOffer(o) {
  const errors = [];
  const price = num(o.price);
  const down = num(o.downPayment);
  const n = num(o.termMonths);
  const hasPayment = o.monthlyPayment !== '' && o.monthlyPayment !== undefined && o.monthlyPayment !== null;
  const hasRate = o.annualRate !== '' && o.annualRate !== undefined && o.annualRate !== null;

  if (!Number.isFinite(price) || price <= 0) errors.push('Цена должна быть больше 0');
  if (!Number.isFinite(down) || down < 0) errors.push('Первый взнос не может быть отрицательным');
  if (price > 0 && down >= price) errors.push('Первый взнос должен быть меньше цены');
  if (!Number.isInteger(n) || n < 1 || n > 360) errors.push('Срок: целое число месяцев от 1 до 360');
  if (!hasPayment && !hasRate) errors.push('Укажите ежемесячный платёж или ставку');
  if (hasPayment && (!Number.isFinite(num(o.monthlyPayment)) || num(o.monthlyPayment) <= 0))
    errors.push('Платёж должен быть больше 0');
  if (!hasPayment && hasRate && (!Number.isFinite(num(o.annualRate)) || num(o.annualRate) < 0 || num(o.annualRate) > 200))
    errors.push('Ставка: от 0 до 200%');
  for (const [key, label] of [['oneTimeFee', 'Комиссия'], ['insurance', 'Страховка'], ['monthlyFee', 'Ежемесячная комиссия']]) {
    const v = num(o[key]);
    if (!Number.isFinite(v) || v < 0) errors.push(`${label} не может быть отрицательной`);
  }
  return errors;
}

// Аннуитетный платёж: P = L·r / (1 − (1+r)^−n), при r = 0 → L / n
export function annuityPayment(loan, annualRatePct, n) {
  const r = annualRatePct / 100 / 12;
  if (r === 0) return loan / n;
  return (loan * r) / (1 - Math.pow(1 + r, -n));
}

// Месячная ставка i, при которой сегодняшние «чистые» деньги = сумма дисконтированных платежей.
// Подбор делением отрезка пополам (bisection) — медленно, но надёжно.
function monthlyIrr(netReceived, payment, n) {
  const pv = (i) => (i === 0 ? payment * n : (payment * (1 - Math.pow(1 + i, -n))) / i);
  if (netReceived <= 0) return null; // заёмщик ничего не получил — ставка не определена
  if (Math.abs(payment * n - netReceived) < 1e-9) return 0;
  if (payment * n < netReceived) {
    // платим меньше, чем получили (скидка) — ставка отрицательная
    let lo = -0.99, hi = 0;
    for (let k = 0; k < 200; k++) {
      const mid = (lo + hi) / 2;
      if (pv(mid) > netReceived) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
  }
  let lo = 0, hi = 1; // до 100% в месяц
  while (pv(hi) > netReceived && hi < 1e6) hi *= 2;
  for (let k = 0; k < 200; k++) {
    const mid = (lo + hi) / 2;
    if (pv(mid) > netReceived) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}

export function calculateOffer(o) {
  const errors = validateOffer(o);
  if (errors.length) return { ok: false, errors };

  const price = num(o.price);
  const down = num(o.downPayment);
  const n = num(o.termMonths);
  const oneTimeFee = num(o.oneTimeFee);
  const insurance = num(o.insurance);
  const monthlyFee = num(o.monthlyFee);
  const loan = price - down;

  const hasPayment = o.monthlyPayment !== '' && o.monthlyPayment !== undefined && o.monthlyPayment !== null;
  const payment = hasPayment ? num(o.monthlyPayment) : annuityPayment(loan, num(o.annualRate), n);

  const monthlyTotal = payment + monthlyFee;
  const totalPaid = down + monthlyTotal * n + oneTimeFee + insurance;
  const overpayment = totalPaid - price;

  // Эффективная ставка: в момент 0 человек «получает» товар на сумму loan, но сразу отдаёт комиссию и страховку
  const i = monthlyIrr(loan - oneTimeFee - insurance, monthlyTotal, n);
  const effectiveAnnualRate = i === null ? null : (Math.pow(1 + i, 12) - 1) * 100;
  const nominalAnnualRate = (() => {
    const r = monthlyIrr(loan, payment, n);
    return r === null ? null : r * 12 * 100;
  })();

  return {
    ok: true,
    name: o.name || '',
    price,
    downPayment: down,
    loan,
    termMonths: n,
    monthlyPayment: payment,
    monthlyTotal,
    oneTimeFee,
    insurance,
    monthlyFee,
    totalPaid,
    overpayment,
    overpaymentPct: (overpayment / price) * 100,
    // переплата относительно суммы кредита (цена − первый взнос) — по отзыву тестера
    overpaymentPctOfLoan: (overpayment / loan) * 100,
    nominalAnnualRate,
    effectiveAnnualRate,
  };
}

// Функция 3: помесячный график платежей (по аннуитетной схеме)
export function paymentSchedule(o) {
  const res = calculateOffer(o);
  if (!res.ok) return res;
  const r = (res.nominalAnnualRate ?? 0) / 100 / 12;
  let balance = res.loan;
  const rows = [];
  for (let m = 1; m <= res.termMonths; m++) {
    const interest = balance * r;
    let principal = res.monthlyPayment - interest;
    if (m === res.termMonths) principal = balance; // убираем копеечный хвост округления
    balance = Math.max(0, balance - principal);
    rows.push({
      month: m,
      payment: res.monthlyPayment,
      interest,
      principal,
      fee: res.monthlyFee,
      balance,
    });
  }
  return { ok: true, rows };
}

// Карточка, в которой ничего не введено (цена, срок, платёж/ставка пустые), — не ошибка, а «не заполнено».
export function isEmptyOffer(o) {
  const empty = (v) => v === '' || v === undefined || v === null;
  return empty(o.price) && empty(o.termMonths) && empty(o.monthlyPayment) && empty(o.annualRate) && empty(o.downPayment);
}

export function compareOffers(offers) {
  const results = offers.map((o) => (isEmptyOffer(o) ? { ok: false, empty: true, errors: [] } : calculateOffer(o)));
  const valid = results.filter((r) => r.ok);
  const cheapest = valid.length ? valid.reduce((a, b) => (a.overpayment <= b.overpayment ? a : b)) : null;
  return { results, cheapestName: cheapest ? cheapest.name : null };
}

// Досрочное погашение: заплатить afterMonth обычных платежей, а затем сразу весь остаток долга.
// Проценты за оставшиеся месяцы не платятся. Комиссию банка за досрочку (если есть) указывает пользователь.
export function earlyPayoff(o, afterMonth, payoffFee = 0) {
  const res = calculateOffer(o);
  if (!res.ok) return res;
  const k = Number(afterMonth);
  const fee = payoffFee === '' || payoffFee === null || payoffFee === undefined ? 0 : Number(payoffFee);
  if (!Number.isInteger(k) || k < 1 || k >= res.termMonths)
    return { ok: false, errors: [`Месяц досрочного погашения: от 1 до ${res.termMonths - 1}`] };
  if (!Number.isFinite(fee) || fee < 0) return { ok: false, errors: ['Комиссия за досрочку не может быть отрицательной'] };

  const sched = paymentSchedule(o);
  const remaining = sched.rows[k - 1].balance; // остаток долга после k-го платежа
  const totalPaid = res.downPayment + res.oneTimeFee + res.insurance + res.monthlyTotal * k + remaining + fee;
  const overpayment = totalPaid - res.price;
  return {
    ok: true,
    afterMonth: k,
    remaining,
    payoffFee: fee,
    totalPaid,
    overpayment,
    savings: res.totalPaid - totalPaid,
    fullTotalPaid: res.totalPaid,
    fullOverpayment: res.overpayment,
  };
}
