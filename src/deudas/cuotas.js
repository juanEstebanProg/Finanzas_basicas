// ===== Cuotas, abonos a interés o capital y mora (todo opcional) =====
const FREQ_DAYS = { diario: 1, semanal: 7, quincenal: 15, mensual: 30 };
const sumCuotas = (list, k) => list.reduce((s, c) => s + c[k], 0);

function addPeriods(date, freq, n) {
  const [y, m, d] = date.split('-').map(Number);
  const x = freq === 'mensual'
    ? new Date(y, m - 1 + n, Math.min(d, new Date(y, m + n, 0).getDate()))
    : new Date(y, m - 1, d + n * FREQ_DAYS[freq]);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
}

// tipo: fija | interes (solo interés y capital al final) | capital (capital fijo)
function buildCuotas(capital, i, tipo, dates, k1 = 1) {
  if (tipo === 'compuesto') return [{ due: dates[0], interes: Math.round(capital * (Math.pow(1 + i, k1) - 1)), capital }];
  const n = dates.length;
  const fija = i > 0 ? capital * i / (1 - Math.pow(1 + i, -n)) : capital / n;
  let saldo = capital;
  return dates.map((due, k) => {
    const interes = Math.round(saldo * i);
    let abono = tipo === 'interes' ? 0 : tipo === 'capital' ? Math.round(capital / n) : Math.round(fija - interes);
    if (k === n - 1) abono = saldo;
    abono = Math.min(abono, saldo);
    saldo -= abono;
    return { due, interes, capital: abono };
  });
}

// Arma el plan con lo que está escrito en el formulario (sirve para guardar y para la proyección)
function makePlan(capital, date, dueDate, rate, ratePeriod) {
  const tipo = document.querySelector('input[name="planType"]:checked').value;
  const n = Math.min(600, Math.max(1, parseInt(document.getElementById('planN').value) || 1));
  const unico = tipo === 'compuesto'; // n = número de periodos, un solo pago al final
  const freq = document.getElementById('planFreq').value;
  const i = rate / 100 * FREQ_DAYS[freq] / ({ mensual: 30, quincenal: 15, anual: 360 }[ratePeriod] || 30);
  const first = dueDate || addPeriods(date, freq, unico ? n : 1);
  const dates = Array.from({ length: unico ? 1 : n }, (_, k) => addPeriods(first, freq, k));
  return { tipo, freq, i, k: n, months: n * FREQ_DAYS[freq] / 30, moraRate: parseFloat(document.getElementById('planMora').value) || 0,
    mora: 0, moraDate: todayLocalISO(), pagado: 0, cuotas: buildCuotas(Math.round(capital), i, tipo, dates, n) };
}

function applyPlan(d) {
  if (!document.getElementById('debtHasInterest').checked) return;
  d.plan = makePlan(d.principal, d.date, d.dueDate, d.interestRate, d.interestPeriod);
  d.hasInterest = d.interestRate > 0;
  d.paymentMonths = d.plan.months;
  d.termMonths = 0;
  syncPlan(d);
}

function syncPlan(d) {
  const p = d.plan;
  p.cuotas = p.cuotas.filter(c => c.interes + c.capital > 0);
  d.remaining = p.mora + sumCuotas(p.cuotas, 'interes') + sumCuotas(p.cuotas, 'capital');
  d.amount = p.pagado + d.remaining;
  if (p.cuotas.length) d.dueDate = p.cuotas[0].due;
}

// Mora simple: % mensual sobre lo vencido, por los días transcurridos.
function accrueMora(d, today = todayLocalISO()) {
  const p = d.plan;
  if (!p || today <= p.moraDate) return;
  p.cuotas.filter(c => c.due < today).forEach(c => {
    const from = c.due > p.moraDate ? c.due : p.moraDate;
    const days = Math.round((new Date(today) - new Date(from)) / 86400000);
    p.mora += Math.round((c.interes + c.capital) * p.moraRate / 100 * days / 30);
  });
  p.moraDate = today;
  syncPlan(d);
}

function maxAbono(d, to) {
  const p = d.plan;
  if (to === 'interes') return p.mora + sumCuotas(p.cuotas, 'interes');
  if (to === 'capital') return sumCuotas(p.cuotas, 'capital');
  return d.remaining;
}

