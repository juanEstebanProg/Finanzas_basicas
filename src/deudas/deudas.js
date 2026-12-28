// ============================================================
//  DEBTS — 4 CATEGORIES
//  presto:      Yo presté → sale dinero. Abonos = entra dinero.
//  mePrestaron: Me prestaron → entra dinero. Abonos = sale dinero.
//  meDeben:     Me deben (no salió de mi bolsillo). Abonos = entra dinero.
//  debo:        Debo (no entró a mi bolsillo). Abonos = sale dinero.
// ============================================================
function addDebt() {
  const cat = document.getElementById('debtType').value; // presto|mePrestaron|meDeben|debo
  const amount = parseColombianNumber(document.getElementById('debtAmount').value);
  const person = document.getElementById('debtPerson').value.trim();
  const title = document.getElementById('debtTitle').value.trim();
  const desc = document.getElementById('debtDesc').value.trim();
  const date = document.getElementById('debtDate').value;

  if (!person || !title || !amount || !date) { alert('Completa todos los campos'); return; }
  const dueDate = document.getElementById('debtDue').value;
  const phone = document.getElementById('debtPhone').value.trim();
  if (dueDate && dueDate < date) { alert('La fecha límite no puede ser anterior a la fecha de la deuda'); return; }

  // Interest fields (only for presto/mePrestaron)
  const hasInterest = document.getElementById('debtHasInterest').checked;
  let interestRate = 0, interestPeriod = 'mensual', interestType = 'simple', termMonths = 0;
  if (hasInterest && (cat === 'presto' || cat === 'mePrestaron')) {
    interestRate = parseFloat(document.getElementById('debtInterestRate').value) || 0;
    interestPeriod = document.getElementById('debtInterestPeriod').value;
    interestType = document.getElementById('debtInterestType').value;
    termMonths = parseInt(document.getElementById('debtTermMonths').value) || 0;
  }

  // Calculate total with interest
  let totalWithInterest = amount;
  if (hasInterest && interestRate > 0 && termMonths > 0) {
    const r = interestRate / 100;
    const periodos = termMonths / ({ mensual: 1, quincenal: 0.5, anual: 12 }[interestPeriod] || 1);
    const n = interestPeriod === 'mensual' ? termMonths : termMonths * 2;
    if (interestType === 'simple') {
      totalWithInterest = amount * (1 + r * periodos);
    } else {
      // Compound
      totalWithInterest = amount * Math.pow(1 + r, periodos);
    }
  }

  // v2: advertencia de endeudamiento (cuotas > 30 % de los ingresos)
  let paymentMonths = 0;
  if (cat === 'mePrestaron' || cat === 'debo') {
    const planEl = document.getElementById('debtPlanMonths');
    paymentMonths = (hasInterest && termMonths > 0) ? termMonths : (planEl ? (parseInt(planEl.value) || 0) : 0);
    if (paymentMonths > 0) {
      const ev = evaluateDebtLoad(totalWithInterest / paymentMonths);
      if (!ev.income) {
        showToast('Registra tus ingresos en el Calendario para que pueda avisarte si tus deudas superan el 30% recomendado.', 'info', 7000);
      } else if (ev.over) {
        if (!confirm(`⚠️ Ojo con tu nivel de endeudamiento\n\n${debtLoadMessage(ev)}\n\nLo recomendado es que las cuotas no pasen del 30% de tus ingresos.\n\n¿Quieres registrar esta deuda de todos modos?`)) return;
      } else {
        showToast(`Con esta deuda tus cuotas serían el ${(ev.ratio * 100).toFixed(1).replace('.', ',')}% de tus ingresos mensuales (recomendado: hasta 30%).`, 'ok', 6500);
      }
    } else {
      showToast('No indicaste un plazo, así que no pude calcular cómo afecta tu nivel de endeudamiento.', 'info', 6500);
    }
  }

  const d = {
    id: Date.now(),
    debtCategory: cat,
    type: cat,
    person, title, desc,
    dueDate, phone, reminderDays: readReminderDays('debtRemind'),
    amount: totalWithInterest,
    principal: amount,
    date, remaining: totalWithInterest,
    hasInterest, interestRate, interestPeriod, interestType, termMonths,
    paymentMonths,
    categoryId: (document.getElementById('debtCategory')?.value || ''),
    subCategoryId: (document.getElementById('debtSubCategory')?.value || '')
  };

  // v2: "Cargar a" — el dinero prestado también sale de tus fondos de ingreso
  let loanMovement = null;
  if (cat === 'presto') {
    loanMovement = { id: Date.now() + 1, date, type: 'egreso', title: `Préstamo: ${title}`, desc, amount, fromDebt: true };
    const srcEl = document.getElementById('debtIncomeSource');
    if (!chargeExpenseToSource(loanMovement, srcEl ? srcEl.value : '', false)) return; // cancelado: no se guarda nada
  }

  applyPlan(d);
  db.debts.push(d);

  // Only create movement for presto/mePrestaron (money actually moves)
  if (cat === 'presto') {
    db.movements.push(loanMovement);
  } else if (cat === 'mePrestaron') {
    db.movements.push({ id: Date.now() + 1, date, type: 'ingreso', title: `Prestado: ${title}`, desc, amount, fromDebt: true });
  }
  // meDeben / debo: no movement yet, money moves when paid/pay

  saveDB();
  ['debtPerson','debtTitle','debtDesc','debtAmount','debtDue','debtPhone'].forEach(id => document.getElementById(id).value = '');
  document.getElementById('debtHasInterest').checked = false;
  const planReset = document.getElementById('debtPlanMonths'); if (planReset) planReset.value = ''; // v2
  const srcReset = document.getElementById('debtIncomeSource'); if (srcReset) srcReset.value = ''; // v2
  toggleInterestFields();
}

