// ============================================================
//  MOVEMENTS
// ============================================================
function addMovement() {
  const movDate = document.getElementById('movDate');
  const movType = document.getElementById('movType');
  const movTitle = document.getElementById('movTitle');
  const movDesc = document.getElementById('movDesc');
  const movAmount = document.getElementById('movAmount');
  const incomeSourceSelect = document.getElementById('incomeSourceSelect');

  if (!movDate.value || !movTitle.value || !movAmount.value) {
    alert('Por favor completa los campos requeridos');
    return;
  }

  const amount = parseColombianNumber(movAmount.value);
  const movCat = document.getElementById('movCategory');
  const movSubCat = document.getElementById('movSubCategory');
  const movement = {
    id: Date.now(),
    date: movDate.value,
    type: movType.value,
    title: movTitle.value,
    desc: movDesc.value,
    amount: amount,
    categoryId: movCat ? movCat.value : '',
    subCategoryId: movSubCat ? movSubCat.value : ''
  };

  // v2: cargo a ahorros (metas). Se valida ANTES de tocar fondos o balances.
  let savingsGoal = null;
  if (movType.value === 'egreso' && incomeSourceSelect && String(incomeSourceSelect.value).startsWith('goal-')) {
    savingsGoal = (db.savingsGoals || []).find(g => String(g.id) === String(incomeSourceSelect.value).slice(5));
    if (!savingsGoal) { showToast('No encontré esa meta de ahorro.', 'error'); return; }
    if (amount > savingsGoal.saved + 0.005) {
      alert(`La meta «${savingsGoal.name}» solo tiene $${formatNumber(savingsGoal.saved)} ahorrados. Elige otra fuente o un monto menor.`);
      return;
    }
    if (!isGoalAchieved(savingsGoal)) {
      const pct = Math.floor(goalPct(savingsGoal));
      const after = Math.floor(((savingsGoal.saved - amount) / savingsGoal.target) * 100);
      if (!confirm(`¿Seguro que quieres usar tus ahorros de «${savingsGoal.name}»?\n\nAún no completas esta meta (llevas $${formatNumber(savingsGoal.saved)} de $${formatNumber(savingsGoal.target)}, ${pct}%).\nSi continúas, tu avance bajará a ${Math.max(0, after)}%.`)) return;
    }
  }

  if (movType.value === 'egreso') {
    let remainingAmount = amount;
    let fundsUsed = [];
    let primaryFund = null;
    let availableFunds = db.incomeFunds.filter(f => f.remaining > 0);

    if (incomeSourceSelect && incomeSourceSelect.value && !String(incomeSourceSelect.value).startsWith('goal-')) {
      const selectedId = parseInt(incomeSourceSelect.value);
      const selectedFund = db.incomeFunds.find(f => f.id === selectedId);
      if (selectedFund && selectedFund.remaining > 0) {
        availableFunds = [selectedFund, ...availableFunds.filter(f => f.id !== selectedId)];
      }
    } else {
      availableFunds.sort((a, b) => b.remaining - a.remaining);
    }

    for (let fund of availableFunds) {
      if (remainingAmount <= 0) break;
      const takeFromThis = Math.min(fund.remaining, remainingAmount);
      fund.remaining -= takeFromThis;
      remainingAmount -= takeFromThis;
      fundsUsed.push({ id: fund.id, amount: takeFromThis });
      if (!primaryFund) primaryFund = fund;
    }

    if (remainingAmount > 0) {
      if (confirm(`No hay suficiente saldo para cubrir $${formatNumber(remainingAmount)} restante.\n¿Registrar como sobregiro?`)) {
        movement.incomeSourceId = primaryFund ? primaryFund.id : null;
        movement.overspend = remainingAmount;
      } else return;
    } else {
      if (primaryFund) {
        movement.incomeSourceId = primaryFund.id;
        movement.fundsUsed = fundsUsed;
      }
    }

    // También descontar de quincena/mes activo si aplica
    if (calendarMode !== 'diario') {
      const activePeriod = getActivePeriod();
      if (activePeriod) {
        activePeriod.spent = (activePeriod.spent || 0) + amount;
        activePeriod.remaining = activePeriod.amount - activePeriod.spent;
      }
    }
  }

  if (savingsGoal) { // v2
    movement.savingsGoalId = savingsGoal.id;
    movement.savingsUsed = amount;
    applyGoalUse(savingsGoal, movement);
  }

  db.movements.push(movement);

  if (movType.value === 'ingreso') {
    db.incomeFunds.push({
      id: movement.id,
      title: movement.title,
      originalAmount: movement.amount,
      remaining: movement.amount
    });
  }

  saveDB();
  if (savingsGoal) {
    showToast(`Se descontaron $${formatNumber(amount)} de «${savingsGoal.name}». Ahora llevas $${formatNumber(savingsGoal.saved)} de $${formatNumber(savingsGoal.target)} (${Math.floor(goalPct(savingsGoal))}%).`, 'info', 7000);
  }

  movTitle.value = '';
  movDesc.value = '';
  movAmount.value = '';
  if (incomeSourceSelect) incomeSourceSelect.value = '';
  const movCatEl = document.getElementById('movCategory');
  const movSubCatEl = document.getElementById('movSubCategory');
  if (movCatEl) movCatEl.value = '';
  if (movSubCatEl) { movSubCatEl.value = ''; movSubCatEl.style.display = 'none'; }

  if (calendarMode === 'diario') showDayMovements(movDate.value);
  else renderPeriodSummary();
}