// Reparte un abono. to: cuota | interes | capital. extra: bajar | acortar | adelantar
function applyPlanPayment(d, amount, to, extra) {
  const p = d.plan, today = todayLocalISO();
  let rest = amount;
  const take = (obj, k) => { const t = Math.min(obj[k], rest); obj[k] -= t; rest -= t; if (k !== 'capital') p.ganado = (p.ganado || 0) + t; };
  if (to !== 'capital') {
    take(p, 'mora');
    if (to === 'interes') p.cuotas.forEach(c => take(c, 'interes'));
    else {
      // primero las vencidas y la cuota en curso
      const next = p.cuotas.findIndex(c => c.due >= today);
      const upTo = next < 0 ? p.cuotas.length : next + 1;
      p.cuotas.forEach((c, k) => { if (k < upTo || extra === 'adelantar') { take(c, 'interes'); take(c, 'capital'); } });
    }
  }
  if (rest > 0) {
    // abono a capital: se recalculan las cuotas que aún no han vencido
    const pend = p.cuotas.filter(c => c.interes + c.capital > 0);
    const fixed = pend.filter(c => c.due < today);
    let future = pend.filter(c => c.due >= today);
    // lo que ya venció solo se toca cuando no queda nada por vencer
    fixed.forEach(c => { if (to === 'capital' && !future.length) take(c, 'capital'); });
    const before = sumCuotas(future, 'capital');
    const saldo = Math.max(0, before - rest);
    rest -= before - saldo;
    let n = future.length;
    if (extra === 'acortar' && saldo > 0 && !['interes', 'compuesto'].includes(p.tipo)) {
      const cuota = future[0].capital + (p.tipo === 'fija' ? future[0].interes : 0);
      const est = p.tipo === 'fija' && p.i > 0 ? -Math.log(1 - saldo * p.i / cuota) / Math.log(1 + p.i) : saldo / cuota;
      if (Number.isFinite(est)) n = Math.min(n, Math.max(1, Math.ceil(est - 0.01)));
    }
    future = saldo > 0 ? buildCuotas(saldo, p.i, p.tipo, future.slice(0, n).map(c => c.due), p.k) : [];
    p.cuotas = [...fixed, ...future];
    // si sobra (solo quedaba capital vencido), se abona a lo vencido
    p.cuotas.forEach(c => { take(c, 'capital'); take(c, 'interes'); });
  }
  p.pagado += amount;
  syncPlan(d);
}

const fmtDay = s => s.split('-').reverse().join('/');
const cash = v => '$' + formatNumber(v);

function scheduleHTML(cuotas) {
  const rows = cuotas.map((c, k) => `<tr><td>${k + 1}</td><td>${fmtDay(c.due)}</td><td>${cash(c.capital)}</td><td class="int">${cash(c.interes)}</td><td><b>${cash(c.capital + c.interes)}</b></td></tr>`).join('');
  return `<details class="plan-table"><summary>Ver plan de pagos (${cuotas.length})</summary><div><table><tr><th>#</th><th>Fecha</th><th>Capital</th><th>Interés</th><th>Cuota</th></tr>${rows}</table></div></details>`;
}

function heroHTML(cuotas, mora = 0) {
  const cap = sumCuotas(cuotas, 'capital'), int = sumCuotas(cuotas, 'interes'), c = cuotas[0];
  const total = cap + int + mora;
  return `<div class="plan-hero"><small>Próxima cuota · ${fmtDay(c.due)}</small><strong>${cash(c.capital + c.interes)}</strong>
    <div class="plan-bar"><i style="width:${total ? cap / total * 100 : 0}%"></i><u style="width:${total ? int / total * 100 : 0}%"></u></div>
    <div class="plan-stats"><span><em class="dot cap"></em>Capital<b>${cash(cap)}</b></span><span><em class="dot int"></em>Interés<b>${cash(int)}</b></span><span>Total${mora ? ' con mora' : ''}<b>${cash(total)}</b></span></div></div>`;
}