function toggleInterestFields() {
  const hasInterest = document.getElementById('debtHasInterest').checked;
  const cat = document.getElementById('debtType').value;
  const show = hasInterest;
  document.getElementById('rateWrap').style.display = (cat === 'presto' || cat === 'mePrestaron') ? '' : 'none';
  document.getElementById('interestFields').style.display = show ? 'block' : 'none';
  if (show) updateInterestPreview();
  // v2: plazo estimado (para calcular el endeudamiento) en deudas que yo debo pagar
  const planWrap = document.getElementById('debtPlanWrap');
  if (planWrap) planWrap.style.display = (cat === 'mePrestaron' || cat === 'debo') ? 'block' : 'none';
  const srcWrap = document.getElementById('debtIncomeSourceWrap'); // v2: "Cargar a" solo si yo presto
  if (srcWrap) srcWrap.style.display = (cat === 'presto') ? 'block' : 'none';
}

function updateInterestPreview() {
  renderPlanPreview(); // la proyección está en cuotas.js
}

function renderDebts() {
  const debtList = document.getElementById('debtList');
  if (!debtList) return;
  debtList.innerHTML = '';

  if (db.debts.length === 0) { debtList.innerHTML = '<p style="color:#64748b;">No hay deudas registradas</p>'; return; }

  const groups = {
    presto: { label: '💸 Presté (me deben devolver)', color: '#3b82f6' },
    mePrestaron: { label: '📥 Me prestaron (debo devolver)', color: '#ef4444' },
    meDeben: { label: '🤝 Me deben (sin movimiento inicial)', color: '#22c55e' },
    debo: { label: '📤 Debo (sin movimiento inicial)', color: '#f59e0b' }
  };

  Object.keys(groups).forEach(cat => {
    const items = db.debts.filter(d => (d.debtCategory || d.type) === cat && d.remaining > 0);
    if (items.length === 0) return;
    debtList.innerHTML += `<h4 style="color:${groups[cat].color};margin:1rem 0 0.5rem;">${groups[cat].label}</h4>`;
    items.forEach(d => renderDebtItem(d, db.debts.indexOf(d), cat, groups[cat].color));
  });

  // Paid/closed debts
  const paidDebts = db.debts.filter(d => d.remaining <= 0);
  if (paidDebts.length > 0) {
    debtList.innerHTML += `<details style="margin-top:1rem;"><summary style="color:#64748b;cursor:pointer;">📁 Deudas saldadas (${paidDebts.length})</summary>`;
    paidDebts.forEach(d => {
      debtList.innerHTML += `
        <div style="background:#1e293b;border-radius:8px;padding:0.6rem;margin:0.3rem 0;opacity:0.6;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <div><strong>${d.title}</strong> <small style="color:#64748b;">· ${d.person}</small></div>
            <div>
              <span style="color:#22c55e;font-size:0.85rem;">✅ Saldado</span>
              <button class="danger" onclick="deleteDebt(${db.debts.indexOf(d)})" style="margin-left:0.5rem;padding:0.2rem 0.5rem;">🗑️</button>
            </div>
          </div>
          <div style="font-size:0.8rem;color:#94a3b8;">Total: $${formatNumber(d.amount)}</div>
        </div>`;
    });
    debtList.innerHTML += '</details>';
  }
}