function showDayMovements(date) {
  const dayMovements = document.getElementById('dayMovements');
  const movementsTitle = document.getElementById('movementsTitle');
  if (!dayMovements) return;
  const dayMovs = db.movements.filter(m => m.date === date);
  if (movementsTitle) movementsTitle.innerText = `Movimientos del ${formatDate(date)}`;
  if (dayMovs.length === 0) {
    dayMovements.innerHTML = '<p style="color:#94a3b8;">No hay movimientos para este día</p>';
    return;
  }
  let html = '';
  dayMovs.forEach(mov => {
    let sourceText = '';
    if (mov.incomeSourceId) {
      const fund = db.incomeFunds.find(f => f.id === mov.incomeSourceId);
      if (fund) sourceText = `<br><small style="color:#94a3b8;">Sale de: ${fund.title}</small>`;
    }
    const catBadge = getCatBadgeHTML(mov.categoryId, mov.subCategoryId);
    html += `
      <div class="movement-item">
        <div>
          <strong>${mov.title}</strong>${catBadge}
          <div>${mov.type === 'ingreso' ? '➕' : '➖'} $${formatNumber(mov.amount)}</div>
          ${mov.desc ? `<small>${mov.desc}</small>` : ''}
          ${sourceText}
        </div>
        <div class="movement-actions">
          <button class="secondary" onclick="editMovement(${mov.id})">✏️</button>
          <button class="danger" onclick="deleteMovement(${mov.id})">🗑️</button>
        </div>
      </div>`;
  });
  html += `<button class="secondary" style="width:100%;margin-top:0.5rem;" onclick="openModal('${date}')">Ver/Editar todos</button>`;
  dayMovements.innerHTML = html;
}

function editMovement(id) {
  const mov = db.movements.find(m => m.id === id);
  if (!mov) return;
  document.getElementById('movDate').value = mov.date;
  document.getElementById('movType').value = mov.type;
  document.getElementById('movTitle').value = mov.title;
  document.getElementById('movDesc').value = mov.desc;
  document.getElementById('movAmount').value = formatNumber(mov.amount);
  deleteMovement(id, false);
  showView('calendar', document.querySelector('nav button:nth-child(2)'));
  if (calendarMode === 'diario') selectDay(mov.date);
}

function deleteMovement(id, confirmDelete = true, skipSave = false) {
  if (confirmDelete && !window.confirm('¿Estás seguro de eliminar este movimiento?')) return;
  const index = db.movements.findIndex(m => m.id === id);
  if (index !== -1) {
    const mov = db.movements[index];
    if (mov.incomeSourceId) {
      const fund = db.incomeFunds.find(f => f.id === mov.incomeSourceId);
      if (fund) fund.remaining += mov.amount;
    }
    if (mov.savingsGoalId) restoreGoalUse(mov); // v2: devolver lo usado de la meta
    if (mov.type === 'ingreso') {
      const fi = db.incomeFunds.findIndex(f => f.id === mov.id);
      if (fi !== -1) db.incomeFunds.splice(fi, 1);
    }
    db.movements.splice(index, 1);
    if (!skipSave) {
      saveDB();
      if (selectedDay) showDayMovements(selectedDay);
      refreshFilterIfVisible(); // v2: los filtros se actualizan al instante
    }
  }
}