function renderPlanPreview() {
  const box = document.getElementById('interestPreview');
  if (!box) return;
  const unico = document.querySelector('input[name="planType"]:checked').value === 'compuesto';
  document.getElementById('planNLabel').textContent = unico ? 'Plazo' : 'Cuotas';
  const amount = parseColombianNumber(document.getElementById('debtAmount').value);
  if (!(amount > 0)) { box.innerHTML = '<p class="plan-hint">Escribe el monto para ver la proyección.</p>'; return; }
  const cat = document.getElementById('debtType').value;
  const rate = ['presto', 'mePrestaron'].includes(cat) ? parseFloat(document.getElementById('debtInterestRate').value) || 0 : 0;
  const plan = makePlan(amount, document.getElementById('debtDate').value || todayLocalISO(), document.getElementById('debtDue').value, rate, document.getElementById('debtInterestPeriod').value);
  document.getElementById('debtTermMonths').value = Math.ceil(plan.months); // para el aviso de endeudamiento
  box.innerHTML = heroHTML(plan.cuotas) + scheduleHTML(plan.cuotas);
}

function planHTML(i, d) {
  if (!d.plan || !d.plan.cuotas.length) return '';
  return `${heroHTML(d.plan.cuotas, d.plan.mora)}${scheduleHTML(d.plan.cuotas)}
    <div class="plan-grid"><label>Abonar a<select id="payTo${i}"><option value="cuota">La cuota</option><option value="interes">Solo intereses</option><option value="capital">Capital</option></select></label>
    <label>Si sobra<select id="payExtra${i}"><option value="bajar">Bajar cuotas</option><option value="acortar">Acortar plazo</option><option value="adelantar">Adelantar cuotas</option></select></label></div>
    <div id="sim${i}"></div>`;
}

// "Así quedaría" antes de confirmar el abono: se simula sobre una copia
function simulatePayment(i) {
  const box = document.getElementById('sim' + i), d = db.debts[i];
  if (!box || !d?.plan) return;
  const amount = parseColombianNumber(document.getElementById('p' + i).value);
  const to = document.getElementById('payTo' + i).value;
  if (!(amount > 0)) { box.innerHTML = ''; return; }
  const copy = structuredClone(d);
  accrueMora(copy);
  if (amount > maxAbono(copy, to)) { box.innerHTML = `<p class="plan-hint">El máximo para esta opción es ${cash(maxAbono(copy, to))}.</p>`; return; }
  const before = structuredClone(copy.plan);
  applyPlanPayment(copy, amount, to, document.getElementById('payExtra' + i).value);
  const after = copy.plan;
  const row = (t, a, b) => `<tr><td>${t}</td><td>${a}</td><td>→</td><td><b>${b}</b></td></tr>`;
  const next = p => p.cuotas[0] ? cash(p.cuotas[0].capital + p.cuotas[0].interes) : cash(0);
  const ahorro = sumCuotas(before.cuotas, 'interes') - sumCuotas(after.cuotas, 'interes') - (to === 'capital' ? 0 : Math.max(0, amount - before.mora));
  box.innerHTML = `<div class="plan-sim"><b>Así quedaría</b><table>${row('Próxima cuota', next(before), next(after))}${row('Cuotas', before.cuotas.length, after.cuotas.length)}${row('Interés pendiente', cash(sumCuotas(before.cuotas, 'interes')), cash(sumCuotas(after.cuotas, 'interes')))}${row('Saldo total', cash(d.remaining), cash(copy.remaining))}</table>
    ${to === 'capital' && ahorro > 0 ? `<p class="save">🎉 Te ahorras ${cash(ahorro)} en intereses</p>` : ''}${after.cuotas.length ? scheduleHTML(after.cuotas) : '<p class="save">✅ Queda saldada</p>'}</div>`;
}

function onDebtInput(e) {
  const t = e.target;
  const pay = /^(?:p|payTo|payExtra)(\d+)$/.exec(t.id || '');
  if (pay) simulatePayment(Number(pay[1]));
  else if (t.name === 'planType' || (/^(debt|plan)/.test(t.id) && document.getElementById('debtHasInterest').checked)) renderPlanPreview();
}
document.addEventListener('input', onDebtInput);
document.addEventListener('change', onDebtInput);

window.addEventListener('load', () => {
  db.debts.forEach(d => accrueMora(d));
  saveDB();
});