function renderDebtItem(d, originalIndex, cat, color) {
  const debtList = document.getElementById('debtList');
  const [year, month, day] = (d.date || '----').split('-');
  const pct = d.amount > 0 ? ((d.amount - d.remaining) / d.amount * 100).toFixed(1) : 0;

  let interestInfo = '';
  if (d.hasInterest && d.interestRate > 0) {
    interestInfo = `
      <div style="font-size:0.8rem;color:#f59e0b;margin-top:0.3rem;">
        💰 ${d.plan ? 'Interés sobre saldo' : d.interestType === 'compuesto' ? 'Interés compuesto' : 'Interés simple'} · ${d.interestRate}% ${d.interestPeriod}
        · Capital: $${formatNumber(d.principal || d.amount)}
      </div>`;
  }

  const payVerb = (cat === 'presto' || cat === 'meDeben') ? 'Cobrar abono' : 'Abonar pago';
  const payAllVerb = (cat === 'presto' || cat === 'meDeben') ? 'Cobrar todo' : 'Pagar todo';
  // v2: cuando yo pago (Debo / Me prestaron) puedo elegir de dónde sale el dinero
  const payFromHTML = (cat === 'debo' || cat === 'mePrestaron')
    ? `<select id="payFrom${originalIndex}" aria-label="Cargar a" style="width:100%;margin:0 0 0.5rem;padding:0.4rem;font-size:0.85rem;">${debtSourceOptionsHTML()}</select>`
    : '';

  debtList.innerHTML += `
    <div class="card debt-item" data-index="${originalIndex}" data-type="${cat}" style="border-left:4px solid ${color};">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.5rem;">
        <div>
          <b style="font-size:1rem;">${d.title}</b>
          <span style="font-size:0.8rem;color:#94a3b8;margin-left:0.5rem;">${d.person}</span>
        </div>
        <div style="display:flex;gap:0.4rem;">
          <button class="secondary" onclick="payFullDebt(${originalIndex})" style="font-size:0.8rem;padding:0.3rem 0.6rem;">${payAllVerb}</button>
          <button class="danger" onclick="deleteDebt(${originalIndex})" style="padding:0.3rem 0.6rem;">🗑️</button>
        </div>
      </div>
      ${d.desc ? `<p style="font-size:0.85rem;color:#94a3b8;margin:0.2rem 0;">${d.desc}</p>` : ''}
      <p style="margin:0.2rem 0;font-size:0.85rem;"><span style="color:#64748b;">Fecha:</span> ${day}/${month}/${year}</p>
      <div style="display:flex;justify-content:space-between;align-items:center;margin:0.3rem 0;">
        <span style="color:#64748b;font-size:0.85rem;">Total: $${formatNumber(d.amount)}</span>
        <span style="color:${color};font-weight:700;">Restante: $${formatNumber(d.remaining)}</span>
      </div>
      ${interestInfo}
      ${debtExtrasHTML(originalIndex, d, cat)}
      <div style="background:#1e293b;border-radius:999px;height:8px;margin:0.5rem 0;overflow:hidden;">
        <div style="width:${pct}%;background:${color};height:100%;border-radius:999px;"></div>
      </div>
      <div style="font-size:0.75rem;color:#64748b;margin-bottom:0.5rem;">${pct}% pagado</div>
      ${planHTML(originalIndex, d)}
      ${payFromHTML}
      <div style="display:flex;gap:0.5rem;align-items:center;">
        <input type="text" id="p${originalIndex}" placeholder="${payVerb}" style="flex:1;padding:0.4rem;border-radius:4px;border:none;background:#1e293b;color:#e5e7eb;" inputmode="decimal" oninput="formatInputNumber(event)" />
        <button class="primary" onclick="payDebt(${originalIndex})" style="width:auto;padding:0.5rem 0.8rem;white-space:nowrap;">✔</button>
      </div>
    </div>`;
}