// ============================================================
//  CALENDAR MODE SWITCH
// ============================================================
function renderCalendarSection() {
  if (calendarMode === 'diario') {
    renderCalendar();
    document.getElementById('dailyCalendarWrap').style.display = 'block';
    document.getElementById('periodCalendarWrap').style.display = 'none';
  } else {
    document.getElementById('dailyCalendarWrap').style.display = 'none';
    document.getElementById('periodCalendarWrap').style.display = 'block';
    renderPeriodView();
  }
  renderFixedExpensesList();
}

function onCalendarModeChange() {
  calendarMode = document.getElementById('calendarModeSelect').value;
  db.calendarMode = calendarMode;
  renderCalendarSection();
}

// ============================================================
//  DAILY CALENDAR
// ============================================================
function renderCalendar() {
  const y = currentDate.getFullYear();
  const m = currentDate.getMonth();
  document.getElementById('monthLabel').innerText = currentDate.toLocaleDateString('es-CO', { month: 'long', year: 'numeric' });
  const calendarGrid = document.getElementById('calendarGrid');
  calendarGrid.innerHTML = '';
  const firstDay = new Date(y, m, 1).getDay();
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  const todayStr = todayLocalISO();
  for (let i = 0; i < firstDay; i++) calendarGrid.innerHTML += '<div></div>';
  for (let d = 1; d <= daysInMonth; d++) {
    const date = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const hasMov = db.movements.some(mv => mv.date === date);
    const isToday = date === todayStr;
    let dayClass = 'day';
    if (hasMov) dayClass += ' has';
    if (isToday) dayClass += ' today';
    if (selectedDay === date) dayClass += ' selected';
    calendarGrid.innerHTML += `<div class="${dayClass}" onclick="selectDay('${date}')">${d}</div>`;
  }
  if (selectedDay) showDayMovements(selectedDay);
}

function selectDay(date) {
  selectedDay = date;
  document.getElementById('movDate').value = date;
  showDayMovements(date);
  renderCalendar();
}

function prevMonth() {
  currentDate.setMonth(currentDate.getMonth() - 1);
  selectedDay = null;
  renderCalendar();
}

function nextMonth() {
  currentDate.setMonth(currentDate.getMonth() + 1);
  selectedDay = null;
  renderCalendar();
}

// ============================================================
//  FORTNIGHT / MONTH PERIOD LOGIC
//
//  Quincena logic:
//   - Pay days are the 15th and the last day of each month.
//   - Quincena 1 of a month: starts on the 16th (day after last day of prev month),
//     ends on the 15th of current month.
//     Wait — simpler model per user: payment on 15 and last day of month.
//     So:
//       Quincena A (first half): starts day 1, ends day 15, paid on day 15.
//       Quincena B (second half): starts day 16, ends last day of month, paid on last day.
//     We number them globally: Jan A = 1, Jan B = 2, Feb A = 3, Feb B = 4, etc.
// ============================================================

function getLastDayOfMonth(year, month) {
  // month is 0-based
  return new Date(year, month + 1, 0).getDate();
}

function getPeriodDates(number, mode) {
  if (mode === 'quincenal') {
    // number is 1-based global index: 1=Jan-A, 2=Jan-B, 3=Feb-A, 4=Feb-B, ...
    const year = new Date().getFullYear() + Math.floor((number - 1) / 24);
    const monthIndex = Math.floor(((number - 1) % 24) / 2); // 0=Jan,1=Feb,...
    const isSecondHalf = (number % 2 === 0);
    let startDate, endDate;
    if (!isSecondHalf) {
      // First half: 1–15
      startDate = new Date(year, monthIndex, 1);
      endDate   = new Date(year, monthIndex, 15);
    } else {
      // Second half: 16–last day
      const lastDay = getLastDayOfMonth(year, monthIndex);
      startDate = new Date(year, monthIndex, 16);
      endDate   = new Date(year, monthIndex, lastDay);
    }
    return { startDate, endDate };
  } else {
    // Monthly: number 1=Jan, 2=Feb, ...
    const year = new Date().getFullYear() + Math.floor((number - 1) / 12);
    const monthIndex = (number - 1) % 12;
    const startDate = new Date(year, monthIndex, 1);
    const endDate   = new Date(year, monthIndex + 1, 0);
    return { startDate, endDate };
  }
}

