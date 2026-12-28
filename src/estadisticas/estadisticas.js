// ===== Estadísticas y bloques del Resumen =====
const statCharts = {};

function lastMonths(n = 6) {
  const [y, m] = todayLocalISO().split('-').map(Number);
  return Array.from({ length: n }, (_, k) => { const d = new Date(y, m - n + k, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; });
}

const monthTotal = (key, test, field = 'amount') => db.movements.filter(m => m.date.startsWith(key) && test(m)).reduce((s, m) => s + (m[field] || 0), 0);
const isCollection = m => m.fromDebt && m.type === 'ingreso' && (m.debtId || /^Cobro/.test(m.title));
const tile = (t, v) => `<div class="tile">${t}<b>${v}</b></div>`;

function drawStat(id, type, labels, datasets) {
  if (typeof Chart === 'undefined') return;
  if (statCharts[id]) statCharts[id].destroy();
  const scales = type === 'doughnut' ? {} : { x: { ticks: { color: '#94a3b8' } }, y: { ticks: { color: '#94a3b8' } } };
  statCharts[id] = new Chart(document.getElementById(id), { type, data: { labels, datasets }, options: { scales, plugins: { legend: { labels: { color: '#94a3b8' } } } } });
}

function renderStats() {
  const keys = lastMonths(), labels = keys.map(k => k.split('-').reverse().join('/'));
  const spent = keys.map(k => monthTotal(k, m => m.type === 'egreso' && !isDebtMovement(m)));
  const earned = keys.map(k => monthTotal(k, m => m.type === 'ingreso' && !isDebtMovement(m)));
  document.getElementById('statsTiles').innerHTML = `<div class="tiles">${tile('Gastado este mes', '$' + formatNumber(spent[5]))}${tile('Gastado el mes pasado', '$' + formatNumber(spent[4]))}${tile('Ingresos este mes', '$' + formatNumber(earned[5]))}${tile('Ingresos menos gastos', (earned[5] < spent[5] ? '-$' : '$') + formatNumber(Math.abs(earned[5] - spent[5])))}</div>`;
  populateMonthSelect();
  renderChart();
  drawStat('stFlow', 'bar', labels, [{ label: 'Ingresos', data: earned, backgroundColor: '#22c55e' }, { label: 'Gastos', data: spent, backgroundColor: '#ef4444' }]);
  drawStat('stBalance', 'line', labels, [{ label: 'Ingresos menos gastos', data: earned.map((v, i) => v - spent[i]), borderColor: '#3b82f6', tension: 0.3 }]);
  const sum = cats => db.debts.filter(d => cats.includes(d.debtCategory || d.type)).reduce((s, d) => s + Math.max(0, d.remaining), 0);
  drawStat('stDebts', 'doughnut', ['Me deben', 'Debo'], [{ data: [sum(['presto', 'meDeben']), sum(['mePrestaron', 'debo'])], backgroundColor: ['#22c55e', '#ef4444'] }]);
  drawStat('stGain', 'bar', labels, [{ label: 'Ganancia', data: keys.map(k => monthTotal(k, isCollection, 'interestPart')), backgroundColor: '#f59e0b' }]);
}

function renderHomeDebts() {
  const box = document.getElementById('homeDebts');
  if (!box) return;
  const key = todayLocalISO().slice(0, 7);
  const limit = addPeriods(todayLocalISO(), 'diario', 7);
  const soon = db.debts.filter(d => d.remaining > 0 && d.dueDate && d.dueDate <= limit).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const due = d => d.plan?.cuotas[0] ? d.plan.cuotas[0].capital + d.plan.cuotas[0].interes + d.plan.mora : d.remaining;
  box.innerHTML = `<div class="tiles">${tile('Ganado con deudas este mes (interés y mora)', '$' + formatNumber(monthTotal(key, isCollection, 'interestPart')))}${tile('Total cobrado este mes', '$' + formatNumber(monthTotal(key, isCollection)))}</div>
    <div class="card"><h3>Vence esta semana</h3>${soon.map(d => `<p style="${d.dueDate < todayLocalISO() ? 'color:#ef4444' : ''}">${d.dueDate.split('-').reverse().join('/')} · ${isMyDebt(d) ? 'Pagar a' : 'Cobrar a'} ${escapeHTML(d.person)}: <b>$${formatNumber(due(d))}</b></p>`).join('') || '<p class="plan-hint">Nada por vencer 🎉</p>'}</div>`;
}

window.addEventListener('load', renderHomeDebts);