function payFullDebt(index) {
  const d = db.debts[index];
  if (!d) return;
  if (confirm(`¿Registrar pago total de "${d.title}" por $${formatNumber(d.remaining)}?`)) payDebt(index, d.remaining);
}

function deleteDebt(index) {
  const d = db.debts[index];
  if (!d) return;
  if (confirm(`¿Eliminar la deuda "${d.title}"?`)) {
    db.debts.splice(index, 1);
    saveDB();
  }
}

function payDebt(index, specificAmount = null) {
  const d = db.debts[index];
  if (!d) return;
  accrueMora(d);
  const payTo = specificAmount !== null ? 'cuota' : (document.getElementById('payTo' + index)?.value || 'cuota');
  let amount;
  if (specificAmount !== null) amount = specificAmount;
  else {
    const inputEl = document.getElementById('p' + index);
    if (!inputEl || !inputEl.value) { alert('Ingresa un monto'); return; }
    amount = parseColombianNumber(inputEl.value);
  }
  if (amount <= 0 || amount > (d.plan ? maxAbono(d, payTo) : d.remaining)) { alert('Monto inválido'); return; }

  const cat = d.debtCategory || d.type;
  const today = todayLocalISO();

  // Movement type depends on category
  let movType, movTitle;
  if (cat === 'presto') { movType = 'ingreso'; movTitle = `Cobro préstamo: ${d.title}`; }
  else if (cat === 'mePrestaron') { movType = 'egreso'; movTitle = `Pago préstamo: ${d.title}`; }
  else if (cat === 'meDeben') { movType = 'ingreso'; movTitle = `Cobro: ${d.title}`; }
  else { movType = 'egreso'; movTitle = `Pago deuda: ${d.title}`; }

  if (d.plan && specificAmount !== null) document.getElementById('payExtra' + index).value = 'adelantar';
  const payMovement = { id: Date.now(), date: today, type: movType, title: movTitle, desc: `Abono a ${d.person}`, amount, fromDebt: true };
  if (movType === 'egreso') { // v2: el pago también sale de tus fondos de ingreso
    const fromEl = document.getElementById('payFrom' + index);
    if (!chargeExpenseToSource(payMovement, fromEl ? fromEl.value : '', false)) return; // cancelado: nada cambia
  }
  const ganadoAntes = d.plan?.ganado || 0;
  if (d.plan) applyPlanPayment(d, amount, payTo, document.getElementById('payExtra' + index)?.value || 'bajar');
  else d.remaining -= amount;
  payMovement.debtId = d.id;
  payMovement.interestPart = d.plan ? (d.plan.ganado || 0) - ganadoAntes
    : Math.round(amount * Math.max(0, d.amount - (d.principal || d.amount)) / d.amount);
  db.movements.push(payMovement);

  if (d.remaining <= 0) alert(`"${d.title}" saldado ✅`);
  saveDB();
  const inputEl = document.getElementById('p' + index);
  if (inputEl) inputEl.value = '';
}

// ============================================================
//  ENDEUDAMIENTO — advertencia del 30 %
// ============================================================
const DEBT_RATIO_LIMIT = 0.30;

// Ingreso mensual de referencia: promedio de los últimos 3 meses con ingresos
// (sin contar dinero de préstamos). Si no hay, se usa el mes actual.
function getReferenceMonthlyIncome() {
  const nowKey = todayLocalISO().slice(0, 7);
  const sums = {};
  db.movements.forEach(m => {
    if (m.type !== 'ingreso' || isDebtMovement(m)) return;
    const k = m.date.slice(0, 7);
    sums[k] = (sums[k] || 0) + m.amount;
  });
  const vals = [];
  let k = nowKey;
  for (let i = 0; i < 3; i++) {
    k = prevMonthKeyOf(k);
    if (sums[k] > 0) vals.push(sums[k]);
  }
  if (vals.length) return { amount: vals.reduce((a, b) => a + b, 0) / vals.length, label: `promedio de tus últimos ${vals.length} mes${vals.length > 1 ? 'es' : ''} con ingresos` };
  if (sums[nowKey] > 0) return { amount: sums[nowKey], label: 'tus ingresos de este mes' };
  return null;
}