function getCurrentPeriodNumber(mode) {
  const today = new Date();
  const year  = today.getFullYear();
  const month = today.getMonth(); // 0-based
  const day   = today.getDate();

  if (mode === 'quincenal') {
    // Global number: each year has 24 fortnights (2 per month)
    const yearOffset = (year - new Date().getFullYear()) * 24;
    const monthFortnights = month * 2; // months before this one
    const halfOffset = day <= 15 ? 0 : 1; // 0=first half, 1=second half
    return yearOffset + monthFortnights + halfOffset + 1;
  } else {
    return month + 1; // 1-12
  }
}

function getActivePeriod() {
  if (!db.fortnights) db.fortnights = [];
  const mode = calendarMode;
  const currentNum = getCurrentPeriodNumber(mode);
  return db.fortnights.find(f => f.number === currentNum && f.mode === mode && !f.closed);
}

function formatPeriodLabel(period) {
  const s = new Date(period.startDate);
  const e = new Date(period.endDate);
  const opts = { day: 'numeric', month: 'short' };
  return `${s.toLocaleDateString('es-CO', opts)} – ${e.toLocaleDateString('es-CO', opts)}`;
}

function renderPeriodView() {
  const wrap = document.getElementById('periodCalendarWrap');
  if (!wrap) return;
  if (!db.fortnights) db.fortnights = [];

  const mode = calendarMode;
  const currentNum = getCurrentPeriodNumber(mode);
  const activePeriod = getActivePeriod();
  const modeLabel = mode === 'quincenal' ? 'Quincena' : 'Mes';

  // Compute spent from movements in period date range
  if (activePeriod) {
    const s = new Date(activePeriod.startDate);
    const e = new Date(activePeriod.endDate);
    let spent = 0;
    db.movements.forEach(m => {
      if (m.type === 'egreso') {
        const d = new Date(m.date);
        if (d >= s && d <= e) spent += m.amount;
      }
    });
    activePeriod.spent = spent;
    activePeriod.remaining = activePeriod.amount - spent;
  }

  // Auto-select end date of active period in the movement form
  // so egresos are recorded on the last day of the period
  if (activePeriod) {
    const movDateEl = document.getElementById('movDate');
    if (movDateEl && !movDateEl.value) movDateEl.value = activePeriod.endDate;
    selectedDay = activePeriod.endDate;
  }

  let html = '';

  if (!activePeriod) {
    const { startDate, endDate } = getPeriodDates(currentNum, mode);
    const s = startDate.toLocaleDateString('es-CO', { day: 'numeric', month: 'long' });
    const e = endDate.toLocaleDateString('es-CO', { day: 'numeric', month: 'long' });
    html = `
      <div class="card" style="text-align:center;">
        <h3 style="color:#94a3b8;margin-bottom:0.3rem;">${modeLabel} ${currentNum}</h3>
        <p style="color:#64748b;font-size:0.9rem;margin-bottom:1.5rem;">${s} – ${e}</p>
        <p style="color:#94a3b8;margin-bottom:1rem;">No has iniciado esta ${modeLabel.toLowerCase()} aun.</p>
        <button class="primary" onclick="showStartPeriodDialog(${currentNum})" style="font-size:1.1rem;padding:0.8rem;">
          Iniciar ${modeLabel} ${currentNum}
        </button>
      </div>`;
  } else {
    const remaining = activePeriod.remaining || 0;
    const spent = activePeriod.spent || 0;
    const total = activePeriod.amount || 0;
    const pct = total > 0 ? Math.max(0, Math.min(100, (remaining / total) * 100)) : 0;
    const color = pct > 50 ? '#22c55e' : pct > 25 ? '#f59e0b' : '#ef4444';

    html = `
      <div class="card" style="text-align:center;padding:1.5rem;">
        <div style="font-size:0.85rem;color:#64748b;margin-bottom:0.3rem;">${modeLabel} ${activePeriod.number} · ${formatPeriodLabel(activePeriod)}</div>
        <div style="font-size:3rem;font-weight:800;color:${color};line-height:1.1;">$${formatNumber(remaining)}</div>
        <div style="font-size:0.9rem;color:#94a3b8;margin-top:0.3rem;">disponible de $${formatNumber(total)}</div>
        <div style="margin:1rem 0;background:#1e293b;border-radius:999px;height:12px;overflow:hidden;">
          <div style="width:${pct}%;background:${color};height:100%;border-radius:999px;transition:width 0.5s;"></div>
        </div>
        <div style="display:flex;justify-content:space-between;font-size:0.8rem;color:#64748b;">
          <span>Gastado: $${formatNumber(spent)}</span>
          <span>${pct.toFixed(1)}% restante</span>
        </div>
      </div>`;
  }

  // Past periods
  const pastPeriods = (db.fortnights || []).filter(f => f.mode === mode && f.number < currentNum).sort((a, b) => b.number - a.number).slice(0, 5);
  if (pastPeriods.length > 0) {
    html += `<div class="card"><h3 style="margin-bottom:0.8rem;">${modeLabel}s anteriores</h3>`;
    pastPeriods.forEach(p => {
      const pSpent = p.spent || 0;
      const pTotal = p.amount || 0;
      const pPct = pTotal > 0 ? ((pTotal - pSpent) / pTotal * 100).toFixed(1) : 0;
      html += `
        <div style="background:#1e293b;border-radius:8px;padding:0.8rem;margin-bottom:0.5rem;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <div>
              <strong>${modeLabel} ${p.number}</strong>
              <div style="font-size:0.8rem;color:#64748b;">${formatPeriodLabel(p)}</div>
            </div>
            <div style="text-align:right;">
              <div style="color:#22c55e;font-weight:700;">$${formatNumber(pTotal - pSpent)}</div>
              <div style="font-size:0.8rem;color:#64748b;">${pPct}% sobrante</div>
            </div>
          </div>
        </div>`;
    });
    html += '</div>';
  }

  wrap.innerHTML = html;

  // After rendering, update the form to show day movements for period end date
  if (activePeriod) showDayMovements(activePeriod.endDate);
}

function showStartPeriodDialog(num) {
  const mode = calendarMode;
  const modeLabel = mode === 'quincenal' ? 'quincena' : 'mes';
  const { startDate, endDate } = getPeriodDates(num, mode);

  const modal = document.getElementById('startPeriodModal');
  document.getElementById('startPeriodTitle').textContent = `Iniciar ${modeLabel} ${num}`;
  document.getElementById('startPeriodDateRange').textContent = `${startDate.toLocaleDateString('es-CO', { day: 'numeric', month: 'long' })} – ${endDate.toLocaleDateString('es-CO', { day: 'numeric', month: 'long' })}`;
  document.getElementById('startPeriodAmount').value = '';
  document.getElementById('startPeriodNum').value = num;
  modal.style.display = 'flex';
  setTimeout(initAutoFormat, 50);
}

function confirmStartPeriod() {
  const num = parseInt(document.getElementById('startPeriodNum').value);
  const amount = parseColombianNumber(document.getElementById('startPeriodAmount').value);
  if (!amount || amount <= 0) { alert('Ingresa un monto válido'); return; }

  const mode = calendarMode;
  const modeLabel = mode === 'quincenal' ? 'Quincena' : 'Mes';
  const { startDate, endDate } = getPeriodDates(num, mode);

  const startStr = startDate.toISOString().slice(0, 10);
  const endStr = endDate.toISOString().slice(0, 10);

  const labelShort = mode === 'quincenal'
    ? `${startDate.toLocaleDateString('es-CO', { day: 'numeric', month: 'short' })}–${endDate.toLocaleDateString('es-CO', { day: 'numeric', month: 'short' })}`
    : startDate.toLocaleDateString('es-CO', { month: 'long', year: 'numeric' });

  const period = {
    id: Date.now(),
    number: num,
    mode: mode,
    startDate: startStr,
    endDate: endStr,
    amount: amount,
    spent: 0,
    remaining: amount,
    closed: false
  };

  if (!db.fortnights) db.fortnights = [];
  db.fortnights.push(period);

  // Register as income movement
  const movTitle = `${modeLabel} ${num} (${labelShort})`;
  const mov = {
    id: Date.now() + 1,
    date: startStr,
    type: 'ingreso',
    title: movTitle,
    desc: `Ingreso de ${modeLabel.toLowerCase()} ${num}`,
    amount: amount
  };
  db.movements.push(mov);
  db.incomeFunds.push({ id: mov.id, title: movTitle, originalAmount: amount, remaining: amount });

  closeStartPeriodModal();
  saveDB();
}