// Cuotas mensuales estimadas de las deudas que YO debo pagar (me prestaron / debo).
function getMonthlyDebtPayments() {
  let total = 0, unknown = 0;
  db.debts.forEach(d => {
    const cat = d.debtCategory || d.type;
    if ((cat !== 'mePrestaron' && cat !== 'debo') || !(d.remaining > 0)) return;
    const term = d.paymentMonths || d.termMonths || 0;
    if (term > 0) total += d.amount / term;
    else unknown++;
  });
  return { total, unknown };
}

// Evalúa qué pasaría si se suma una cuota nueva.
function evaluateDebtLoad(newCuota) {
  const income = getReferenceMonthlyIncome();
  const current = getMonthlyDebtPayments();
  if (!income) return { income: null, current, newCuota };
  const totalCuotas = current.total + (newCuota || 0);
  const ratio = totalCuotas / income.amount;
  return { income, current, newCuota: newCuota || 0, totalCuotas, ratio, over: ratio > DEBT_RATIO_LIMIT };
}

function debtLoadMessage(ev) {
  const pct = (ev.ratio * 100).toFixed(1).replace('.', ',');
  let msg = `Con esta deuda, tus cuotas mensuales sumarían aprox. ${money(ev.totalCuotas)}, es decir el ${pct}% de tus ingresos mensuales (${money(ev.income.amount)}, ${ev.income.label}).`;
  if (ev.current.total > 0) msg += `\nIncluye ${money(ev.current.total)} de cuotas de tus otras deudas.`;
  if (ev.current.unknown > 0) msg += `\n(${ev.current.unknown} deuda(s) sin plazo no se pudieron contar.)`;
  return msg;
}

// Tarjeta informativa para la Calculadora de Deuda (Proyecciones).
function debtLoadNoticeHTML(cuota) {
  const ev = evaluateDebtLoad(cuota);
  if (!ev.income) {
    return `<div class="debt-notice debt-notice-info">ℹ️ Para avisarte si esta deuda supera el 30% recomendado de tus ingresos, necesito que registres ingresos en el Calendario.</div>`;
  }
  const pct = (ev.ratio * 100).toFixed(1).replace('.', ',');
  const cls = ev.over ? 'debt-notice-warn' : 'debt-notice-ok';
  const head = ev.over
    ? `⚠️ Esta cuota llevaría tu endeudamiento al <strong>${pct}%</strong> de tus ingresos (recomendado: hasta 30%).`
    : `✅ Con esta cuota tu endeudamiento sería del <strong>${pct}%</strong> de tus ingresos (recomendado: hasta 30%).`;
  return `<div class="debt-notice ${cls}">${head}<br><small>Cuota inicial ${money(cuota)} + otras cuotas actuales ${money(ev.current.total)} frente a ${money(ev.income.amount)} de ingreso mensual (${escapeHTML(ev.income.label)}).${ev.current.unknown > 0 ? ' Hay deudas sin plazo que no se cuentan.' : ''}</small></div>`;
}

// ============================================================
//  DEUDAS — "Cargar a" (que el egreso de una deuda también salga de los fondos de ingreso)
// ============================================================

// Opciones del selector "Cargar a" (fondos con saldo + ahorros de metas).
function debtSourceOptionsHTML() {
  let h = '<option value="">Cargar a:</option>';
  db.incomeFunds.forEach(f => {
    if (f.remaining > 0) h += `<option value="${f.id}">${escapeHTML(f.title)} ($${formatNumber(f.remaining)} disponibles)</option>`;
  });
  (db.savingsGoals || []).forEach(g => {
    if (g.saved > 0) h += `<option value="goal-${g.id}">💰 Ahorro: ${escapeHTML(g.name)} ($${formatNumber(g.saved)})</option>`;
  });
  return h;
}

function updateDebtIncomeSelect() {
  const s = document.getElementById('debtIncomeSource');
  if (!s) return;
  const prev = s.value;
  s.innerHTML = debtSourceOptionsHTML();
  if (Array.from(s.options).some(o => o.value === prev)) s.value = prev;
}