function closeStartPeriodModal() {
  document.getElementById('startPeriodModal').style.display = 'none';
}

// ============================================================
//  FIXED EXPENSES
// ============================================================
function showAddFixedExpense() {
  document.getElementById('fixedExpenseModal').style.display = 'flex';
  setTimeout(initAutoFormat, 50);
}

function closeFixedExpenseModal() {
  document.getElementById('fixedExpenseModal').style.display = 'none';
  // clear
  ['fixedExpTitle','fixedExpDesc','fixedExpAmount'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
}

function saveFixedExpense() {
  const title = document.getElementById('fixedExpTitle').value.trim();
  const desc = document.getElementById('fixedExpDesc').value.trim();
  const amount = parseColombianNumber(document.getElementById('fixedExpAmount').value);
  const period = document.getElementById('fixedExpPeriod').value;
  const catEl = document.getElementById('fixedExpCategory');
  const subCatEl = document.getElementById('fixedExpSubCategory');

  if (!title || !amount) { alert('Título y monto son requeridos'); return; }

  if (!db.fixedExpenses) db.fixedExpenses = [];
  db.fixedExpenses.push({
    id: Date.now(), title, desc, amount, period, payments: [],
    categoryId: catEl ? catEl.value : '',
    subCategoryId: subCatEl ? subCatEl.value : ''
  });

  closeFixedExpenseModal();
  saveDB();
}

function renderFixedExpensesList() {
  const container = document.getElementById('fixedExpensesList');
  if (!container) return;
  if (!db.fixedExpenses) db.fixedExpenses = [];
  if (db.fixedExpenses.length === 0) {
    container.innerHTML = '<p style="color:#64748b;font-size:0.9rem;">Sin gastos fijos registrados.</p>';
    return;
  }

  // Each fixed expense uses its OWN period key based on its own frequency,
  // not the calendar mode. This prevents resets when switching modes.
  // A 'mensual' expense paid this month stays paid regardless of which view is open.
  // A 'quincenal' expense paid this fortnight stays paid regardless of view.
  function keyForExpense(fe) {
    return getCurrentPeriodKey(fe.period);
  }

  const pendingExpenses = db.fixedExpenses.filter(fe => {
    const key = keyForExpense(fe);
    return !fe.payments || !fe.payments.includes(key);
  });

  let html = '';
  if (pendingExpenses.length > 1) {
    const totalPending = pendingExpenses.reduce((s, fe) => s + fe.amount, 0);
    html += `<button class="secondary" onclick="payAllFixed()" style="width:100%;margin-bottom:0.8rem;">Pagar todo ($${formatNumber(totalPending)})</button>`;
  }

  db.fixedExpenses.forEach((fe, idx) => {
    const key = keyForExpense(fe);
    const paid = fe.payments && fe.payments.includes(key);
    html += `
      <div style="background:#1e293b;border-radius:10px;padding:0.8rem;margin-bottom:0.6rem;display:flex;align-items:center;gap:0.8rem;">
        <div style="flex:1;">
          <div style="font-weight:600;color:${paid ? '#64748b' : '#f1f5f9'};">${fe.title} ${paid ? '[pagado]' : '[pendiente]'}</div>
          ${fe.desc ? `<div style="font-size:0.8rem;color:#64748b;">${fe.desc}</div>` : ''}
          <div style="font-size:0.85rem;color:#94a3b8;">$${formatNumber(fe.amount)} · ${fe.period}</div>
          ${paid ? `<div style="font-size:0.75rem;color:#22c55e;">Pagado este periodo</div>` : ''}
        </div>
        ${!paid ? `<button class="primary" onclick="payFixedExpense(${idx})" style="width:auto;padding:0.4rem 0.8rem;font-size:0.85rem;white-space:nowrap;">Pagar</button>` : ''}
        <button class="danger" onclick="deleteFixedExpense(${idx})" style="padding:0.4rem 0.6rem;">X</button>
      </div>`;
  });

  container.innerHTML = html;
}

function getCurrentPeriodKey(mode) {
  // Key is based on actual calendar dates so it stays stable across mode switches.
  // A monthly gasto fijo paid in "2025-04" should not reappear just because we
  // switched to quincenal view and back.
  if (!mode || mode === 'diario') {
    // Daily mode: key is per-day (existing behaviour)
    return 'diario-' + todayLocalISO();
  }
  if (mode === 'quincenal') {
    const today = new Date();
    const y = today.getFullYear();
    const m = String(today.getMonth() + 1).padStart(2, '0');
    const half = today.getDate() <= 15 ? 'A' : 'B';
    return `quincenal-${y}-${m}-${half}`;
  }
  // mensual
  const today = new Date();
  const y = today.getFullYear();
  const m = String(today.getMonth() + 1).padStart(2, '0');
  return `mensual-${y}-${m}`;
}

function isFirstFortnightOfMonth() {
  return new Date().getDate() <= 15;
}

function payFixedExpense(idx) {
  const fe = db.fixedExpenses[idx];
  if (!fe) return;
  // Use the expense's own frequency to determine its period key
  const periodKey = getCurrentPeriodKey(fe.period);

  if (!fe.payments) fe.payments = [];
  if (fe.payments.includes(periodKey)) { alert('Ya pagado en este periodo'); return; }

  // Find the active period's income fund to charge to
  // In quincenal/mensual mode, we prefer to charge to the current period's fund
  const activePeriod = getActivePeriod();
  let targetFundId = null;
  if (activePeriod) {
    // Find the income movement that corresponds to this period (starts on period startDate)
    const periodFund = db.incomeFunds.find(f => {
      const mov = db.movements.find(m => m.id === f.id && m.type === 'ingreso' && m.date === activePeriod.startDate);
      return !!mov;
    });
    if (periodFund && periodFund.remaining > 0) targetFundId = periodFund.id;
  }

  // Register as egreso on the last day of the current period (end of period)
  const targetDate = activePeriod ? activePeriod.endDate : todayLocalISO();
  const movement = {
    id: Date.now(),
    date: targetDate,
    type: 'egreso',
    title: `[Gasto Fijo] ${fe.title}`,
    desc: fe.desc,
    amount: fe.amount
  };

  // Deduct from funds: prioritize the active period fund, then fall back to others
  let remaining = fe.amount;
  let usedFunds = [];

  if (targetFundId) {
    const pf = db.incomeFunds.find(f => f.id === targetFundId);
    if (pf) {
      const take = Math.min(pf.remaining, remaining);
      pf.remaining -= take;
      remaining -= take;
      usedFunds.push({ id: pf.id, amount: take });
      movement.incomeSourceId = pf.id;
    }
  }

  if (remaining > 0) {
    const otherFunds = db.incomeFunds.filter(f => f.remaining > 0 && f.id !== targetFundId).sort((a, b) => b.remaining - a.remaining);
    for (let fund of otherFunds) {
      if (remaining <= 0) break;
      const take = Math.min(fund.remaining, remaining);
      fund.remaining -= take;
      remaining -= take;
      usedFunds.push({ id: fund.id, amount: take });
      if (!movement.incomeSourceId) movement.incomeSourceId = fund.id;
    }
  }

  movement.fundsUsed = usedFunds;
  db.movements.push(movement);
  fe.payments.push(periodKey);
  saveDB();
}

function payAllFixed() {
  // Filter pending using each expense's own period key
  const pending = db.fixedExpenses.filter(fe => {
    const key = getCurrentPeriodKey(fe.period);
    return !fe.payments || !fe.payments.includes(key);
  });
  if (pending.length === 0) return;
  const total = pending.reduce((s, fe) => s + fe.amount, 0);
  if (!confirm(`Pagar ${pending.length} gastos fijos por $${formatNumber(total)}?`)) return;
  pending.forEach(fe => {
    const idx = db.fixedExpenses.indexOf(fe);
    payFixedExpense(idx);
  });
}

function deleteFixedExpense(idx) {
  if (!confirm('¿Eliminar este gasto fijo?')) return;
  db.fixedExpenses.splice(idx, 1);
  saveDB();
}