// Descuenta el egreso `movement` de los fondos de ingreso (y/o de una meta de ahorro),
// igual que un egreso hecho desde el calendario. Devuelve false si la persona cancela;
// en ese caso NO se modifica nada. `silent` evita preguntas (se usa al corregir datos antiguos).
function chargeExpenseToSource(movement, sourceValue, silent) {
  const amount = movement.amount;
  sourceValue = String(sourceValue || '');
  let goal = null;
  if (sourceValue.startsWith('goal-')) {
    goal = (db.savingsGoals || []).find(g => String(g.id) === sourceValue.slice(5));
    if (!goal) { showToast('No encontré esa meta de ahorro.', 'error'); return false; }
    if (amount > goal.saved + 0.005) {
      alert(`La meta «${goal.name}» solo tiene $${formatNumber(goal.saved)} ahorrados. Elige otra fuente o un monto menor.`);
      return false;
    }
    if (!silent && !isGoalAchieved(goal)) {
      const pct = Math.floor(goalPct(goal));
      const after = Math.floor(((goal.saved - amount) / goal.target) * 100);
      if (!confirm(`¿Seguro que quieres usar tus ahorros de «${goal.name}»?\n\nAún no completas esta meta (llevas $${formatNumber(goal.saved)} de $${formatNumber(goal.target)}, ${pct}%).\nSi continúas, tu avance bajará a ${Math.max(0, after)}%.`)) return false;
    }
  }

  // 1) Planear sin modificar nada
  let available = db.incomeFunds.filter(f => f.remaining > 0);
  const selected = (!goal && sourceValue) ? available.find(f => f.id === parseInt(sourceValue)) : null;
  if (selected) available = [selected, ...available.filter(f => f !== selected)];
  else available.sort((a, b) => b.remaining - a.remaining);
  let rest = amount;
  const plan = [];
  for (const f of available) {
    if (rest <= 0) break;
    const take = Math.min(f.remaining, rest);
    plan.push({ fund: f, take: take });
    rest -= take;
  }
  if (rest > 0.005) {
    if (!silent && !confirm(`No hay suficiente saldo para cubrir $${formatNumber(rest)} restante.\n¿Registrar como sobregiro?`)) return false;
    movement.overspend = rest;
  }

  // 2) Aplicar
  plan.forEach(p => { p.fund.remaining -= p.take; });
  if (plan.length) movement.incomeSourceId = plan[0].fund.id;
  if (!movement.overspend && plan.length) movement.fundsUsed = plan.map(p => ({ id: p.fund.id, amount: p.take }));
  if (goal) {
    movement.savingsGoalId = goal.id;
    movement.savingsUsed = amount;
    applyGoalUse(goal, movement);
    showToast(`Se descontaron $${formatNumber(amount)} de «${goal.name}». Ahora llevas $${formatNumber(goal.saved)} de $${formatNumber(goal.target)} (${Math.floor(goalPct(goal))}%).`, 'info', 7000);
  }
  return true;
}

// Egresos de deudas hechos antes de esta mejora: bajaron el balance pero no los fondos de ingreso.
function getUnchargedDebtExpenses() {
  return db.movements.filter(m => m.type === 'egreso' && isDebtMovement(m) && !m.incomeSourceId && !m.overspend && !m.savingsGoalId);
}

function debtReconcileNoticeHTML() {
  const list = getUnchargedDebtExpenses();
  if (!list.length) return '';
  const total = list.reduce((s, m) => s + m.amount, 0);
  return `
    <div class="debt-notice debt-notice-warn" style="margin-bottom:1rem;">
      ⚠️ Hay <strong>${list.length}</strong> movimiento${list.length === 1 ? '' : 's'} de deudas (${money(total)}) que bajaron tu balance pero no se descontaron de estos ingresos. Por eso este detalle puede no coincidir con tu balance.
      <button class="primary" onclick="reconcileDebtExpenses()" style="margin-top:0.6rem;">Corregir ahora</button>
    </div>`;
}

function reconcileDebtExpenses() {
  const list = getUnchargedDebtExpenses().sort((a, b) => a.date.localeCompare(b.date));
  if (!list.length) return;
  const total = list.reduce((s, m) => s + m.amount, 0);
  if (!confirm(`Voy a descontar ${list.length} movimiento${list.length === 1 ? '' : 's'} de deudas (${money(total)}) de tus ingresos, empezando por el de mayor saldo.\n\nTu balance total NO cambia: solo se ajusta el detalle de ingresos. ¿Continuar?`)) return;
  list.forEach(m => chargeExpenseToSource(m, '', true));
  saveDB();
  showIncomeDetails();
  showToast('Listo: el detalle de ingresos ya coincide con tu balance.', 'ok');
}
