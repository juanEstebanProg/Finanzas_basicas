// ============================================================
//  DB
// ============================================================
const db = JSON.parse(localStorage.getItem('financeDB')) || {
  movements: [],
  debts: [],
  incomeFunds: [],
  fortnights: [],
  fixedExpenses: [],
  categories: [],       // { id, name, subcategories: [{id, name}] }
  calendarMode: 'diario'
};

// migrate old debts that don't have debtCategory
db.debts.forEach(d => {
  if (!d.debtCategory) {
    // old 'meDeben' => 'presto', old 'debo' => 'mePrestaron'
    if (d.type === 'meDeben') d.debtCategory = 'presto';
    else d.debtCategory = 'mePrestaron';
  }
});

ensureDBDefaults(); // v2: valores por defecto de los datos nuevos

let currentDate = new Date();
let chart;
let chartType = 'pie';
let chartMonthInitialized = false; // v2: el gráfico arranca en el mes actual
let selectedDay = null;
let calendarMode = db.calendarMode || 'diario';

// ============================================================
//  UTILS
// ============================================================
function formatNumber(num) {
  if (num === null || num === undefined) return '0';
  return new Intl.NumberFormat('es-CO', { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(num);
}

function parseColombianNumber(str) {
  if (!str) return 0;
  return parseFloat(str.replace(/\./g, '').replace(',', '.')) || 0;
}

function saveDB() {
  db.calendarMode = calendarMode;
  if (!db.predictions) db.predictions = [];
  if (!db.categories) db.categories = [];
  localStorage.setItem('financeDB', JSON.stringify(db));
  updateIncomeFunds();
  updateBalance();
  renderCalendarSection();
  renderDebts();
  afterSaveExtras();
  renderChart();
  populateMonthSelect();
  updateIncomeSelect();
  renderSummaryCards();
  populateCategorySelects();
  renderSavingsGoals();   // v2
  renderReportBanner();   // v2
}

function formatDate(dateStr) {
  const [year, month, day] = dateStr.split('-');
  const date = new Date(year, month - 1, day);
  return date.toLocaleDateString('es-CO', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
}

function formatInputNumber(event) {
  const input = event.target;
  let value = input.value.replace(/\./g, '');
  if (!/^[\d,]*$/.test(value) && value !== '') value = value.replace(/[^\d,]/g, '');
  const parts = value.split(',');
  if (parts.length > 2) value = parts[0] + ',' + parts.slice(1).join('');
  let integerPart = parts[0];
  const decimalPart = parts.length > 1 ? ',' + parts[1].slice(0, 2) : '';
  integerPart = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  input.value = integerPart + decimalPart;
}

function initAutoFormat() {
  document.querySelectorAll('input[inputmode="decimal"]').forEach(input => {
    input.removeEventListener('input', formatInputNumber);
    input.addEventListener('input', formatInputNumber);
  });
}

// ============================================================
//  INCOME FUNDS
// ============================================================
function updateIncomeFunds() {
  const incomeFundsMap = new Map();
  db.incomeFunds.forEach(f => incomeFundsMap.set(f.id, f));
  db.movements.forEach(m => {
    if (m.type === 'ingreso' && !incomeFundsMap.has(m.id)) {
      incomeFundsMap.set(m.id, { id: m.id, title: m.title, originalAmount: m.amount, remaining: m.amount });
    }
  });
  const incomeIds = new Set(db.movements.filter(m => m.type === 'ingreso').map(m => m.id));
  for (let id of incomeFundsMap.keys()) {
    if (!incomeIds.has(id) && !db.movements.some(m => m.incomeSourceId === id)) {
      incomeFundsMap.delete(id);
    }
  }
  db.incomeFunds = Array.from(incomeFundsMap.values());
}

function updateIncomeSelect() {
  const select = document.getElementById('incomeSourceSelect');
  if (!select) return;
  select.innerHTML = '<option value="">Cargar a:</option>';
  db.incomeFunds.forEach(fund => {
    if (fund.remaining > 0) {
      const option = document.createElement('option');
      option.value = fund.id;
      option.textContent = `${fund.title} ($${formatNumber(fund.remaining)} disponibles)`;
      select.appendChild(option);
    }
  });
  // v2: usar ahorros de una meta
  (db.savingsGoals || []).forEach(g => {
    if (g.saved > 0) {
      const option = document.createElement('option');
      option.value = 'goal-' + g.id;
      option.textContent = `💰 Ahorro: ${g.name} ($${formatNumber(g.saved)})`;
      select.appendChild(option);
    }
  });
  updateDebtIncomeSelect(); // v2: mismo selector en el formulario de deudas
}

function toggleIncomeSelect() {
  const type = document.getElementById('movType').value;
  const incomeSelect = document.getElementById('incomeSourceSelect');
  if (incomeSelect) {
    incomeSelect.style.display = type === 'egreso' ? 'block' : 'none';
    if (type === 'egreso') updateIncomeSelect();
  }
}

// ============================================================
//  BALANCE
// ============================================================
function updateBalance() {
  let total = 0;
  db.movements.forEach(m => {
    if (m.type === 'ingreso') total += m.amount;
    else total -= m.amount;
  });
  const el = document.getElementById('balance');
  if (el) el.innerHTML = `$${formatNumber(total)}`;
}

// ============================================================
//  SUMMARY CARDS
// ============================================================
function renderSummaryCards() {
  const container = document.getElementById('summaryCards');
  if (!container) return;
  let totalIngresos = 0, totalEgresos = 0, totalMeDeben = 0, totalDebo = 0;
  db.movements.forEach(m => {
    if (m.type === 'ingreso') totalIngresos += m.amount;
    else totalEgresos += m.amount;
  });
  db.debts.forEach(d => {
    const cat = d.debtCategory || d.type;
    if (cat === 'meDeben' || cat === 'presto') totalMeDeben += (d.remaining || 0);
    else totalDebo += (d.remaining || 0);
  });
  container.innerHTML = `
    <h2 style="color:#f1f5f9;font-size:1.2rem;font-weight:700;margin-bottom:0.8rem;">Resumen detallado</h2>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:0.75rem;">
      <div style="background:#16a34a;border-radius:12px;padding:1rem;">
        <div style="color:#dcfce7;font-size:0.85rem;">Ingresos</div>
        <div style="color:#fff;font-size:1.3rem;font-weight:700;">+$${formatNumber(totalIngresos)}</div>
      </div>
      <div style="background:#dc2626;border-radius:12px;padding:1rem;">
        <div style="color:#fee2e2;font-size:0.85rem;">Egresos</div>
        <div style="color:#fff;font-size:1.3rem;font-weight:700;">-$${formatNumber(totalEgresos)}</div>
      </div>
      <div style="background:#2563eb;border-radius:12px;padding:1rem;">
        <div style="color:#dbeafe;font-size:0.85rem;">Me deben / Presté</div>
        <div style="color:#fff;font-size:1.3rem;font-weight:700;">$${formatNumber(totalMeDeben)}</div>
      </div>
      <div style="background:#c2410c;border-radius:12px;padding:1rem;">
        <div style="color:#ffedd5;font-size:0.85rem;">Debo / Me prestaron</div>
        <div style="color:#fbbf24;font-size:1.3rem;font-weight:700;">$${formatNumber(totalDebo)}</div>
      </div>
    </div>`;
  container.innerHTML += savingsSummaryHTML(); // v2: ahorrado / disponible
}

// ============================================================
//  CHART
// ============================================================
function renderChart() {
  const monthSelect = document.getElementById('chartMonthSelect');
  const groupBySelect = document.getElementById('chartGroupBy');
  if (!monthSelect) return;
  const selectedMonth = monthSelect.value;
  const groupBy = groupBySelect ? groupBySelect.value : 'title';

  let filteredMovements = db.movements.filter(m => m.type === 'egreso');
  if (selectedMonth) filteredMovements = filteredMovements.filter(m => m.date.slice(0, 7) === selectedMonth);

  const data = {};
  filteredMovements.forEach(m => {
    let key;
    if (groupBy === 'category') {
      const cat = m.categoryId && db.categories
        ? db.categories.find(c => String(c.id) === String(m.categoryId))
        : null;
      key = cat ? cat.name : 'Sin categoría';
    } else {
      key = m.title;
    }
    data[key] = (data[key] || 0) + m.amount;
  });

  const emptyMsg = document.getElementById('chartEmptyMsg'); // v2
  if (emptyMsg) {
    emptyMsg.style.display = Object.keys(data).length === 0 ? 'block' : 'none';
    emptyMsg.textContent = selectedMonth
      ? 'Aún no hay gastos en este mes. Cada gasto que anotes aparecerá aquí.'
      : 'Aún no hay gastos registrados.';
  }
  if (chart) chart.destroy();
  const canvas = document.getElementById('expensesChart');
  if (!canvas) return;
  if (typeof Chart === 'undefined') return; // v2: sin librería no se rompe la app
  const ctx = canvas.getContext('2d');
  const colors = ['#ef4444','#3b82f6','#22c55e','#f59e0b','#8b5cf6','#ec4899','#14b8a6','#f97316','#6366f1','#10b981','#e11d48','#0ea5e9','#84cc16','#d97706','#7c3aed'];
  chart = new Chart(ctx, {
    type: chartType,
    data: {
      labels: Object.keys(data),
      datasets: [{
        data: Object.values(data),
        backgroundColor: colors.slice(0, Object.keys(data).length)
      }]
    },
    options: {
      responsive: true,
      plugins: {
        legend: { position: 'bottom', labels: { color: '#e5e7eb', font: { size: 11 } } },
        tooltip: { callbacks: { label: (ctx) => ` $${formatNumber(ctx.raw)}` } }
      }
    }
  });
}

function toggleChartType() {
  chartType = chartType === 'pie' ? 'bar' : 'pie';
  renderChart();
}

function populateMonthSelect() {
  const monthSelect = document.getElementById('chartMonthSelect');
  if (!monthSelect) return;
  const prevSelected = monthSelect.value; // v2
  const currentKey = todayLocalISO().slice(0, 7);
  const months = new Set([currentKey]); // v2: el mes actual siempre aparece
  db.movements.forEach(m => { if (m.type === 'egreso') months.add(m.date.slice(0, 7)); });
  while (monthSelect.options.length > 1) monthSelect.remove(1);
  Array.from(months).sort().reverse().forEach(month => {
    const [year, monthNum] = month.split('-');
    const date = new Date(year, monthNum - 1, 1);
    const option = document.createElement('option');
    option.value = month;
    option.text = date.toLocaleDateString('es-CO', { month: 'long', year: 'numeric' });
    monthSelect.appendChild(option);
  });
  // v2: la primera vez empieza en el mes actual; después respeta lo que elija la persona
  if (!chartMonthInitialized) {
    monthSelect.value = currentKey;
    chartMonthInitialized = true;
  } else if (Array.from(monthSelect.options).some(o => o.value === prevSelected)) {
    monthSelect.value = prevSelected;
  }
}

// ============================================================
//  EXPORT / IMPORT
// ============================================================
function exportTXT() {
  const exportData = {
    movements: db.movements, debts: db.debts, incomeFunds: db.incomeFunds,
    fortnights: db.fortnights, fixedExpenses: db.fixedExpenses,
    predictions: db.predictions || [], categories: db.categories || [],
    savingsGoals: db.savingsGoals || [], people: db.people || [], tips: db.tips, reports: db.reports // v2
  };
  // v2: en el navegador descarga igual que antes; en la app Android abre "Guardar/Compartir"
  saveFileCrossPlatform('finanzas_completas.json', new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' }));
}

function importTXT() { document.getElementById('fileInput').click(); }

function handleFileSelect(input) {
  const file = input.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = function(e) {
    try {
      const importedData = JSON.parse(e.target.result);
      if (importedData.movements && Array.isArray(importedData.movements)) {
        const action = db.movements.length === 0 ? true : confirm('Aceptar: Añadir | Cancelar: Reemplazar');
        if (action) {
          db.movements.push(...importedData.movements);
          if (importedData.debts) db.debts.push(...importedData.debts);
          if (importedData.incomeFunds) db.incomeFunds.push(...importedData.incomeFunds);
          if (importedData.fortnights) db.fortnights.push(...(importedData.fortnights || []));
          if (importedData.fixedExpenses) db.fixedExpenses.push(...(importedData.fixedExpenses || []));
          if (importedData.predictions) db.predictions.push(...(importedData.predictions || []));
          if (importedData.categories) db.categories.push(...(importedData.categories || []));
        } else {
          db.movements = importedData.movements;
          db.debts = importedData.debts || [];
          db.incomeFunds = importedData.incomeFunds || [];
          db.fortnights = importedData.fortnights || [];
          db.fixedExpenses = importedData.fixedExpenses || [];
          db.predictions = importedData.predictions || [];
          db.categories = importedData.categories || [];
        }
        const conocidas = action ? (db.people || []) : [];
      db.people = [...conocidas, ...(importedData.people || []).filter(p => !conocidas.some(q => sameName(q.name, p.name)))];
      mergeImportedExtras(importedData, !action); // v2
        saveDB();
        alert(`Importación exitosa: ${importedData.movements.length} movimientos`);
      }
    } catch (err) { alert('Error al importar el archivo.'); }
    input.value = '';
  };
  reader.readAsText(file);
}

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
// ============================================================
//  FILTER
// ============================================================
function onFilterCatChange() {
  const catId = document.getElementById('filterCategory').value;
  const subSel = document.getElementById('filterSubCategory');
  subSel.innerHTML = '<option value="">Todas las subcategorías</option>';
  if (catId) {
    const cat = (db.categories || []).find(c => String(c.id) === catId);
    if (cat && cat.subcategories && cat.subcategories.length > 0) {
      cat.subcategories.forEach(s => {
        subSel.innerHTML += `<option value="${s.id}">${s.name}</option>`;
      });
      subSel.style.display = 'block';
    } else {
      subSel.style.display = 'none';
    }
  } else {
    subSel.style.display = 'none';
  }
  renderFiltered();
}

function renderFiltered() {
  const filterResults = document.getElementById('filterResults');
  const filterTitle = document.getElementById('filterTitle');
  const filterAmountInput = document.getElementById('filterAmount');
  const filterCatEl = document.getElementById('filterCategory');
  const filterSubCatEl = document.getElementById('filterSubCategory');
  const filterTypeEl = document.getElementById('filterType');
  const minAmount = parseColombianNumber(filterAmountInput.value);
  const catId = filterCatEl ? filterCatEl.value : '';
  const subCatId = filterSubCatEl ? filterSubCatEl.value : '';
  const typeFilter = filterTypeEl ? filterTypeEl.value : '';
  filterResults.innerHTML = '';
  const filtered = db.movements
    .filter(m => {
      if (!m.title.toLowerCase().includes(filterTitle.value.toLowerCase())) return false;
      if (m.amount < minAmount) return false;
      if (catId && String(m.categoryId) !== catId) return false;
      if (subCatId && String(m.subCategoryId) !== subCatId) return false;
      if (typeFilter && m.type !== typeFilter) return false;
      return true;
    })
    .sort((a, b) => new Date(b.date) - new Date(a.date));
  if (filtered.length === 0) { filterResults.innerHTML = '<p style="color:#64748b;">No se encontraron movimientos</p>'; return; }
  filterResults.innerHTML = filterBulkBarHTML(filtered); // v2: borrar resultados (doble confirmación)
  filtered.forEach(m => {
    const [year, month, day] = m.date.split('-');
    const catBadge = getCatBadgeHTML(m.categoryId, m.subCategoryId);
    filterResults.innerHTML += `
      <div class="movement-item">
        <div>
          <strong>${day}/${month}/${year}</strong>
          <div>${m.title}${catBadge} — ${m.type === 'ingreso' ? '➕' : '➖'} $${formatNumber(m.amount)}</div>
          ${m.desc ? `<small>${m.desc}</small>` : ''}
        </div>
        <div class="movement-actions">
          <button class="secondary" onclick="editMovement(${m.id})">✏️</button>
          <button class="danger" onclick="deleteMovement(${m.id})">🗑️</button>
        </div>
      </div>`;
  });
}

// ============================================================
//  FILTROS — borrar resultados (doble confirmación)
// ============================================================
let lastFilteredIds = [];

function filterBulkBarHTML(filtered) {
  lastFilteredIds = filtered.map(m => m.id);
  return `
    <div class="filter-bulk">
      <span>${filtered.length} resultado${filtered.length === 1 ? '' : 's'}</span>
      <button class="danger" onclick="deleteFilteredResults()">🗑️ Borrar estos ${filtered.length}</button>
    </div>`;
}

function deleteFilteredResults() {
  const ids = lastFilteredIds.filter(id => db.movements.some(m => m.id === id));
  if (!ids.length) { showToast('No hay resultados para borrar.', 'info'); return; }
  const movs = db.movements.filter(m => ids.includes(m.id));
  const ing = movs.filter(m => m.type === 'ingreso').reduce((s, m) => s + m.amount, 0);
  const egr = movs.filter(m => m.type === 'egreso').reduce((s, m) => s + m.amount, 0);
  const n = ids.length;
  if (!confirm(`Vas a eliminar ${n} movimiento${n === 1 ? '' : 's'} (ingresos ${money(ing)}, egresos ${money(egr)}).\n\nSolo se borran los que ves en los resultados. ¿Continuar?`)) return;
  if (!confirm(`ÚLTIMA CONFIRMACIÓN\n\n${n} movimiento${n === 1 ? '' : 's'} se eliminará${n === 1 ? '' : 'n'} definitivamente y no se podrá${n === 1 ? '' : 'n'} recuperar.\n\n¿Borrar ahora?`)) return;
  ids.forEach(id => deleteMovement(id, false, true));
  saveDB();
  if (selectedDay) showDayMovements(selectedDay);
  renderFiltered();
  showToast(`Se eliminaron ${n} movimiento${n === 1 ? '' : 's'}.`, 'info');
}

function refreshFilterIfVisible() {
  const v = document.getElementById('filter');
  if (v && v.classList.contains('active')) renderFiltered();
}

// ============================================================
//  METAS DE AHORRO
//  El dinero ahorrado NO sale del balance: se "aparta".
//  Disponible = Balance − Total ahorrado.
// ============================================================
const SAVINGS_MILESTONES = [10, 25, 50, 75, 100];
const GOAL_COLORS = ['#14b8a6', '#6366f1', '#f59e0b', '#ec4899', '#22c55e', '#3b82f6'];

function getTotalSaved() {
  return (db.savingsGoals || []).reduce((s, g) => s + (g.saved || 0), 0);
}
function getAvailableBalance() { return getCurrentBalance() - getTotalSaved(); }
function goalPct(g) { return g.target > 0 ? Math.max(0, Math.min(100, (g.saved / g.target) * 100)) : 0; }
function isGoalComplete(g) { return g.saved >= g.target - 0.005; }
function isGoalAchieved(g) { return !!g.achievedAt || isGoalComplete(g); }
function roundMoney(n) { return Math.round(n * 100) / 100; }

function openGoalModal() {
  const modal = document.getElementById('goalModal');
  if (!modal) return;
  document.getElementById('goalName').value = '';
  document.getElementById('goalTarget').value = '';
  modal.style.display = 'flex';
  document.getElementById('goalName').focus();
}
function closeGoalModal() {
  const modal = document.getElementById('goalModal');
  if (modal) modal.style.display = 'none';
}

function saveGoal() {
  const name = document.getElementById('goalName').value.trim();
  const target = parseColombianNumber(document.getElementById('goalTarget').value);
  if (!name) { showToast('Ponle un nombre a tu meta (ej: Vacaciones).', 'warn'); return; }
  if (!(target > 0)) { showToast('Escribe cuánto quieres ahorrar para esta meta.', 'warn'); return; }
  db.savingsGoals.push({
    id: Date.now(),
    name: name.slice(0, 40),
    target: roundMoney(target),
    saved: 0,
    createdAt: todayLocalISO(),
    achievedAt: null,
    milestonesReached: [],
    contributions: []
  });
  closeGoalModal();
  saveDB();
  showToast(`Meta «${name.slice(0, 40)}» creada. Cada aporte, por pequeño que sea, cuenta.`, 'ok');
}

function addGoalContribution(id) {
  const g = db.savingsGoals.find(x => String(x.id) === String(id));
  if (!g) return;
  const input = document.getElementById('goalAmt-' + g.id);
  const amount = roundMoney(parseColombianNumber(input ? input.value : ''));
  if (!(amount > 0)) { showToast('Escribe cuánto quieres ahorrar.', 'warn'); return; }
  if (isGoalComplete(g)) { showToast('Esta meta ya está completa. Puedes crear otra meta nueva.', 'info'); return; }
  const remaining = roundMoney(g.target - g.saved);
  if (amount > remaining) { showToast(`Para completar esta meta solo faltan ${money(remaining)}.`, 'warn', 6500); return; }
  const available = getAvailableBalance();
  if (amount > available + 0.005) {
    showToast(`Solo tienes ${money(Math.max(0, available))} disponibles sin apartar. Registra un ingreso o ahorra un monto menor.`, 'warn', 7000);
    return;
  }

  g.saved = roundMoney(g.saved + amount);
  g.contributions.push({ id: Date.now(), date: todayLocalISO(), amount: amount, type: 'aporte' });
  const pct = goalPct(g);
  const crossed = SAVINGS_MILESTONES.filter(m => pct >= m - 1e-9 && !g.milestonesReached.includes(m));
  crossed.forEach(m => g.milestonesReached.push(m));
  if (isGoalComplete(g) && !g.achievedAt) g.achievedAt = todayLocalISO();

  saveDB();

  let msg = `Gracias por ahorrar ${money(amount)}. Llevas ${money(g.saved)} de ${money(g.target)} (${Math.floor(pct)}%) en «${g.name}».`;
  if (crossed.length) {
    const top = crossed[crossed.length - 1];
    msg = top === 100
      ? `Meta «${g.name}» completada: ${money(g.target)}. Lo lograste aporte a aporte. Gracias por ahorrar ${money(amount)}.`
      : `Alcanzaste el ${top}% de «${g.name}». Gracias por ahorrar ${money(amount)}: cada aporte cuenta.`;
  }
  showToast(msg, 'success', 7500);
}

function deleteGoal(id) {
  const g = db.savingsGoals.find(x => String(x.id) === String(id));
  if (!g) return;
  const extra = g.saved > 0
    ? `\n\nLos ${money(g.saved)} ahorrados en esta meta dejarán de estar apartados y volverán a contarse como disponibles (no se pierden de tu balance).`
    : '';
  if (!confirm(`¿Eliminar la meta «${g.name}»?${extra}`)) return;
  db.savingsGoals = db.savingsGoals.filter(x => String(x.id) !== String(id));
  saveDB();
  showToast('Meta eliminada.', 'info');
}

// Uso de ahorros desde un egreso ("Cargar a: Ahorro …")
function applyGoalUse(goal, movement) {
  goal.saved = roundMoney(Math.max(0, goal.saved - movement.amount));
  goal.contributions.push({
    id: movement.id + 1, date: movement.date, amount: movement.amount, type: 'uso',
    note: movement.title, movementId: movement.id
  });
}

function restoreGoalUse(movement) {
  if (!movement.savingsGoalId) return;
  const g = (db.savingsGoals || []).find(x => String(x.id) === String(movement.savingsGoalId));
  if (!g) return;
  g.saved = roundMoney(g.saved + (movement.savingsUsed || movement.amount));
  g.contributions = g.contributions.filter(c => c.movementId !== movement.id);
}

function goalCardHTML(g, idx) {
  const color = GOAL_COLORS[idx % GOAL_COLORS.length];
  const pct = goalPct(g);
  const complete = isGoalComplete(g);
  const chips = SAVINGS_MILESTONES.map(m =>
    `<span class="milestone-chip${pct >= m - 1e-9 ? ' on' : ''}" style="${pct >= m - 1e-9 ? `background:${color}33;color:${color};border-color:${color};` : ''}">${pct >= m - 1e-9 ? '✓ ' : ''}${m}%</span>`).join('');
  const next = SAVINGS_MILESTONES.find(m => pct < m - 1e-9);
  const nextText = complete
    ? `<div class="goal-next" style="color:${color};">🎉 Meta lograda${g.achievedAt ? ' el ' + escapeHTML(g.achievedAt.split('-').reverse().join('/')) : ''}.</div>`
    : `<div class="goal-next">Próximo hito: <strong>${next}%</strong> (te faltan ${money(g.target * next / 100 - g.saved)}).</div>`;
  const history = (g.contributions || []).slice(-8).reverse().map(c => {
    const [y, m, d] = c.date.split('-');
    return `<div class="goal-hist-row"><span>${d}/${m}/${y} · ${c.type === 'aporte' ? 'Aporte' : 'Uso: ' + escapeHTML(c.note || '')}</span><span style="color:${c.type === 'aporte' ? '#22c55e' : '#f59e0b'};">${c.type === 'aporte' ? '+' : '−'}${money(c.amount)}</span></div>`;
  }).join('');
  return `
    <div class="card goal-card" style="border-left:4px solid ${color};">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;">
        <strong style="font-size:1rem;">${escapeHTML(g.name)}</strong>
        <button class="danger" onclick="deleteGoal(${g.id})" aria-label="Eliminar meta ${escapeHTML(g.name)}" style="padding:0.25rem 0.55rem;">🗑️</button>
      </div>
      <div style="display:flex;justify-content:space-between;margin:0.5rem 0 0.3rem;">
        <span style="color:#94a3b8;font-size:0.85rem;">Ahorrado ${money(g.saved)} de ${money(g.target)}</span>
        <span style="color:${color};font-weight:700;">${Math.floor(pct)}%</span>
      </div>
      <div class="progress-bar-container"><div class="progress-bar-fill" style="width:${pct}%;background:${color};"></div></div>
      <div class="milestone-row">${chips}</div>
      ${nextText}
      ${complete ? '' : `
      <div style="display:flex;gap:0.5rem;align-items:center;margin-top:0.6rem;">
        <input type="text" id="goalAmt-${g.id}" placeholder="¿Cuánto ahorras hoy?" inputmode="decimal" oninput="formatInputNumber(event)" style="flex:1;margin:0;" />
        <button class="primary" onclick="addGoalContribution(${g.id})" style="width:auto;padding:0.5rem 0.9rem;margin:0;white-space:nowrap;">Ahorrar</button>
      </div>`}
      ${history ? `<details class="goal-hist"><summary>Historial</summary>${history}</details>` : ''}
    </div>`;
}

function renderSavingsGoals() {
  const el = document.getElementById('savingsContent');
  if (!el) return;
  const goals = db.savingsGoals || [];
  const total = getTotalSaved();
  const avail = getAvailableBalance();
  let html = `
    <div class="card savings-total">
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:0.75rem;">
        <div><div style="color:#94a3b8;font-size:0.8rem;">Total ahorrado</div><div style="color:#14b8a6;font-size:1.25rem;font-weight:700;">${money(total)}</div></div>
        <div><div style="color:#94a3b8;font-size:0.8rem;">Disponible sin apartar</div><div style="color:${avail < 0 ? '#ef4444' : '#a5b4fc'};font-size:1.25rem;font-weight:700;">${money(avail)}</div></div>
      </div>
      ${avail < 0 ? '<div style="color:#fca5a5;font-size:0.8rem;margin-top:0.5rem;">Tus ahorros apartados superan tu balance actual. Revisa tus movimientos.</div>' : ''}
      <div style="color:#64748b;font-size:0.78rem;margin-top:0.5rem;">Ahorrar no resta de tu balance: es dinero que apartas para una meta.</div>
    </div>`;
  if (!goals.length) {
    html += `
      <div class="pred-empty">
        <div class="pred-empty-icon">🎯</div>
        <div class="pred-empty-title">Aún no tienes metas</div>
        <div class="pred-empty-sub">Empieza con una meta pequeña. Lo importante es el hábito.</div>
        <button class="primary" onclick="openGoalModal()" style="margin-top:1.2rem;max-width:260px;">Crear mi primera meta</button>
      </div>`;
  } else {
    goals.forEach((g, i) => { html += goalCardHTML(g, i); });
  }
  el.innerHTML = html;
  initAutoFormat();
}

function savingsSummaryHTML() {
  const goals = db.savingsGoals || [];
  const total = getTotalSaved();
  if (!goals.length && total === 0) return '';
  const avail = getAvailableBalance();
  return `
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:0.75rem;margin-top:0.75rem;cursor:pointer;" onclick="drawerNav('savings')" role="button" tabindex="0" aria-label="Ir a metas de ahorro">
      <div style="background:#0f766e;border-radius:12px;padding:1rem;">
        <div style="color:#ccfbf1;font-size:0.85rem;">💰 Ahorrado</div>
        <div style="color:#fff;font-size:1.3rem;font-weight:700;">${money(total)}</div>
      </div>
      <div style="background:#4338ca;border-radius:12px;padding:1rem;">
        <div style="color:#e0e7ff;font-size:0.85rem;">Disponible</div>
        <div style="color:${avail < 0 ? '#fecaca' : '#fff'};font-size:1.3rem;font-weight:700;">${money(avail)}</div>
      </div>
    </div>`;
}

// Bloque para "Ver detalle" (Detalle de Ingresos)
function savingsDetailHTML() {
  const goals = db.savingsGoals || [];
  if (!goals.length) return '';
  const total = getTotalSaved();
  const rows = goals.map(g => `
    <div style="display:flex;justify-content:space-between;font-size:0.85rem;color:#94a3b8;margin-top:0.25rem;">
      <span>«${escapeHTML(g.name)}»</span><span>${money(g.saved)} de ${money(g.target)} (${Math.floor(goalPct(g))}%)</span>
    </div>`).join('');
  return `
    <hr style="border-color:#334155;margin:1rem 0;">
    <div class="income-detail-item" style="border-left:4px solid #14b8a6;">
      <div style="display:flex;justify-content:space-between;">
        <strong>💰 Ahorro</strong><span style="color:#14b8a6;font-weight:700;">${money(total)}</span>
      </div>
      ${rows}
      <small style="color:#64748b;display:block;margin-top:0.4rem;">Disponible sin apartar: ${money(getAvailableBalance())}</small>
    </div>`;
}

// ============================================================
//  REPORTES FINANCIEROS (mensual / semestral) + PDF
// ============================================================
let reportState = { type: 'monthly', key: '' };
let reportBannerHidden = false;

function fmtDateES(iso) { const [y, m, d] = iso.split('-'); return `${d}/${m}/${y}`; }

function getReportSpec(type, key) {
  if (type === 'semester') {
    const [y, s] = key.split('-S');
    const year = Number(y), first = s === '1';
    const months = (first ? [1, 2, 3, 4, 5, 6] : [7, 8, 9, 10, 11, 12]).map(n => `${year}-${String(n).padStart(2, '0')}`);
    return {
      type, key, months,
      label: `${first ? 'Primer' : 'Segundo'} semestre ${year}`,
      start: `${year}-${first ? '01' : '07'}-01`,
      end: `${year}-${first ? '06-30' : '12-31'}`
    };
  }
  const [y, m] = key.split('-').map(Number);
  const last = new Date(y, m, 0).getDate();
  return { type: 'monthly', key, months: [key], label: monthLabel(key), start: `${key}-01`, end: `${key}-${String(last).padStart(2, '0')}` };
}

function prevPeriodKey(type, key) {
  if (type === 'semester') {
    const [y, s] = key.split('-S');
    return s === '2' ? `${y}-S1` : `${Number(y) - 1}-S2`;
  }
  return prevMonthKeyOf(key);
}

function daysBetweenInclusive(a, b) {
  const pa = a.split('-').map(Number), pb = b.split('-').map(Number);
  const da = Date.UTC(pa[0], pa[1] - 1, pa[2]), dbb = Date.UTC(pb[0], pb[1] - 1, pb[2]);
  return Math.max(0, Math.round((dbb - da) / 86400000) + 1);
}

function buildReportData(type, key) {
  const spec = getReportSpec(type, key);
  const inRange = (m, s) => m.date >= s.start && m.date <= s.end;
  const movs = db.movements.filter(m => inRange(m, spec));
  const own = movs.filter(m => !isDebtMovement(m));
  const sum = arr => arr.reduce((t, m) => t + m.amount, 0);
  const ingresos = sum(own.filter(m => m.type === 'ingreso'));
  const gastosList = own.filter(m => m.type === 'egreso');
  const egresos = sum(gastosList);
  const debtIn = sum(movs.filter(m => m.type === 'ingreso' && isDebtMovement(m)));
  const debtOut = sum(movs.filter(m => m.type === 'egreso' && isDebtMovement(m)));

  const pSpec = getReportSpec(type, prevPeriodKey(type, key));
  const pOwn = db.movements.filter(m => inRange(m, pSpec) && !isDebtMovement(m));
  const prev = pOwn.length
    ? { label: pSpec.label, ingresos: sum(pOwn.filter(m => m.type === 'ingreso')), egresos: sum(pOwn.filter(m => m.type === 'egreso')) }
    : null;

  const catTotals = {}, titleTotals = {}, dayTotals = {};
  let sinCat = 0, biggest = null;
  gastosList.forEach(m => {
    const cat = m.categoryId ? (db.categories || []).find(c => String(c.id) === String(m.categoryId)) : null;
    const cname = cat ? cat.name : 'Sin categoría';
    if (!cat) sinCat += m.amount;
    catTotals[cname] = (catTotals[cname] || 0) + m.amount;
    const tk = (m.title || '').trim().toLowerCase() || 'sin título';
    if (!titleTotals[tk]) titleTotals[tk] = { name: (m.title || '').trim() || 'Sin título', amount: 0, count: 0 };
    titleTotals[tk].amount += m.amount;
    titleTotals[tk].count += 1;
    dayTotals[m.date] = (dayTotals[m.date] || 0) + m.amount;
    if (!biggest || m.amount > biggest.amount) biggest = { title: m.title, date: m.date, amount: m.amount };
  });

  const cats = Object.entries(catTotals).map(([name, amount]) => ({ name, amount, pct: egresos > 0 ? (amount / egresos) * 100 : 0 }))
    .sort((a, b) => b.amount - a.amount);
  const titles = Object.values(titleTotals).sort((a, b) => b.amount - a.amount).slice(0, 8)
    .map(t => ({ ...t, pct: egresos > 0 ? (t.amount / egresos) * 100 : 0 }));
  const peakEntry = Object.entries(dayTotals).sort((a, b) => b[1] - a[1])[0];
  const peakDay = peakEntry ? { date: peakEntry[0], amount: peakEntry[1] } : null;

  const byMonth = type === 'semester'
    ? spec.months.map(mk => {
        const mm = own.filter(m => m.date.slice(0, 7) === mk);
        const i = sum(mm.filter(m => m.type === 'ingreso')), e = sum(mm.filter(m => m.type === 'egreso'));
        return { key: mk, label: monthLabel(mk), ingresos: i, egresos: e, balance: i - e };
      })
    : [];

  let aportes = 0, usos = 0;
  (db.savingsGoals || []).forEach(g => (g.contributions || []).forEach(c => {
    if (c.date >= spec.start && c.date <= spec.end) { if (c.type === 'aporte') aportes += c.amount; else usos += c.amount; }
  }));

  const today = todayLocalISO();
  const endEff = spec.end > today ? today : spec.end;
  const days = endEff >= spec.start ? daysBetweenInclusive(spec.start, endEff) : 0;
  const balance = ingresos - egresos;
  const avgDaily = days > 0 ? egresos / days : 0;
  const savingsRate = ingresos > 0 ? (balance / ingresos) * 100 : null;
  const sinCatPct = egresos > 0 ? (sinCat / egresos) * 100 : 0;
  const debtInfo = evaluateDebtLoad(0);

  // Observaciones (tono neutral, sin juzgar)
  const insights = [];
  const pc = v => v.toFixed(1).replace('.', ',');
  if (!own.length && !movs.length) insights.push('No hay movimientos registrados en este período.');
  else {
    if (egresos > ingresos) insights.push(`Gastaste ${money(egresos - ingresos)} más de lo que ingresó en este período (déficit). Revisa si hay gastos que puedas ajustar.`);
    else if (ingresos > 0) insights.push(`Cerraste el período con un superávit de ${money(balance)} (${pc(savingsRate)}% de tus ingresos).`);
    if (cats.length && cats[0].pct >= 40 && cats[0].name !== 'Sin categoría') insights.push(`La categoría «${cats[0].name}» concentra el ${pc(cats[0].pct)}% de tus gastos.`);
    if (prev && prev.egresos > 0) {
      const ch = ((egresos - prev.egresos) / prev.egresos) * 100;
      if (ch >= 20) insights.push(`Tus gastos subieron ${pc(ch)}% frente a ${prev.label}.`);
      else if (ch <= -20) insights.push(`Tus gastos bajaron ${pc(Math.abs(ch))}% frente a ${prev.label}.`);
    }
    if (egresos > 0 && sinCatPct > 50) insights.push(`Más de la mitad de tus gastos (${pc(sinCatPct)}%) no tiene categoría. Categorizarlos hace este reporte más útil.`);
    if (aportes > 0) insights.push(`Destinaste ${money(aportes)} a tus metas de ahorro. Gracias por ahorrar.`);
    if (debtInfo.income && debtInfo.current.total > 0) {
      insights.push(`Tus cuotas de deuda actuales equivalen a ~${pc((debtInfo.current.total / debtInfo.income.amount) * 100)}% de tus ingresos mensuales (recomendado: hasta 30%).`);
    }
  }

  return { spec, count: movs.length, ingresos, egresos, balance, avgDaily, savingsRate, prev, cats, titles, biggest, peakDay,
    byMonth, aportes, usos, totalSaved: getTotalSaved(), debtIn, debtOut, insights };
}

function reportPctText(v) { return v.toFixed(1).replace('.', ',') + '%'; }

function reportHTML(d) {
  const kpi = (label, value, color) => `<div class="rep-kpi"><div class="rep-kpi-l">${label}</div><div class="rep-kpi-v" style="color:${color};">${value}</div></div>`;
  let html = `
    <div class="card">
      <h3 style="margin:0 0 0.2rem;">${escapeHTML(d.spec.label)}</h3>
      <div style="color:#64748b;font-size:0.8rem;">Del ${fmtDateES(d.spec.start)} al ${fmtDateES(d.spec.end)} · ${d.count} movimiento${d.count === 1 ? '' : 's'}</div>
      <div class="rep-grid">
        ${kpi('Ingresos', money(d.ingresos), '#22c55e')}
        ${kpi('Egresos', money(d.egresos), '#ef4444')}
        ${kpi('Balance del período', money(d.balance), d.balance >= 0 ? '#60a5fa' : '#f87171')}
        ${kpi('Gasto promedio diario', money(d.avgDaily), '#cbd5e1')}
      </div>
      <div class="rep-note">Ingresos y egresos no incluyen dinero de préstamos ni pagos de deudas (se muestran aparte).</div>
    </div>`;

  if (d.insights.length) {
    html += `<div class="card"><h3 style="margin-top:0;">📝 Observaciones</h3>${d.insights.map(t => `<div class="insight">${escapeHTML(t)}</div>`).join('')}</div>`;
  }

  if (d.cats.length) {
    html += `<div class="card"><h3 style="margin-top:0;">🏷️ Dónde más gastaste</h3>` + d.cats.slice(0, 8).map(c => `
      <div class="rep-bar-row">
        <div class="rep-bar-top"><span>${escapeHTML(c.name)}</span><span>${money(c.amount)} · ${reportPctText(c.pct)}</span></div>
        <div class="progress-bar-container"><div class="progress-bar-fill" style="width:${c.pct}%;background:#3b82f6;"></div></div>
      </div>`).join('') + `</div>`;
  }

  if (d.titles.length) {
    html += `<div class="card"><h3 style="margin-top:0;">🧾 En qué gastaste más</h3>` + d.titles.map(t => `
      <div class="rep-row"><span>${escapeHTML(t.name)}${t.count > 1 ? ` <small style="color:#64748b;">×${t.count}</small>` : ''}</span><span>${money(t.amount)}</span></div>`).join('') + `</div>`;
  }

  const hl = [];
  if (d.biggest) hl.push(`Mayor gasto individual: <strong>${escapeHTML(d.biggest.title)}</strong> (${money(d.biggest.amount)}, ${fmtDateES(d.biggest.date)}).`);
  if (d.peakDay && d.spec.type === 'monthly') hl.push(`Día con más gasto: <strong>${fmtDateES(d.peakDay.date)}</strong> (${money(d.peakDay.amount)}).`);
  if (d.savingsRate !== null) hl.push(`Porcentaje de ingresos que no gastaste: <strong>${reportPctText(d.savingsRate)}</strong>.`);
  if (d.prev) hl.push(`Frente a ${escapeHTML(d.prev.label)}: ingresos ${money(d.prev.ingresos)} → ${money(d.ingresos)}, egresos ${money(d.prev.egresos)} → ${money(d.egresos)}.`);
  if (d.aportes > 0 || d.usos > 0) hl.push(`Metas de ahorro: aportaste ${money(d.aportes)}${d.usos > 0 ? ` y usaste ${money(d.usos)}` : ''} en este período. Total ahorrado hoy: ${money(d.totalSaved)}.`);
  if (d.debtIn > 0 || d.debtOut > 0) hl.push(`Movimientos de deudas y préstamos: entradas ${money(d.debtIn)}, salidas ${money(d.debtOut)}.`);
  if (hl.length) html += `<div class="card"><h3 style="margin-top:0;">⭐ Destacados</h3>${hl.map(t => `<div class="insight">${t}</div>`).join('')}</div>`;

  if (d.byMonth.length) {
    html += `<div class="card"><h3 style="margin-top:0;">📅 Mes a mes</h3>
      <div class="amort-table-wrap"><table class="amort-table"><thead><tr><th>Mes</th><th>Ingresos</th><th>Egresos</th><th>Balance</th></tr></thead><tbody>` +
      d.byMonth.map(m => `<tr><td>${escapeHTML(m.label.split(' ')[0])}</td><td>${money(m.ingresos)}</td><td>${money(m.egresos)}</td><td style="color:${m.balance >= 0 ? '#22c55e' : '#ef4444'};">${money(m.balance)}</td></tr>`).join('') +
      `</tbody></table></div></div>`;
  }

  html += `<div class="rep-note" style="padding:0 0.3rem 1rem;">Informe orientativo generado con los datos que registraste. No es un documento tributario.</div>`;
  return html;
}

function pdfSafe(s) {
  return String(s === null || s === undefined ? '' : s)
    .replace(/[\u2013\u2014]/g, '-').replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2212/g, '-').replace(/\u2264/g, '<=').replace(/\u2192/g, '->').replace(/\u00D7/g, 'x').replace(/\u00A0/g, ' ')
    .replace(/[^\u0020-\u007E\u00A1-\u00FF]/g, '').replace(/\s{2,}/g, ' ').trim();
}

async function downloadReportPDF() {
  const lib = window.jspdf && window.jspdf.jsPDF;
  if (!lib) { showToast('No se pudo cargar el generador de PDF. Cierra y vuelve a abrir la app.', 'error'); return; }
  if (!reportState.key) { showToast('Elige primero un período.', 'warn'); return; }
  const d = buildReportData(reportState.type, reportState.key);
  const doc = new lib({ unit: 'pt', format: 'a4' });
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
  const M = 40, CW = W - 2 * M;
  let y = 0;
  const T = (s, x, yy, o) => doc.text(pdfSafe(s), x, yy, o);
  const ensure = h => { if (y + h > H - 50) { doc.addPage(); y = M; } };
  const section = title => {
    ensure(40); y += 10;
    doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.setTextColor(15, 23, 42); T(title, M, y);
    y += 6; doc.setDrawColor(203, 213, 225); doc.line(M, y, W - M, y); y += 15;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
  };
  const para = (text, rgb) => {
    doc.setFontSize(10); doc.setFont('helvetica', 'normal'); doc.setTextColor.apply(doc, rgb || [51, 65, 85]);
    doc.splitTextToSize(pdfSafe(text), CW).forEach(line => { ensure(15); T(line, M, y); y += 14; });
    y += 3;
  };
  const trunc = (s, n) => { s = pdfSafe(s); return s.length > n ? s.slice(0, n - 1) + '...' : s; };

  // Encabezado
  doc.setFillColor(2, 6, 23); doc.rect(0, 0, W, 88, 'F');
  doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(20); T('Reporte financiero', M, 40);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(12); T(`${d.spec.type === 'semester' ? 'Semestral' : 'Mensual'}: ${d.spec.label}`, M, 62);
  doc.setFontSize(9); doc.setTextColor(148, 163, 184); T(`Del ${fmtDateES(d.spec.start)} al ${fmtDateES(d.spec.end)}  |  ${d.count} movimientos`, M, 78);
  y = 112;

  // Indicadores
  const kp = [
    ['Ingresos', money(d.ingresos), [22, 163, 74]],
    ['Egresos', money(d.egresos), [220, 38, 38]],
    ['Balance del período', money(d.balance), d.balance >= 0 ? [37, 99, 235] : [220, 38, 38]],
    ['Gasto promedio diario', money(d.avgDaily), [71, 85, 105]]
  ];
  const bw = (CW - 30) / 4;
  kp.forEach((k, i) => {
    const x = M + i * (bw + 10);
    doc.setFillColor(241, 245, 249); doc.roundedRect(x, y, bw, 54, 6, 6, 'F');
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(100, 116, 139); T(k[0], x + 8, y + 17);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.setTextColor.apply(doc, k[2]); T(k[1], x + 8, y + 39);
  });
  y += 70;
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(100, 116, 139);
  T('Ingresos y egresos no incluyen dinero de préstamos ni pagos de deudas (se muestran aparte).', M, y); y += 8;

  if (d.insights.length) {
    section('Observaciones');
    d.insights.forEach(t => para('- ' + t));
  }

  if (d.cats.length) {
    section('Dónde más gastaste (por categoría)');
    d.cats.slice(0, 8).forEach(c => {
      ensure(22);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(51, 65, 85);
      T(trunc(c.name, 26), M, y + 9);
      const bx = M + 160, bmax = CW - 160 - 120;
      doc.setFillColor(226, 232, 240); doc.rect(bx, y, bmax, 10, 'F');
      doc.setFillColor(59, 130, 246); doc.rect(bx, y, Math.max(1, bmax * c.pct / 100), 10, 'F');
      T(`${money(c.amount)}  (${reportPctText(c.pct)})`, W - M, y + 9, { align: 'right' });
      y += 20;
    });
  }

  if (d.titles.length) {
    section('En qué gastaste más (por título)');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(100, 116, 139);
    T('Título', M, y); T('Veces', M + 300, y); T('Total', W - M - 70, y, { align: 'right' }); T('%', W - M, y, { align: 'right' });
    y += 13; doc.setFont('helvetica', 'normal'); doc.setTextColor(51, 65, 85);
    d.titles.forEach(t => {
      ensure(16);
      T(trunc(t.name, 46), M, y); T(String(t.count), M + 300, y);
      T(money(t.amount), W - M - 70, y, { align: 'right' }); T(reportPctText(t.pct), W - M, y, { align: 'right' });
      y += 15;
    });
  }

  if (d.byMonth.length) {
    section('Mes a mes');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(100, 116, 139);
    T('Mes', M, y); T('Ingresos', M + 230, y, { align: 'right' }); T('Egresos', M + 360, y, { align: 'right' }); T('Balance', W - M, y, { align: 'right' });
    y += 13; doc.setFont('helvetica', 'normal');
    d.byMonth.forEach(m => {
      ensure(16);
      doc.setTextColor(51, 65, 85); T(m.label.split(' ')[0], M, y);
      T(money(m.ingresos), M + 230, y, { align: 'right' }); T(money(m.egresos), M + 360, y, { align: 'right' });
      if (m.balance < 0) doc.setTextColor(220, 38, 38); else doc.setTextColor(22, 163, 74);
      T(money(m.balance), W - M, y, { align: 'right' });
      y += 15;
    });
  }

  const hl = [];
  if (d.biggest) hl.push(`Mayor gasto individual: ${d.biggest.title} (${money(d.biggest.amount)}, ${fmtDateES(d.biggest.date)}).`);
  if (d.peakDay && d.spec.type === 'monthly') hl.push(`Día con más gasto: ${fmtDateES(d.peakDay.date)} (${money(d.peakDay.amount)}).`);
  if (d.savingsRate !== null) hl.push(`Porcentaje de ingresos que no gastaste: ${reportPctText(d.savingsRate)}.`);
  if (d.prev) hl.push(`Frente a ${d.prev.label}: ingresos ${money(d.prev.ingresos)} -> ${money(d.ingresos)}, egresos ${money(d.prev.egresos)} -> ${money(d.egresos)}.`);
  if (d.aportes > 0 || d.usos > 0) hl.push(`Metas de ahorro: aportaste ${money(d.aportes)}${d.usos > 0 ? ` y usaste ${money(d.usos)}` : ''} en este período. Total ahorrado hoy: ${money(d.totalSaved)}.`);
  if (d.debtIn > 0 || d.debtOut > 0) hl.push(`Deudas y préstamos: entradas ${money(d.debtIn)}, salidas ${money(d.debtOut)}.`);
  if (hl.length) { section('Destacados'); hl.forEach(t => para('- ' + t)); }

  // Pie de página
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(148, 163, 184);
    T(`Generado por Finanzas Personales el ${fmtDateES(todayLocalISO())}. Informe orientativo, no es un documento tributario.`, M, H - 24);
    T(`Página ${p} de ${pages}`, W - M, H - 24, { align: 'right' });
  }

  const ok = await saveFileCrossPlatform(`reporte_${d.spec.key}.pdf`, doc.output('blob'));
  if (ok && isNativeApp() === false) showToast('PDF descargado.', 'ok', 3500);
}

function markReportSeen(type, key) {
  const spec = getReportSpec(type, key);
  if (spec.end >= todayLocalISO()) return; // el período en curso aún no cuenta como "revisado"
  const k = `${type}:${key}`;
  if (!db.reports.generated[k]) {
    db.reports.generated[k] = todayLocalISO();
    persistDB();
    renderReportBanner();
  }
}

function populateReportPeriods() {
  const typeSel = document.getElementById('reportType');
  const perSel = document.getElementById('reportPeriod');
  if (!typeSel || !perSel) return;
  typeSel.value = reportState.type;
  const nowKey = todayLocalISO().slice(0, 7);
  const keys = new Set();
  if (reportState.type === 'monthly') {
    keys.add(nowKey);
    db.movements.forEach(m => keys.add(m.date.slice(0, 7)));
    if (reportState.key && /^\d{4}-\d{2}$/.test(reportState.key)) keys.add(reportState.key);
  } else {
    const semOf = k => `${k.slice(0, 4)}-S${Number(k.slice(5, 7)) <= 6 ? 1 : 2}`;
    keys.add(semOf(nowKey));
    db.movements.forEach(m => keys.add(semOf(m.date.slice(0, 7))));
    if (reportState.key && /^\d{4}-S[12]$/.test(reportState.key)) keys.add(reportState.key);
  }
  const sorted = Array.from(keys).sort().reverse();
  const curSpec = k => getReportSpec(reportState.type, k);
  perSel.innerHTML = sorted.map(k => {
    const s = curSpec(k);
    const open = s.end >= todayLocalISO();
    return `<option value="${k}">${escapeHTML(s.label)}${open ? ' (en curso)' : ''}</option>`;
  }).join('');
  if (!keys.has(reportState.key)) {
    const pm = prevMonthKeyOf(nowKey);
    if (reportState.type === 'monthly') reportState.key = keys.has(pm) ? pm : nowKey;
    else reportState.key = sorted[1] || sorted[0];
  }
  perSel.value = reportState.key;
}

function renderReportView() {
  const el = document.getElementById('reportContent');
  if (!el) return;
  populateReportPeriods();
  if (!reportState.key) { el.innerHTML = ''; return; }
  const d = buildReportData(reportState.type, reportState.key);
  el.innerHTML = reportHTML(d);
  markReportSeen(reportState.type, reportState.key);
  renderReminderBox();
}

function onReportTypeChange() {
  reportState.type = document.getElementById('reportType').value;
  reportState.key = '';
  renderReportView();
}
function onReportPeriodChange() {
  reportState.key = document.getElementById('reportPeriod').value;
  renderReportView();
}

function openReportFor(type, key) {
  reportState = { type: type, key: key };
  drawerNav('report');
}

// Aviso de "nuevo mes": banner llamativo + punto en el menú.
function getPendingReports() {
  const out = [];
  const nowKey = todayLocalISO().slice(0, 7);
  const hasMov = s => db.movements.some(m => m.date >= s.start && m.date <= s.end);
  const pm = prevMonthKeyOf(nowKey);
  const mSpec = getReportSpec('monthly', pm);
  if (hasMov(mSpec) && !db.reports.generated['monthly:' + pm]) out.push({ type: 'monthly', key: pm, label: mSpec.label });
  const mo = Number(nowKey.slice(5, 7)), yr = Number(nowKey.slice(0, 4));
  if (mo === 1 || mo === 7) {
    const sk = mo === 1 ? `${yr - 1}-S2` : `${yr}-S1`;
    const sSpec = getReportSpec('semester', sk);
    if (hasMov(sSpec) && !db.reports.generated['semester:' + sk]) out.push({ type: 'semester', key: sk, label: sSpec.label });
  }
  return out;
}

function renderReportBanner() {
  const pending = getPendingReports();
  ['navDot', 'drawerReportDot'].forEach(id => {
    const dot = document.getElementById(id);
    if (dot) dot.style.display = pending.length ? 'inline-block' : 'none';
  });
  const el = document.getElementById('reportBanner');
  if (!el) return;
  if (!pending.length || reportBannerHidden) { el.innerHTML = ''; return; }
  el.innerHTML = `
    <div class="report-banner" role="alert">
      <div class="report-banner-text">
        <strong>📄 ¡Empezó un nuevo mes!</strong>
        <span>Es buen momento para revisar tu reporte: ${pending.map(p => escapeHTML(p.label)).join(' y ')}.</span>
      </div>
      <div class="report-banner-actions">
        ${pending.map(p => `<button onclick="openReportFor('${p.type}','${p.key}')">Ver ${p.type === 'semester' ? 'semestral' : 'mensual'}</button>`).join('')}
        <button class="ghost" onclick="hideReportBanner()">Ahora no</button>
      </div>
    </div>`;
}
function hideReportBanner() { reportBannerHidden = true; renderReportBanner(); }

// ── Recordatorio mensual (solo app Android) ─────────────────
const REMINDER_ID = 1001;

async function setMonthlyReminder(enable, silent) {
  const LN = getNativePlugin('LocalNotifications');
  if (!LN) {
    if (!silent) showToast('Los recordatorios del teléfono solo funcionan en la app Android. En el navegador verás el aviso dentro de la app.', 'info', 7000);
    return false;
  }
  try {
    if (!enable) { await LN.cancel({ notifications: [{ id: REMINDER_ID }] }); return true; }
    let perm = await LN.checkPermissions();
    if (perm.display !== 'granted') {
      if (silent) return false;
      perm = await LN.requestPermissions();
    }
    if (perm.display !== 'granted') {
      showToast('Sin permiso de notificaciones no puedo recordarte. Puedes activarlo en los ajustes del teléfono.', 'warn', 7000);
      return false;
    }
    await LN.cancel({ notifications: [{ id: REMINDER_ID }] });
    await LN.schedule({
      notifications: [{
        id: REMINDER_ID,
        title: 'Nuevo mes: revisa tus finanzas',
        body: 'Es buen momento para ver tu reporte del mes anterior.',
        schedule: { on: { day: 1, hour: 9, minute: 0 }, allowWhileIdle: true }
      }]
    });
    return true;
  } catch (e) {
    console.error(e);
    if (!silent) showToast('No se pudo programar el recordatorio.', 'error');
    return false;
  }
}

async function toggleReminder(checked) {
  const ok = await setMonthlyReminder(checked, false);
  if (ok) {
    db.reminderEnabled = checked;
    persistDB();
    showToast(checked ? 'Listo: te recordaré el día 1 de cada mes a las 9:00 a. m.' : 'Recordatorio desactivado.', 'ok');
  }
  renderReminderBox();
}

function renderReminderBox() {
  const box = document.getElementById('reminderBox');
  if (!box) return;
  if (isNativeApp()) {
    box.innerHTML = `
      <label class="reminder-row">
        <input type="checkbox" ${db.reminderEnabled ? 'checked' : ''} onchange="toggleReminder(this.checked)" style="width:auto;margin:0;accent-color:#22c55e;" />
        <span>🔔 Recordarme el día 1 de cada mes (9:00 a. m.)</span>
      </label>`;
  } else {
    box.innerHTML = `<div class="rep-note">🔔 En la app Android puedes activar un recordatorio mensual. En el navegador verás un aviso aquí dentro cada mes nuevo.</div>`;
  }
}

function initReminder() {
  if (db.reminderEnabled && isNativeApp()) {
    setMonthlyReminder(true, true).then(ok => { if (!ok) { db.reminderEnabled = false; persistDB(); } });
  }
}

// ============================================================
//  CONSEJOS FINANCIEROS
// ============================================================
const TIPS_DATA = [
  {
    id: 't01', topic: 'Ahorro',
    icon: '🛡️', color: '#22c55e', title: 'Fondo de emergencia',
    body: 'La regla internacional recomendada es tener entre 3 y 6 meses de gastos fijos en una cuenta de ahorro líquida. En Colombia, el DANE reporta que más del 60% de los hogares no tienen este colchón. Comienza con un mes y auméntalo gradualmente.'
  },
  {
    id: 't02', topic: 'Presupuesto',
    icon: '📊', color: '#3b82f6', title: 'Regla 50/30/20',
    body: 'Divide tu ingreso neto en: 50% para necesidades (arriendo, servicios, alimentación), 30% para deseos (entretenimiento, ropa), y 20% para ahorro e inversión. Ajústala a tu contexto colombiano considerando el 4×1000 y el GMF.'
  },
  {
    id: 't03', topic: 'Deudas',
    icon: '💳', color: '#ef4444', title: 'Peligro de las tarjetas de crédito',
    body: 'Las tasas de interés de tarjetas en Colombia pueden superar el 28% EA. Paga siempre el total del extracto, no el mínimo. Pagar solo el mínimo puede triplicar el tiempo para saldar la deuda. Verifica que la tasa nunca supere la tasa de usura certificada por la Superfinanciera.'
  },
  {
    id: 't04', topic: 'Inversión',
    icon: '🏦', color: '#f59e0b', title: 'CDT vs cuenta de ahorros',
    body: 'Un CDT (Certificado de Depósito a Término) generalmente ofrece mejores rendimientos que una cuenta de ahorros normal. En Colombia, los CDT están protegidos por el Fondo de Garantías de Instituciones Financieras (FOGAFIN) hasta $50 millones por persona.'
  },
  {
    id: 't05', topic: 'Impuestos',
    icon: '📱', color: '#8b5cf6', title: 'Nequi y Daviplata: cuida el 4×1000',
    body: 'Las billeteras digitales en Colombia tienen exención del Gravamen a los Movimientos Financieros (GMF) hasta cierto límite mensual. Consulta con tu banco cuál es tu cuenta exenta para evitar pagar el 4×1000 en cada transacción.'
  },
  {
    id: 't06', topic: 'Impuestos',
    icon: '📈', color: '#14b8a6', title: 'Pensiones voluntarias y AFC',
    body: 'Los aportes voluntarios a fondos de pensiones y cuentas AFC (Ahorro para el Fomento de la Construcción) tienen beneficios tributarios en Colombia: puedes deducirlos de tu renta hasta el 30% de tu ingreso laboral o hasta 3.800 UVT al año (Estatuto Tributario Art. 126-1).'
  },
  {
    id: 't07', topic: 'Deudas',
    icon: '⚠️', color: '#f97316', title: 'Préstamos gota a gota: cuidado',
    body: 'Los préstamos informales "gota a gota" cobran tasas que pueden superar el 200% anual, muy por encima de la tasa de usura. Son ilegales en Colombia si superan la tasa certificada. Si necesitas crédito urgente, considera las cooperativas de ahorro y crédito vigiladas por la Supersolidaria.'
  },
  {
    id: 't08', topic: 'Vivienda',
    icon: '🏠', color: '#6366f1', title: 'Subsidios de vivienda VIS',
    body: 'En Colombia, las viviendas de Interés Social (VIS) tienen créditos con tasas subsidiadas por el gobierno a través del programa Mi Casa Ya. Los créditos se denominan en UVR (ajustados a inflación) o en pesos con tasa fija. Infórmate en el Ministerio de Vivienda antes de comprar.'
  },
  {
    id: 't09', topic: 'Deudas',
    icon: '🔄', color: '#ec4899', title: 'Portabilidad financiera',
    body: 'En Colombia puedes trasladar tu crédito hipotecario entre entidades financieras para conseguir mejor tasa (Ley 546 de 1999). Compara periódicamente usando el simulador del Banco de la República y refinancia si encuentras una diferencia significativa en la tasa EA.'
  },
  {
    id: 't10', topic: 'Inversión',
    icon: '📉', color: '#94a3b8', title: 'Inflación y poder adquisitivo',
    body: 'Si tu dinero está quieto en una cuenta corriente, pierde valor real con la inflación. En 2023 Colombia cerró con inflación cercana al 9%. Busca instrumentos que rindan al menos por encima del IPC para que tu ahorro no se erosione con el tiempo.'
  }
];

function renderTipsClassic() { // v2: se conserva; la vista nueva (juego + colección) es renderTips() más abajo
  const el = document.getElementById('tipsContent');
  if (!el) return;
  el.innerHTML = TIPS_DATA.map(t => `
    <div class="card" style="border-left:4px solid ${t.color};margin-bottom:0.8rem;">
      <div style="display:flex;align-items:center;gap:0.6rem;margin-bottom:0.5rem;">
        <span style="font-size:1.4rem;">${t.icon}</span>
        <span style="font-weight:700;color:#f1f5f9;font-size:0.95rem;">${t.title}</span>
      </div>
      <p style="color:#94a3b8;font-size:0.85rem;line-height:1.6;margin:0;">${t.body}</p>
    </div>`).join('');
}

// ============================================================
//  CONSEJOS — nuevos consejos + juego de la máquina
// ============================================================
const TIPS_EXTRA = [
  {
    id: 't11', topic: 'Deudas', icon: '⚖️', color: '#ef4444', title: 'Declararse en "bancarrota": la insolvencia de persona natural',
    body: 'En Colombia, las personas naturales no comerciantes tienen un régimen de insolvencia en el Código General del Proceso. Permite negociar las deudas con los acreedores, validar acuerdos privados o, si no hay acuerdo, liquidar el patrimonio. Para acogerte debes estar en "cesación de pagos": por ejemplo, incumplir dos o más obligaciones con dos o más acreedores por más de 90 días. El trámite se hace ante centros de conciliación o notarías. Es una salida legal y seria, no un atajo para evadir pagos: tiene requisitos y consecuencias, así que conviene asesorarte con un conciliador o abogado antes. Información educativa, no asesoría legal.',
    source: 'Ley 1564 de 2012 (Código General del Proceso), arts. 531 a 576.'
  },
  {
    id: 't12', topic: 'Deudas', icon: '📏', color: '#f97316', title: 'Cuánto de tu ingreso puede ir a deudas',
    body: 'Una referencia habitual en educación financiera es que la suma de las cuotas mensuales de tus deudas no supere cerca del 30% de tus ingresos mensuales. Por encima de ese nivel, cualquier imprevisto (una incapacidad, un mes con menos ingresos) puede dejarte sin margen para pagar. La app te avisa cuando una deuda nueva haría que superes ese porcentaje. Es una guía, no una ley: si tus ingresos son variables, conviene ser aún más prudente.',
    source: 'Referencia práctica de educación financiera (no es una norma legal).'
  },
  {
    id: 't13', topic: 'Presupuesto', icon: '🧾', color: '#3b82f6', title: '¿Qué es un presupuesto?',
    body: 'Un presupuesto es un resumen de los ingresos estimados y de cómo serán gastados en un tiempo definido (por ejemplo, un mes). Su valor está en decidir antes de gastar, no en revisar después a dónde se fue el dinero. Empieza simple: ingresos esperados, gastos fijos, gastos variables y una parte para ahorrar.',
    source: 'Concepto básico de educación financiera.'
  },
  {
    id: 't14', topic: 'Presupuesto', icon: '⚖️', color: '#22c55e', title: 'Superávit y déficit',
    body: 'Hay superávit cuando entra más dinero del que se gasta; hay déficit cuando falta dinero (se gasta más de lo que entra y se cubre con ahorros o deudas). Un superávit pequeño pero constante vale más que uno grande ocasional: destínalo a tu fondo de emergencia o a tus metas de ahorro. Un déficit repetido es la señal para revisar gastos o ingresos antes de que crezca la deuda.',
    source: 'Concepto básico de educación financiera.'
  },
  {
    id: 't15', topic: 'Deudas', icon: '🧩', color: '#8b5cf6', title: 'Reestructurar y consolidar deudas',
    body: 'Es sano intentar reestructurar tus deudas siempre que se pueda. La consolidación consiste en juntar varias deudas en una sola, idealmente con menor tasa o un plazo que sí puedas pagar: tienes una sola cuota y más orden. Cuidado: alargar mucho el plazo puede hacerte pagar más intereses en total, así que compara la tasa efectiva anual y el costo total antes de decidir. Si ya vas atrasado, habla con tu entidad antes de dejar de pagar: algunas ofrecen alternativas de reestructuración.',
    source: 'Concepto de educación financiera. Compara siempre el costo total antes de consolidar.'
  },
  {
    id: 't16', topic: 'Ahorro', icon: '🏺', color: '#14b8a6', title: 'Págate primero a ti mismo',
    body: 'En "El hombre más rico de Babilonia", Clason propone apartar una parte de todo lo que ganas (sugiere una décima parte) antes de gastar en cualquier otra cosa. Hoy se conoce como "págate primero": programa tu ahorro apenas recibas el ingreso, en lugar de ahorrar lo que sobre al final del mes. Es la lógica detrás de las metas de ahorro de esta app.',
    source: 'George S. Clason, "El hombre más rico de Babilonia" (1926).'
  },
  {
    id: 't17', topic: 'Hábitos', icon: '🧠', color: '#ec4899', title: 'Contabilidad mental: ponle nombre a tu ahorro',
    body: 'El economista Richard Thaler (Nobel de Economía 2017) describió la "contabilidad mental": tendemos a tratar el dinero de forma distinta según el destino que le asignamos en la cabeza. Puedes usarlo a tu favor: darle un nombre y un propósito a cada ahorro (vacaciones, emergencias, moto) hace más difícil gastarlo en otra cosa. Por eso cada meta de la app tiene nombre propio.',
    source: 'R. Thaler (1999), "Mental accounting matters", Journal of Behavioral Decision Making, 12(3), 183-206.'
  },
  {
    id: 't18', topic: 'Inversión', icon: '✌️', color: '#0ea5e9', title: 'La regla del 72',
    body: 'Divide 72 entre la tasa de interés anual (en %) y obtendrás, de forma aproximada, los años que tarda en duplicarse un dinero con interés compuesto. Con 8% anual: 72 ÷ 8 = 9 años. Funciona también al revés con las deudas: una deuda que crece a 36% anual y no pagas se duplica en cerca de 2 años (72 ÷ 36). Es una aproximación, no un cálculo exacto.',
    source: 'Regla tradicional; su primera mención escrita conocida se atribuye a L. Pacioli, "Summa de arithmetica" (1494).'
  },
  {
    id: 't19', topic: 'Hábitos', icon: '📚', color: '#84cc16', title: 'Aprender de finanzas sí paga',
    body: 'Una revisión de la evidencia encontró que las personas con más conocimientos financieros (interés compuesto, inflación, riesgo) suelen planificar mejor su retiro y acumular más patrimonio. Entender estos conceptos básicos no te hace rico de la noche a la mañana, pero mejora las decisiones que tomas cada mes. Estás haciendo justo eso al usar esta sección.',
    source: 'A. Lusardi y O. Mitchell (2014), "The Economic Importance of Financial Literacy", Journal of Economic Literature, 52(1), 5-44.'
  },
  {
    id: 't20', topic: 'Deudas', icon: '⛄', color: '#6366f1', title: 'Bola de nieve: empieza por la deuda más pequeña',
    body: 'En un estudio con casi 6.000 personas con deudas de tarjeta en un programa de arreglo de deudas, cerrar cuentas pequeñas aumentó la probabilidad de terminar eliminando toda la deuda: cada "pequeña victoria" da motivación. Es el método "bola de nieve". Matemáticamente, pagar primero la deuda de mayor tasa (método "avalancha") suele costar menos intereses; elige el que te ayude a no rendirte.',
    source: 'D. Gal y B. McShane (2012), "Can Fighting Small Battles Help Win the War? Evidence from Consumer Debt Management", Journal of Marketing Research, 49(4), 487-501.'
  }
];
TIPS_DATA.push(...TIPS_EXTRA);

const SLOT_SYMBOLS = ['💰', '🏦', '📈', '🪙', '💳', '🎯', '🛡️', '📊', '🧾', '🔑'];
let tipsTab = 'found';
let tipsSpinning = false;

function tipCardHTML(t) {
  return `
    <div class="card" style="border-left:4px solid ${t.color};margin-bottom:0.8rem;">
      <div style="display:flex;align-items:center;gap:0.6rem;margin-bottom:0.5rem;">
        <span style="font-size:1.4rem;">${t.icon}</span>
        <span style="font-weight:700;color:#f1f5f9;font-size:0.95rem;">${t.title}</span>
      </div>
      <p style="color:#94a3b8;font-size:0.85rem;line-height:1.6;margin:0;">${t.body}</p>
      ${t.source ? `<p class="tip-source">Fuente: ${t.source}</p>` : ''}
    </div>`;
}

function tipsSpinStatusText() {
  const missing = TIPS_DATA.filter(t => !db.tips.discovered.includes(t.id));
  if (!missing.length) return { text: `🏆 ¡Descubriste los ${TIPS_DATA.length} consejos! Vuelve cuando agreguemos nuevos.`, disabled: true };
  if (db.tips.lastSpin === todayLocalISO()) return { text: 'Ya giraste hoy. Vuelve mañana por un consejo nuevo.', disabled: true };
  return { text: 'Tienes 1 giro disponible hoy.', disabled: false };
}

function renderTips() {
  const el = document.getElementById('tipsContent');
  if (!el || tipsSpinning) return;
  const st = tipsSpinStatusText();
  el.innerHTML = `
    <div class="card slot-card">
      <h3 style="margin-top:0;">🎰 Máquina de consejos</h3>
      <p class="slot-sub">Gira una vez al día y descubre un consejo nuevo. Aquí no se apuesta dinero: siempre ganas algo para aprender.</p>
      <div class="slot-machine" aria-hidden="true">
        <div class="slot-reel" id="reel0">❔</div>
        <div class="slot-reel" id="reel1">❔</div>
        <div class="slot-reel" id="reel2">❔</div>
      </div>
      <button id="spinBtn" class="primary" onclick="spinTipsMachine()" ${st.disabled ? 'disabled' : ''}>Girar</button>
      <div id="spinStatus" class="slot-status" role="status" aria-live="polite">${st.text}</div>
      <div id="spinResult"></div>
    </div>
    <div id="tipsCollection"></div>`;
  renderTipsCollection();
}

function renderTipsCollection() {
  const box = document.getElementById('tipsCollection');
  if (!box) return;
  const found = TIPS_DATA.filter(t => db.tips.discovered.includes(t.id));
  const missing = TIPS_DATA.filter(t => !db.tips.discovered.includes(t.id));
  const pct = TIPS_DATA.length ? (found.length / TIPS_DATA.length) * 100 : 0;
  let list = '';
  if (tipsTab === 'found') {
    list = found.length
      ? found.map(tipCardHTML).join('')
      : '<p style="color:#64748b;font-size:0.88rem;">Aún no has descubierto consejos. ¡Gira la máquina!</p>';
  } else {
    list = missing.length
      ? missing.map(t => `
          <div class="card tip-locked">
            <span style="font-size:1.3rem;">🔒</span>
            <strong>Consejo #${TIPS_DATA.indexOf(t) + 1}</strong>
            <span class="cat-badge">${t.topic || 'General'}</span>
            <p>Gira la máquina para descubrirlo.</p>
          </div>`).join('')
      : '<p style="color:#22c55e;font-size:0.88rem;">¡No te falta ninguno!</p>';
  }
  box.innerHTML = `
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.4rem;">
        <h3 style="margin:0;">📖 Mi colección</h3>
        <span style="color:#94a3b8;font-size:0.85rem;">${found.length} de ${TIPS_DATA.length}</span>
      </div>
      <div class="progress-bar-container"><div class="progress-bar-fill" style="width:${pct}%;"></div></div>
      <div class="tips-tabs" role="tablist">
        <button role="tab" aria-selected="${tipsTab === 'found'}" class="${tipsTab === 'found' ? 'on' : ''}" onclick="setTipsTab('found')">Descubiertos (${found.length})</button>
        <button role="tab" aria-selected="${tipsTab === 'missing'}" class="${tipsTab === 'missing' ? 'on' : ''}" onclick="setTipsTab('missing')">Por descubrir (${missing.length})</button>
      </div>
    </div>
    ${list}`;
}

function setTipsTab(tab) { tipsTab = tab; renderTipsCollection(); }

function spinTipsMachine() {
  if (tipsSpinning) return;
  const pending = TIPS_DATA.filter(t => !db.tips.discovered.includes(t.id));
  if (!pending.length) { showToast('Ya descubriste todos los consejos.', 'info'); return; }
  const today = todayLocalISO();
  if (db.tips.lastSpin === today) { showToast('Ya giraste hoy. Vuelve mañana por un consejo nuevo.', 'info'); return; }

  const tip = pending[Math.floor(Math.random() * pending.length)];
  // Se guarda de una vez: si cierras la app a mitad del giro, el consejo no se pierde.
  db.tips.discovered.push(tip.id);
  db.tips.lastSpin = today;
  persistDB();

  tipsSpinning = true;
  const btn = document.getElementById('spinBtn');
  if (btn) btn.disabled = true;
  const result = document.getElementById('spinResult');
  if (result) result.innerHTML = '';
  const reels = [0, 1, 2].map(i => document.getElementById('reel' + i));

  const finish = () => {
    tipsSpinning = false;
    const status = document.getElementById('spinStatus');
    const st = tipsSpinStatusText();
    if (status) status.textContent = st.text;
    if (btn) btn.disabled = st.disabled;
    const res = document.getElementById('spinResult');
    if (res) res.innerHTML = `<div class="spin-win">🎉 ¡Nuevo consejo descubierto!</div>${tipCardHTML(tip)}`;
    renderTipsCollection();
  };

  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce || reels.some(r => !r)) {
    reels.forEach(r => { if (r) r.textContent = tip.icon; });
    finish();
    return;
  }
  reels.forEach(r => { r.classList.remove('landed'); r.classList.add('spinning'); });
  const timers = reels.map(r => setInterval(() => {
    r.textContent = SLOT_SYMBOLS[Math.floor(Math.random() * SLOT_SYMBOLS.length)];
  }, 90));
  [1000, 1600, 2200].forEach((ms, i) => setTimeout(() => {
    clearInterval(timers[i]);
    reels[i].textContent = tip.icon;
    reels[i].classList.remove('spinning');
    reels[i].classList.add('landed');
    if (i === 2) finish();
  }, ms));
}

// ============================================================
//  PREDICCIONES — Data & State
// ============================================================
if (!db.predictions) db.predictions = [];

let activePredId = null; // which prediction is open in detail view

// ── Helpers ─────────────────────────────────────────────────
function getMonthlyFixedExpenses() {
  if (!db.fixedExpenses) return 0;
  return db.fixedExpenses.reduce((sum, fe) => {
    return sum + (fe.period === 'quincenal' ? fe.amount * 2 : fe.amount);
  }, 0);
}

function getAvgMonthlyIncome() {
  const incomeMov = db.movements.filter(m => m.type === 'ingreso');
  if (incomeMov.length === 0) return 0;
  const monthTotals = {};
  incomeMov.forEach(m => {
    const key = m.date.slice(0, 7);
    monthTotals[key] = (monthTotals[key] || 0) + m.amount;
  });
  const vals = Object.values(monthTotals);
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

function getAvgMonthlyExpenses() {
  const egMov = db.movements.filter(m => m.type === 'egreso');
  if (egMov.length === 0) return 0;
  const monthTotals = {};
  egMov.forEach(m => {
    const key = m.date.slice(0, 7);
    monthTotals[key] = (monthTotals[key] || 0) + m.amount;
  });
  const vals = Object.values(monthTotals);
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

function getCurrentBalance() {
  return db.movements.reduce((t, m) => m.type === 'ingreso' ? t + m.amount : t - m.amount, 0);
}

function predTypeLabel(type) {
  return { ahorro: '🏦 Ahorro', deuda: '💳 Deuda', meta: '🎯 Meta', proyeccion: '📊 Proyección', escenarios: '⚖️ Escenarios' }[type] || type;
}

function predColorClass(type) {
  return { ahorro: '#22c55e', deuda: '#ef4444', meta: '#f59e0b', proyeccion: '#3b82f6', escenarios: '#8b5cf6' }[type] || '#6366f1';
}

// ── Save / Render list ───────────────────────────────────────
function savePrediction(pred) {
  if (!db.predictions) db.predictions = [];
  const idx = db.predictions.findIndex(p => p.id === pred.id);
  if (idx !== -1) db.predictions[idx] = pred;
  else db.predictions.push(pred);
  localStorage.setItem('financeDB', JSON.stringify(db));
  renderPredictionsList();
}

function deletePrediction(id) {
  if (!confirm('¿Eliminar esta predicción?')) return;
  db.predictions = db.predictions.filter(p => p.id !== id);
  localStorage.setItem('financeDB', JSON.stringify(db));
  if (activePredId === id) {
    activePredId = null;
    document.getElementById('predictionDetail').style.display = 'none';
  }
  renderPredictionsList();
}

function renderPredictionsList() {
  const list = document.getElementById('predictionsList');
  const empty = document.getElementById('predictionsEmpty');
  if (!list) return;
  const preds = db.predictions || [];
  if (preds.length === 0) {
    list.innerHTML = '';
    if (empty) empty.style.display = 'block';
    return;
  }
  if (empty) empty.style.display = 'none';
  list.innerHTML = preds.map(p => {
    const color = predColorClass(p.type);
    const typeLabel = predTypeLabel(p.type);
    const resultText = getPredCardResult(p);
    return `
      <div class="pred-card type-${p.type}" onclick="openPredictionDetail('${p.id}')">
        <div class="pred-card-top">
          <div>
            <div class="pred-card-name">${p.name}</div>
            <div class="pred-card-type">${typeLabel}</div>
          </div>
          <div class="pred-card-actions" onclick="event.stopPropagation()">
            <button class="danger" onclick="deletePrediction('${p.id}')" style="padding:0.3rem 0.6rem;font-size:0.8rem;">🗑️</button>
          </div>
        </div>
        <div class="pred-card-result" style="color:${color}">${resultText.main}</div>
        <div class="pred-card-meta">${resultText.sub}</div>
      </div>`;
  }).join('');
}

function getPredCardResult(p) {
  try {
    switch (p.type) {
      case 'ahorro': {
        const r = calcAhorro(p.params);
        return { main: `$${formatNumber(r.totalAhorro)}`, sub: `en ${p.params.meses} meses` };
      }
      case 'deuda': {
        const r = calcDeuda(p.params);
        return { main: `$${formatNumber(r.totalIntereses)}`, sub: `en intereses · ${p.params.plazo} cuotas` };
      }
      case 'meta': {
        const r = calcMeta(p.params);
        return { main: r.mesesNecesarios <= 0 ? 'Ya tienes suficiente' : `${r.mesesNecesarios} meses`, sub: `para $${formatNumber(p.params.meta)}` };
      }
      case 'proyeccion': {
        const r = calcProyeccion(p.params);
        const last = r.meses[r.meses.length - 1];
        return { main: `$${formatNumber(last.balance)}`, sub: `balance en mes ${r.meses.length}` };
      }
      case 'escenarios': {
        const rA = calcEscenario(p.params, 'A');
        const rB = calcEscenario(p.params, 'B');
        return { main: `A: $${formatNumber(rA.balance)} · B: $${formatNumber(rB.balance)}`, sub: `en ${p.params.meses} meses` };
      }
    }
  } catch (e) {}
  return { main: '—', sub: '' };
}

// ── Open / Close modals ──────────────────────────────────────
function openNewPredictionModal() {
  document.getElementById('newPredictionModal').style.display = 'flex';
}
function closeNewPredictionModal() {
  document.getElementById('newPredictionModal').style.display = 'none';
}
function closePredictionFormModal() {
  document.getElementById('predictionFormModal').style.display = 'none';
}
function toggleGlossary() {
  const el = document.getElementById('glossaryContent');
  const arrow = document.getElementById('glossaryArrow');
  if (el.style.display === 'none') { el.style.display = 'block'; arrow.textContent = '▲'; }
  else { el.style.display = 'none'; arrow.textContent = '▼'; }
}

// ── Start new prediction ─────────────────────────────────────
function startPrediction(type) {
  closeNewPredictionModal();
  const avgIncome = getAvgMonthlyIncome();
  const avgFixed = getMonthlyFixedExpenses();
  const balance = getCurrentBalance();
  const content = document.getElementById('predictionFormContent');

  const fixedList = (db.fixedExpenses || []).map((fe, i) =>
    `<label style="display:flex;align-items:center;gap:0.5rem;background:#0f172a;border-radius:6px;padding:0.4rem 0.6rem;margin:0.2rem 0;font-size:0.85rem;color:#94a3b8;">
      <input type="checkbox" class="pred-fe-check" data-amount="${fe.amount}" data-period="${fe.period}" style="width:auto;margin:0;accent-color:#6366f1;" checked />
      ${fe.title} — $${formatNumber(fe.amount)} (${fe.period})
    </label>`).join('');
  const hasFixed = (db.fixedExpenses || []).length > 0;

  let html = '';
  switch (type) {
    case 'ahorro':
      html = `
        <h3 style="margin-bottom:0.2rem;">🏦 Simulador de Ahorro</h3>
        <p style="color:#64748b;font-size:0.82rem;margin-bottom:1rem;">Proyecta cuánto acumularás con aportes periódicos.</p>
        <label class="pred-form-label">Nombre de esta predicción</label>
        <input id="pf-name" placeholder="Ej: Ahorro 2025" value="Mi ahorro" />
        <label class="pred-form-label">Saldo inicial ($)</label>
        <input type="text" id="pf-saldo" placeholder="Saldo actual" inputmode="decimal" value="${formatNumber(Math.max(0, balance))}" oninput="formatInputNumber(event)" />
        <label class="pred-form-label">Ingreso mensual ($)</label>
        <input type="text" id="pf-ingreso" placeholder="Ingreso mensual" inputmode="decimal" value="${formatNumber(Math.round(avgIncome))}" oninput="formatInputNumber(event)" />
        ${hasFixed ? `<label class="pred-form-label" style="margin-top:0.6rem;">Gastos fijos a incluir</label><div style="background:#1e293b;border-radius:8px;padding:0.6rem;margin-bottom:0.4rem;">${fixedList}</div>` : ''}
        <label class="pred-form-label">Gastos adicionales / mes ($)</label>
        <input type="text" id="pf-gastos" placeholder="Otros gastos mensuales" inputmode="decimal" value="${formatNumber(Math.max(0, Math.round(getAvgMonthlyExpenses() - avgFixed)))}" oninput="formatInputNumber(event)" />
        <label class="pred-form-label">Porcentaje a ahorrar del sobrante (%)</label>
        <input type="number" id="pf-pct" placeholder="Ej: 30" value="30" min="0" max="100" />
        <label class="pred-form-label">Plazo (meses)</label>
        <input type="number" id="pf-meses" placeholder="Ej: 12" value="12" min="1" max="360" />
        <div class="pred-toggle-row">
          <input type="checkbox" id="pf-interes" style="width:auto;margin:0;accent-color:#6366f1;" />
          <span>¿Incluir rendimiento de ahorro?</span>
        </div>
        <div id="pf-interes-wrap" style="display:none;">
          <label class="pred-form-label">Tasa mensual (%)</label>
          <input type="number" id="pf-tasa" placeholder="Ej: 0.5" value="0.5" step="0.01" min="0" />
        </div>
        <button class="primary" onclick="runPrediction('ahorro')" style="margin-top:0.8rem;">Calcular</button>
        <button onclick="closePredictionFormModal()" class="secondary" style="margin-top:0.4rem;width:100%;">Cancelar</button>`;
      break;

    case 'deuda':
      html = `
        <h3 style="margin-bottom:0.2rem;">💳 Calculadora de Deuda</h3>
        <p style="color:#64748b;font-size:0.82rem;margin-bottom:1rem;">Amortización con sistema francés y alemán según normativa colombiana.</p>
        <label class="pred-form-label">Nombre de esta predicción</label>
        <input id="pf-name" placeholder="Ej: Crédito carro" value="Mi crédito" />
        <label class="pred-form-label">Capital ($)</label>
        <input type="text" id="pf-capital" placeholder="Monto del préstamo" inputmode="decimal" oninput="formatInputNumber(event)" />
        <label class="pred-form-label">Tasa de interés mensual (%)</label>
        <input type="number" id="pf-tasa" placeholder="Ej: 1.8" value="1.8" step="0.01" min="0" />
        <label class="pred-form-label">Plazo (meses)</label>
        <input type="number" id="pf-plazo" placeholder="Ej: 24" value="24" min="1" max="360" />
        <label class="pred-form-label">Sistema de amortización</label>
        <select id="pf-sistema">
          <option value="frances">Francés (cuota fija) — estándar Colombia</option>
          <option value="aleman">Alemán (capital fijo)</option>
        </select>
        <label class="pred-form-label">Pago adicional mensual ($, opcional)</label>
        <input type="text" id="pf-extra" placeholder="0" inputmode="decimal" value="0" oninput="formatInputNumber(event)" />
        <button class="primary" onclick="runPrediction('deuda')" style="margin-top:0.8rem;">Calcular tabla</button>
        <button onclick="closePredictionFormModal()" class="secondary" style="margin-top:0.4rem;width:100%;">Cancelar</button>`;
      break;

    case 'meta':
      html = `
        <h3 style="margin-bottom:0.2rem;">🎯 Meta Financiera</h3>
        <p style="color:#64748b;font-size:0.82rem;margin-bottom:1rem;">¿Cuándo llegas a tu objetivo de ahorro?</p>
        <label class="pred-form-label">Nombre de esta predicción</label>
        <input id="pf-name" placeholder="Ej: Vacaciones" value="Mi meta" />
        <label class="pred-form-label">Meta ($)</label>
        <input type="text" id="pf-meta" placeholder="Cuánto quieres tener" inputmode="decimal" oninput="formatInputNumber(event)" />
        <label class="pred-form-label">Saldo actual ($)</label>
        <input type="text" id="pf-saldo" placeholder="Lo que tienes hoy" inputmode="decimal" value="${formatNumber(Math.max(0, balance))}" oninput="formatInputNumber(event)" />
        <label class="pred-form-label">Ingreso mensual ($)</label>
        <input type="text" id="pf-ingreso" placeholder="Ingreso mensual" inputmode="decimal" value="${formatNumber(Math.round(avgIncome))}" oninput="formatInputNumber(event)" />
        ${hasFixed ? `<label class="pred-form-label" style="margin-top:0.6rem;">Gastos fijos a incluir</label><div style="background:#1e293b;border-radius:8px;padding:0.6rem;margin-bottom:0.4rem;">${fixedList}</div>` : ''}
        <label class="pred-form-label">Gastos adicionales / mes ($)</label>
        <input type="text" id="pf-gastos" placeholder="Otros gastos" inputmode="decimal" value="${formatNumber(Math.max(0, Math.round(getAvgMonthlyExpenses() - avgFixed)))}" oninput="formatInputNumber(event)" />
        <label class="pred-form-label">% del sobrante que ahorrarás</label>
        <input type="number" id="pf-pct" placeholder="Ej: 50" value="50" min="1" max="100" />
        <button class="primary" onclick="runPrediction('meta')" style="margin-top:0.8rem;">Calcular</button>
        <button onclick="closePredictionFormModal()" class="secondary" style="margin-top:0.4rem;width:100%;">Cancelar</button>`;
      break;

    case 'proyeccion':
      html = `
        <h3 style="margin-bottom:0.2rem;">📊 Proyección Mensual</h3>
        <p style="color:#64748b;font-size:0.82rem;margin-bottom:1rem;">Simula tu balance mes a mes si nada cambia.</p>
        <label class="pred-form-label">Nombre de esta predicción</label>
        <input id="pf-name" placeholder="Ej: Proyección 2025" value="Proyección" />
        <label class="pred-form-label">Saldo inicial ($)</label>
        <input type="text" id="pf-saldo" placeholder="Saldo hoy" inputmode="decimal" value="${formatNumber(Math.max(0, balance))}" oninput="formatInputNumber(event)" />
        <label class="pred-form-label">Ingreso mensual ($)</label>
        <input type="text" id="pf-ingreso" placeholder="Ingreso mensual" inputmode="decimal" value="${formatNumber(Math.round(avgIncome))}" oninput="formatInputNumber(event)" />
        ${hasFixed ? `<label class="pred-form-label" style="margin-top:0.6rem;">Gastos fijos a incluir</label><div style="background:#1e293b;border-radius:8px;padding:0.6rem;margin-bottom:0.4rem;">${fixedList}</div>` : ''}
        <label class="pred-form-label">Gastos adicionales / mes ($)</label>
        <input type="text" id="pf-gastos" placeholder="Otros gastos" inputmode="decimal" value="${formatNumber(Math.max(0, Math.round(getAvgMonthlyExpenses() - avgFixed)))}" oninput="formatInputNumber(event)" />
        <label class="pred-form-label">Proyectar (meses)</label>
        <input type="number" id="pf-meses" placeholder="Ej: 12" value="12" min="1" max="120" />
        <button class="primary" onclick="runPrediction('proyeccion')" style="margin-top:0.8rem;">Proyectar</button>
        <button onclick="closePredictionFormModal()" class="secondary" style="margin-top:0.4rem;width:100%;">Cancelar</button>`;
      break;

    case 'escenarios':
      html = `
        <h3 style="margin-bottom:0.2rem;">⚖️ Comparar Escenarios</h3>
        <p style="color:#64748b;font-size:0.82rem;margin-bottom:1rem;">Compara dos situaciones financieras en paralelo.</p>
        <label class="pred-form-label">Nombre de esta predicción</label>
        <input id="pf-name" placeholder="Ej: ¿Aumento gastos?" value="Comparación" />
        <label class="pred-form-label">Plazo a comparar (meses)</label>
        <input type="number" id="pf-meses" value="12" min="1" max="120" />
        <label class="pred-form-label">Saldo inicial compartido ($)</label>
        <input type="text" id="pf-saldo" inputmode="decimal" value="${formatNumber(Math.max(0, balance))}" oninput="formatInputNumber(event)" />
        <div style="background:#1e293b;border-radius:10px;padding:0.8rem;margin:0.6rem 0;">
          <div style="color:#22c55e;font-weight:700;font-size:0.85rem;margin-bottom:0.5rem;">🟢 Escenario A</div>
          <label class="pred-form-label">Ingreso mensual A ($)</label>
          <input type="text" id="pf-ingresoA" inputmode="decimal" value="${formatNumber(Math.round(avgIncome))}" oninput="formatInputNumber(event)" />
          <label class="pred-form-label">Gastos totales / mes A ($)</label>
          <input type="text" id="pf-gastosA" inputmode="decimal" value="${formatNumber(Math.round(getAvgMonthlyExpenses()))}" oninput="formatInputNumber(event)" />
        </div>
        <div style="background:#1e293b;border-radius:10px;padding:0.8rem;margin:0.6rem 0;">
          <div style="color:#8b5cf6;font-weight:700;font-size:0.85rem;margin-bottom:0.5rem;">🟣 Escenario B</div>
          <label class="pred-form-label">Ingreso mensual B ($)</label>
          <input type="text" id="pf-ingresoB" inputmode="decimal" value="${formatNumber(Math.round(avgIncome))}" oninput="formatInputNumber(event)" />
          <label class="pred-form-label">Gastos totales / mes B ($)</label>
          <input type="text" id="pf-gastosB" inputmode="decimal" value="${formatNumber(Math.round(getAvgMonthlyExpenses() * 1.2))}" oninput="formatInputNumber(event)" />
        </div>
        <button class="primary" onclick="runPrediction('escenarios')" style="margin-top:0.8rem;">Comparar</button>
        <button onclick="closePredictionFormModal()" class="secondary" style="margin-top:0.4rem;width:100%;">Cancelar</button>`;
      break;
  }

  content.innerHTML = html;
  document.getElementById('predictionFormModal').style.display = 'flex';

  // Toggle interest field for ahorro
  const cb = document.getElementById('pf-interes');
  if (cb) cb.addEventListener('change', () => {
    document.getElementById('pf-interes-wrap').style.display = cb.checked ? 'block' : 'none';
  });

  setTimeout(initAutoFormat, 50);
}

// ── Calculations ─────────────────────────────────────────────
function getCheckedFixedTotal() {
  let total = 0;
  document.querySelectorAll('.pred-fe-check:checked').forEach(cb => {
    const amount = parseFloat(cb.dataset.amount) || 0;
    const period = cb.dataset.period;
    total += period === 'quincenal' ? amount * 2 : amount;
  });
  return total;
}

function calcAhorro(p) {
  const { saldo, ingreso, gastosExtra, pctAhorro, meses, tasa, incluirTasa, fixedTotal } = p;
  const totalGastos = fixedTotal + gastosExtra;
  const sobrante = ingreso - totalGastos;
  const aporteMensual = Math.max(0, sobrante * (pctAhorro / 100));
  let balance = saldo;
  const timeline = [];
  const tasaMes = (tasa || 0) / 100;
  for (let i = 1; i <= meses; i++) {
    if (incluirTasa && tasaMes > 0) balance *= (1 + tasaMes);
    balance += aporteMensual;
    const d = new Date();
    d.setMonth(d.getMonth() + i);
    timeline.push({ mes: i, label: d.toLocaleDateString('es-CO', { month: 'short', year: '2-digit' }), balance });
  }
  return { totalAhorro: balance, aporteMensual, sobrante, timeline };
}

function calcDeuda(p) {
  const { capital, tasa, plazo, sistema, extra } = p;
  const r = tasa / 100;
  const rows = [];
  let saldo = capital;
  let totalIntereses = 0;
  let totalPagado = 0;
  const cuotaFija = sistema === 'frances'
    ? capital * (r * Math.pow(1 + r, plazo)) / (Math.pow(1 + r, plazo) - 1)
    : null;
  const capitalFijo = sistema === 'aleman' ? capital / plazo : null;

  for (let i = 1; i <= plazo; i++) {
    if (saldo <= 0) break;
    const interes = saldo * r;
    let cuota, capPagado;
    if (sistema === 'frances') {
      cuota = cuotaFija + (extra || 0);
      capPagado = Math.min(cuota - interes, saldo);
    } else {
      capPagado = Math.min(capitalFijo + (extra || 0), saldo);
      cuota = capPagado + interes;
    }
    saldo -= capPagado;
    if (saldo < 0) saldo = 0;
    totalIntereses += interes;
    totalPagado += cuota;
    const d = new Date();
    d.setMonth(d.getMonth() + i);
    rows.push({ mes: i, label: d.toLocaleDateString('es-CO', { month: 'short', year: '2-digit' }), cuota, interes, capital: capPagado, saldo });
    if (saldo <= 0.01) break;
  }
  return { rows, totalIntereses, totalPagado, cuotaFija: cuotaFija || (capitalFijo + capital * r) };
}

function calcMeta(p) {
  const { meta, saldo, ingreso, gastosExtra, pctAhorro, fixedTotal } = p;
  const totalGastos = fixedTotal + gastosExtra;
  const sobrante = ingreso - totalGastos;
  const aporteMensual = Math.max(0, sobrante * (pctAhorro / 100));
  if (aporteMensual <= 0) return { mesesNecesarios: -1, aporteMensual, sobrante, pctNecesario: null };
  let balance = saldo;
  let meses = 0;
  const MAX = 600;
  while (balance < meta && meses < MAX) { balance += aporteMensual; meses++; }
  const pctNecesario = sobrante > 0 ? Math.ceil(((meta - saldo) / sobrante) * 100 / meses) : null;
  const fechaMeta = new Date();
  fechaMeta.setMonth(fechaMeta.getMonth() + meses);
  return { mesesNecesarios: meses, aporteMensual, sobrante, pctNecesario, fechaMeta, balanceFinal: balance };
}

function calcProyeccion(p) {
  const { saldo, ingreso, gastosExtra, meses, fixedTotal } = p;
  const totalGastos = fixedTotal + gastosExtra;
  let balance = saldo;
  const timeline = [];
  for (let i = 1; i <= meses; i++) {
    balance += ingreso - totalGastos;
    const d = new Date();
    d.setMonth(d.getMonth() + i);
    timeline.push({ mes: i, label: d.toLocaleDateString('es-CO', { month: 'short', year: '2-digit' }), balance, ingreso, gastos: totalGastos });
  }
  return { meses: timeline };
}

function calcEscenario(p, which) {
  const ingreso = which === 'A' ? p.ingresoA : p.ingresoB;
  const gastos = which === 'A' ? p.gastosA : p.gastosB;
  let balance = p.saldo;
  const timeline = [];
  for (let i = 1; i <= p.meses; i++) {
    balance += ingreso - gastos;
    const d = new Date();
    d.setMonth(d.getMonth() + i);
    timeline.push({ mes: i, label: d.toLocaleDateString('es-CO', { month: 'short', year: '2-digit' }), balance });
  }
  return { balance, timeline };
}

// ── Run & Save ───────────────────────────────────────────────
function runPrediction(type) {
  const name = (document.getElementById('pf-name')?.value || type).trim();
  let params = {};
  try {
    switch (type) {
      case 'ahorro':
        params = {
          saldo: parseColombianNumber(document.getElementById('pf-saldo').value),
          ingreso: parseColombianNumber(document.getElementById('pf-ingreso').value),
          fixedTotal: getCheckedFixedTotal(),
          gastosExtra: parseColombianNumber(document.getElementById('pf-gastos').value),
          pctAhorro: parseFloat(document.getElementById('pf-pct').value) || 0,
          meses: parseInt(document.getElementById('pf-meses').value) || 12,
          incluirTasa: document.getElementById('pf-interes')?.checked || false,
          tasa: parseFloat(document.getElementById('pf-tasa')?.value) || 0
        }; break;
      case 'deuda':
        params = {
          capital: parseColombianNumber(document.getElementById('pf-capital').value),
          tasa: parseFloat(document.getElementById('pf-tasa').value) || 0,
          plazo: parseInt(document.getElementById('pf-plazo').value) || 12,
          sistema: document.getElementById('pf-sistema').value,
          extra: parseColombianNumber(document.getElementById('pf-extra').value)
        };
        if (!params.capital) { alert('Ingresa el capital'); return; }
        break;
      case 'meta':
        params = {
          meta: parseColombianNumber(document.getElementById('pf-meta').value),
          saldo: parseColombianNumber(document.getElementById('pf-saldo').value),
          ingreso: parseColombianNumber(document.getElementById('pf-ingreso').value),
          fixedTotal: getCheckedFixedTotal(),
          gastosExtra: parseColombianNumber(document.getElementById('pf-gastos').value),
          pctAhorro: parseFloat(document.getElementById('pf-pct').value) || 50
        };
        if (!params.meta) { alert('Ingresa la meta'); return; }
        break;
      case 'proyeccion':
        params = {
          saldo: parseColombianNumber(document.getElementById('pf-saldo').value),
          ingreso: parseColombianNumber(document.getElementById('pf-ingreso').value),
          fixedTotal: getCheckedFixedTotal(),
          gastosExtra: parseColombianNumber(document.getElementById('pf-gastos').value),
          meses: parseInt(document.getElementById('pf-meses').value) || 12
        }; break;
      case 'escenarios':
        params = {
          meses: parseInt(document.getElementById('pf-meses').value) || 12,
          saldo: parseColombianNumber(document.getElementById('pf-saldo').value),
          ingresoA: parseColombianNumber(document.getElementById('pf-ingresoA').value),
          gastosA: parseColombianNumber(document.getElementById('pf-gastosA').value),
          ingresoB: parseColombianNumber(document.getElementById('pf-ingresoB').value),
          gastosB: parseColombianNumber(document.getElementById('pf-gastosB').value)
        }; break;
    }
  } catch (e) { alert('Error en los datos'); return; }

  const pred = { id: String(Date.now()), type, name, params, createdAt: new Date().toISOString() };
  savePrediction(pred);
  closePredictionFormModal();
  openPredictionDetail(pred.id);
}

// ── Detail view ──────────────────────────────────────────────
function openPredictionDetail(id) {
  activePredId = id;
  const pred = (db.predictions || []).find(p => p.id === id);
  if (!pred) return;
  const detail = document.getElementById('predictionDetail');
  detail.style.display = 'block';
  detail.innerHTML = buildDetailHTML(pred);
  detail.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function buildDetailHTML(pred) {
  const color = predColorClass(pred.type);
  let body = '';
  try {
    switch (pred.type) {
      case 'ahorro': body = buildAhorroDetail(pred); break;
      case 'deuda':  body = buildDeudaDetail(pred);  break;
      case 'meta':   body = buildMetaDetail(pred);   break;
      case 'proyeccion': body = buildProyeccionDetail(pred); break;
      case 'escenarios': body = buildEscenariosDetail(pred); break;
    }
  } catch(e) { body = `<p style="color:#ef4444;">Error al calcular: ${e.message}</p>`; }

  return `
    <button class="pred-back-btn" onclick="document.getElementById('predictionDetail').style.display='none';activePredId=null;">◀ Volver a predicciones</button>
    <div class="card" style="border:1px solid ${color}33;">
      <div style="display:flex;align-items:center;gap:0.6rem;margin-bottom:0.8rem;">
        <div style="width:8px;height:8px;border-radius:50%;background:${color};flex-shrink:0;"></div>
        <div>
          <div style="font-size:1.1rem;font-weight:800;color:#f1f5f9;">${pred.name}</div>
          <div style="font-size:0.75rem;color:#64748b;">${predTypeLabel(pred.type)} · ${new Date(pred.createdAt).toLocaleDateString('es-CO')}</div>
        </div>
      </div>
      ${body}
    </div>`;
}

function buildAhorroDetail(pred) {
  const p = pred.params;
  const r = calcAhorro(p);
  const pct = Math.min(100, ((r.totalAhorro - p.saldo) / r.totalAhorro * 100)).toFixed(1);
  const timeline = r.timeline.filter((_, i) => i % Math.max(1, Math.floor(r.timeline.length / 8)) === 0 || i === r.timeline.length - 1);
  return `
    <div class="pred-result-box">
      <div class="pred-result-label">Total acumulado en ${p.meses} meses</div>
      <div class="pred-result-value" style="color:#22c55e;">$${formatNumber(Math.round(r.totalAhorro))}</div>
      <div class="pred-result-sub">empezando con $${formatNumber(p.saldo)}</div>
    </div>
    <div class="pred-chips">
      <div class="pred-chip">Aporte/mes <strong>$${formatNumber(Math.round(r.aporteMensual))}</strong></div>
      <div class="pred-chip">Sobrante mensual <strong>$${formatNumber(Math.round(r.sobrante))}</strong></div>
      <div class="pred-chip">Gastos fijos <strong>$${formatNumber(p.fixedTotal)}</strong></div>
      <div class="pred-chip">% a ahorrar <strong>${p.pctAhorro}%</strong></div>
      ${p.incluirTasa ? `<div class="pred-chip">Tasa mensual <strong>${p.tasa}%</strong></div>` : ''}
    </div>
    <div class="pred-progress-wrap"><div class="pred-progress-fill" style="width:${pct}%;background:#22c55e;"></div></div>
    <div style="font-size:0.78rem;color:#64748b;margin-bottom:0.8rem;">${pct}% son nuevos aportes</div>
    <div style="font-size:0.82rem;font-weight:700;color:#94a3b8;margin-bottom:0.5rem;">Evolución</div>
    <div class="pred-timeline">
      ${timeline.map(t => `
        <div class="pred-timeline-row">
          <span class="pred-timeline-month">${t.label}</span>
          <span class="pred-timeline-amount" style="color:#22c55e;">$${formatNumber(Math.round(t.balance))}</span>
        </div>`).join('')}
    </div>`;
}

function buildDeudaDetail(pred) {
  const p = pred.params;
  const r = calcDeuda(p);
  const showRows = r.rows.slice(0, 24);
  const extraInfo = p.extra > 0
    ? `<div class="pred-chip">Pago extra/mes <strong>$${formatNumber(p.extra)}</strong></div><div class="pred-chip">Cuotas reducidas <strong>${r.rows.length} de ${p.plazo}</strong></div>`
    : '';
  return `
    <div class="pred-result-box">
      <div class="pred-result-label">Total de intereses a pagar</div>
      <div class="pred-result-value" style="color:#ef4444;">$${formatNumber(Math.round(r.totalIntereses))}</div>
      <div class="pred-result-sub">sobre un capital de $${formatNumber(p.capital)}</div>
    </div>
    <div class="pred-chips">
      <div class="pred-chip">Cuota inicial <strong>$${formatNumber(Math.round(r.rows[0]?.cuota || 0))}</strong></div>
      <div class="pred-chip">Total pagado <strong>$${formatNumber(Math.round(r.totalPagado))}</strong></div>
      <div class="pred-chip">Sistema <strong>${p.sistema === 'frances' ? 'Francés' : 'Alemán'}</strong></div>
      <div class="pred-chip">Tasa mensual <strong>${p.tasa}%</strong></div>
      ${extraInfo}
    </div>
    ${debtLoadNoticeHTML(r.rows[0] ? r.rows[0].cuota : 0)}
    <div style="font-size:0.82rem;color:#64748b;margin-bottom:0.5rem;">💡 En Colombia, la tasa máxima legal (usura) es certificada mensualmente por la Superfinanciera. Verifica que tu tasa esté dentro del límite.</div>
    <div class="amort-table-wrap">
      <table class="amort-table">
        <thead><tr>
          <th>#</th><th>Fecha</th><th>Cuota</th>
          <th class="amort-capital">Capital</th>
          <th class="amort-interest">Interés</th>
          <th>Saldo</th>
        </tr></thead>
        <tbody>
          ${showRows.map((row, i) => `
            <tr class="${i % 2 === 1 ? 'amort-highlight' : ''}">
              <td>${row.mes}</td>
              <td>${row.label}</td>
              <td>$${formatNumber(Math.round(row.cuota))}</td>
              <td class="amort-capital">$${formatNumber(Math.round(row.capital))}</td>
              <td class="amort-interest">$${formatNumber(Math.round(row.interes))}</td>
              <td>$${formatNumber(Math.round(row.saldo))}</td>
            </tr>`).join('')}
          ${r.rows.length > 24 ? `<tr><td colspan="6" style="text-align:center;color:#64748b;padding:0.8rem;">... y ${r.rows.length - 24} cuotas más</td></tr>` : ''}
        </tbody>
      </table>
    </div>`;
}

function buildMetaDetail(pred) {
  const p = pred.params;
  const r = calcMeta(p);
  if (r.mesesNecesarios < 0) {
    return `
      <div class="pred-result-box">
        <div class="pred-result-label">Resultado</div>
        <div class="pred-result-value" style="color:#f59e0b;">Sin ahorro posible</div>
        <div class="pred-result-sub">Tus gastos superan tu ingreso</div>
      </div>
      <div class="pred-chips">
        <div class="pred-chip">Sobrante <strong style="color:#ef4444;">$${formatNumber(Math.round(r.sobrante))}</strong></div>
      </div>`;
  }
  const pctAlcanzado = Math.min(100, (p.saldo / p.meta * 100)).toFixed(1);
  const fechaStr = r.fechaMeta ? r.fechaMeta.toLocaleDateString('es-CO', { month: 'long', year: 'numeric' }) : '';
  return `
    <div class="pred-result-box">
      <div class="pred-result-label">Tiempo para alcanzar tu meta</div>
      <div class="pred-result-value" style="color:#f59e0b;">${r.mesesNecesarios} ${r.mesesNecesarios === 1 ? 'mes' : 'meses'}</div>
      <div class="pred-result-sub">Llegas en ${fechaStr}</div>
    </div>
    <div class="pred-chips">
      <div class="pred-chip">Meta <strong>$${formatNumber(p.meta)}</strong></div>
      <div class="pred-chip">Aporte/mes <strong>$${formatNumber(Math.round(r.aporteMensual))}</strong></div>
      <div class="pred-chip">Sobrante <strong>$${formatNumber(Math.round(r.sobrante))}</strong></div>
      <div class="pred-chip">% del sobrante <strong>${p.pctAhorro}%</strong></div>
    </div>
    <div style="font-size:0.78rem;color:#94a3b8;margin-bottom:0.3rem;">Progreso actual hacia la meta</div>
    <div class="pred-progress-wrap"><div class="pred-progress-fill" style="width:${pctAlcanzado}%;background:#f59e0b;"></div></div>
    <div style="font-size:0.78rem;color:#64748b;margin-bottom:0.8rem;">${pctAlcanzado}% completado ($${formatNumber(p.saldo)} de $${formatNumber(p.meta)})</div>`;
}

function buildProyeccionDetail(pred) {
  const p = pred.params;
  const r = calcProyeccion(p);
  const hasNegative = r.meses.some(m => m.balance < 0);
  const last = r.meses[r.meses.length - 1];
  const color = last.balance >= 0 ? '#3b82f6' : '#ef4444';
  return `
    <div class="pred-result-box">
      <div class="pred-result-label">Balance al mes ${p.meses}</div>
      <div class="pred-result-value" style="color:${color};">$${formatNumber(Math.round(last.balance))}</div>
      <div class="pred-result-sub">partiendo de $${formatNumber(p.saldo)}</div>
    </div>
    <div class="pred-chips">
      <div class="pred-chip">Ingreso/mes <strong>$${formatNumber(p.ingreso)}</strong></div>
      <div class="pred-chip">Gastos/mes <strong>$${formatNumber(p.fixedTotal + p.gastosExtra)}</strong></div>
      <div class="pred-chip">Sobrante <strong style="color:${(p.ingreso - p.fixedTotal - p.gastosExtra) >= 0 ? '#22c55e' : '#ef4444'};">$${formatNumber(p.ingreso - p.fixedTotal - p.gastosExtra)}</strong></div>
    </div>
    ${hasNegative ? `<div style="background:#1c0a0a;border:1px solid #7f1d1d;border-radius:8px;padding:0.7rem;font-size:0.82rem;color:#fca5a5;margin-bottom:0.8rem;">⚠️ Tu balance entra en negativo en algún mes. Considera reducir gastos o aumentar ingresos.</div>` : ''}
    <div class="pred-timeline">
      ${r.meses.map(m => {
        const neg = m.balance < 0;
        return `<div class="pred-timeline-row ${neg ? 'negative' : ''}">
          <span class="pred-timeline-month">${m.label}</span>
          <span class="pred-timeline-amount" style="color:${neg ? '#ef4444' : '#3b82f6'};">$${formatNumber(Math.round(m.balance))}</span>
        </div>`;
      }).join('')}
    </div>`;
}

function buildEscenariosDetail(pred) {
  const p = pred.params;
  const rA = calcEscenario(p, 'A');
  const rB = calcEscenario(p, 'B');
  const diff = rA.balance - rB.balance;
  const winner = diff > 0 ? 'A' : diff < 0 ? 'B' : 'Empate';
  return `
    <div class="pred-chips" style="margin-bottom:0.5rem;">
      <div class="pred-chip">Plazo <strong>${p.meses} meses</strong></div>
      <div class="pred-chip">Saldo inicial <strong>$${formatNumber(p.saldo)}</strong></div>
    </div>
    <div class="scenario-cols">
      <div class="scenario-col">
        <div class="scenario-col-label a">🟢 Escenario A</div>
        <div class="scenario-col-value" style="color:#22c55e;">$${formatNumber(Math.round(rA.balance))}</div>
        <div style="font-size:0.75rem;color:#64748b;margin-top:0.3rem;">
          Ingreso: $${formatNumber(p.ingresoA)}<br>
          Gastos: $${formatNumber(p.gastosA)}<br>
          Sobrante/mes: $${formatNumber(p.ingresoA - p.gastosA)}
        </div>
      </div>
      <div class="scenario-col">
        <div class="scenario-col-label b">🟣 Escenario B</div>
        <div class="scenario-col-value" style="color:#8b5cf6;">$${formatNumber(Math.round(rB.balance))}</div>
        <div style="font-size:0.75rem;color:#64748b;margin-top:0.3rem;">
          Ingreso: $${formatNumber(p.ingresoB)}<br>
          Gastos: $${formatNumber(p.gastosB)}<br>
          Sobrante/mes: $${formatNumber(p.ingresoB - p.gastosB)}
        </div>
      </div>
    </div>
    ${winner !== 'Empate' ? `
    <div style="background:#1e293b;border-radius:10px;padding:0.8rem;text-align:center;margin:0.6rem 0;">
      <div style="font-size:0.78rem;color:#64748b;">Escenario ganador (más ahorro)</div>
      <div style="font-size:1.2rem;font-weight:800;color:${winner === 'A' ? '#22c55e' : '#8b5cf6'};">
        ${winner === 'A' ? '🟢 A gana' : '🟣 B gana'} por $${formatNumber(Math.abs(Math.round(diff)))}
      </div>
    </div>` : ''}
    <div style="font-size:0.82rem;font-weight:700;color:#94a3b8;margin:0.8rem 0 0.4rem;">Evolución comparada</div>
    <div class="pred-timeline">
      ${rA.timeline.filter((_, i) => i % Math.max(1, Math.floor(rA.timeline.length / 8)) === 0 || i === rA.timeline.length - 1).map((mA, i) => {
        const mB = rB.timeline[mA.mes - 1];
        return `<div class="pred-timeline-row">
          <span class="pred-timeline-month">${mA.label}</span>
          <span style="font-size:0.78rem;">
            <span style="color:#22c55e;">A: $${formatNumber(Math.round(mA.balance))}</span>
            &nbsp;·&nbsp;
            <span style="color:#8b5cf6;">B: $${formatNumber(Math.round(mB?.balance || 0))}</span>
          </span>
        </div>`;
      }).join('')}
    </div>`;
}

// ===== Fecha límite, recordatorios y WhatsApp =====
const REMIND_OPTIONS = [[8, '8 días antes'], [3, '3 días antes'], [1, '1 día antes'], [0, 'El mismo día']];
const DEBT_NOTIF_BASE = 2000, DEBT_NOTIF_MAX = 60;

function reminderChecksHTML(selected, onchange) {
  return '<div class="remind"><small>Avisarme:</small><br>' + REMIND_OPTIONS.map(([v, t]) =>
    `<label><input type="checkbox" value="${v}" ${selected.includes(v) ? 'checked' : ''} onchange="${onchange}">${t}</label>`).join('') +
    `<label><input type="checkbox" data-all ${selected.length === 4 ? 'checked' : ''} onchange="this.closest('.remind').querySelectorAll('input[value]').forEach(c => c.checked = this.checked); ${onchange}">Todos esos días</label></div>`;
}

function readReminderDays(id) {
  return [...document.querySelectorAll(`#${id} input[value]:checked`)].map(c => Number(c.value));
}

const isMyDebt = d => ['mePrestaron', 'debo'].includes(d.debtCategory || d.type);

function debtExtrasHTML(i, d, cat) {
  const late = d.dueDate && d.dueDate < todayLocalISO();
  const due = d.dueDate ? d.dueDate.split('-').reverse().join('/') : 'sin definir';
  const mine = cat === 'mePrestaron' || cat === 'debo';
  return `<p style="font-size:0.85rem;margin:0.2rem 0;${late ? 'color:#ef4444' : ''}">Fecha límite: ${due}${late ? ' (vencida)' : ''}</p>
    <details style="margin-bottom:0.5rem;"><summary style="cursor:pointer;font-size:0.85rem;">Editar fecha límite, celular${mine ? ' y avisos' : ''}</summary>
      <input type="date" value="${d.dueDate || ''}" onchange="updateDebtField(${i}, 'dueDate', this.value)">
      <input type="tel" placeholder="Celular" value="${(d.phone || '').replace(/[^\d+ ]/g, '')}" onchange="updateDebtField(${i}, 'phone', this.value)">
      ${mine ? `<div id="remind${i}">${reminderChecksHTML(d.reminderDays || [3], `updateDebtField(${i}, 'reminderDays', readReminderDays('remind${i}'))`)}</div>` : ''}
    </details>
    ${mine ? '' : `<button class="secondary" onclick="sendWhatsApp(${i})" style="margin-bottom:0.5rem;">Recordar por WhatsApp</button>`}`;
}

function updateDebtField(i, field, value) {
  if (field === 'dueDate' && db.debts[i].plan) { alert('En una deuda por cuotas las fechas salen del plan'); saveDB(); return; }
  db.debts[i][field] = value;
  saveDB();
}

function sendWhatsApp(i) {
  const d = db.debts[i];
  let num = (d.phone || '').replace(/\D/g, '');
  if (num.length === 10) num = '57' + num; // celular colombiano
  if (num.length < 11) { alert('Agrega el celular en "Editar fecha límite, celular"'); return; }
  const due = d.dueDate ? ` La fecha límite es ${d.dueDate.split('-').reverse().join('/')}.` : '';
  const text = `Hola ${d.person}, te recuerdo el saldo pendiente de $${formatNumber(d.remaining)} por "${d.title}".${due}`;
  window.open(`https://wa.me/${num}?text=${encodeURIComponent(text)}`, '_blank');
}

function fillDebtPhone() {
  const name = document.getElementById('debtPerson').value.trim().toLowerCase();
  const prev = [...db.debts].reverse().find(d => d.phone && d.person.toLowerCase() === name);
  if (prev) document.getElementById('debtPhone').value = prev.phone;
}

// Un solo aviso por día, a las 8 a. m., con todo lo que toca ese día.
function buildDebtReminders(now = new Date()) {
  const days = {};
  const add = (date, text) => { if (date > now) (days[date.getTime()] = days[date.getTime()] || []).push(text); };
  db.debts.filter(d => isMyDebt(d) && d.remaining > 0 && d.dueDate).forEach(d => {
    const [y, m, day] = d.dueDate.split('-').map(Number);
    const at = offset => new Date(y, m - 1, day + offset, 8, 0, 0);
    const what = `${d.title} (${d.person})`;
    (d.reminderDays || [3]).forEach(n => add(at(-n), n ? `${what} vence en ${n} día(s)` : `${what} vence hoy`));
    // vencida: todos los días durante los próximos 30
    const first = Math.max(1, Math.floor((now - at(0)) / 86400000));
    for (let n = first; n < first + 30; n++) add(at(n), `${what} está sin pagar`);
  });
  return Object.keys(days).map(Number).sort((a, b) => a - b).slice(0, DEBT_NOTIF_MAX).map((t, i) => ({
    id: DEBT_NOTIF_BASE + i, title: 'Tienes deudas por pagar', body: days[t].join(' · '), schedule: { at: new Date(t), allowWhileIdle: true }
  }));
}

let reminderQueue = Promise.resolve();
function scheduleDebtReminders() {
  const LN = getNativePlugin('LocalNotifications'); // solo existe en el APK
  if (!LN) return;
  reminderQueue = reminderQueue.then(async () => {
    const notifications = buildDebtReminders();
    await LN.cancel({ notifications: Array.from({ length: DEBT_NOTIF_MAX }, (_, i) => ({ id: DEBT_NOTIF_BASE + i })) });
    if (!notifications.length) return;
    let perm = await LN.checkPermissions();
    if (perm.display !== 'granted') perm = await LN.requestPermissions();
    if (perm.display === 'granted') await LN.schedule({ notifications });
  }).catch(e => console.warn('Recordatorios:', e));
}

function refreshDebtPeople() {
  const list = document.getElementById('debtPeople');
  if (!list) return;
  list.replaceChildren(...[...new Set(db.debts.map(d => d.person))].map(p => new Option(p, p)));
}

window.addEventListener('load', () => {
  document.getElementById('debtRemind').innerHTML = reminderChecksHTML([3], '');
  refreshDebtPeople();
  scheduleDebtReminders();
});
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
// ===== La descripción se muestra solo al tocar "Añadir descripción" =====
const DESC_IDS = ['movDesc', 'debtDesc', 'fixedExpDesc'];

function refreshDescriptions() {
  DESC_IDS.forEach(id => {
    const box = document.getElementById(id);
    if (!box) return;
    if (!box.descButton) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'secondary';
      btn.textContent = 'Añadir descripción';
      btn.onclick = () => { box.style.display = ''; btn.style.display = 'none'; box.focus(); };
      box.before(btn);
      box.descButton = btn;
    }
    box.style.display = box.value ? '' : 'none';
    box.descButton.style.display = box.value ? 'none' : '';
  });
}

function afterSaveExtras() {
  scheduleDebtReminders();
  setTimeout(() => { refreshDescriptions(); refreshDebtPeople(); renderHomeDebts(); }, 0);
}

window.addEventListener('load', refreshDescriptions);
document.addEventListener('click', e => { if (e.target.closest('[onclick*="FixedExpense"]')) setTimeout(refreshDescriptions, 0); });
// ===== Fichas de personas, con historial =====
const sameName = (a, b) => (a || '').trim().toLowerCase() === (b || '').trim().toLowerCase();
const PERSON_FIELDS = { name: 'personName', phone: 'personPhone', doc: 'personDoc', email: 'personEmail', address: 'personAddress' };

// Las guardadas más las que ya aparecen en tus deudas
function allPeople() {
  const list = [...(db.people || [])];
  db.debts.forEach(d => { if (!list.some(p => sameName(p.name, d.person))) list.push({ name: d.person, phone: d.phone || '' }); });
  return list.sort((a, b) => a.name.localeCompare(b.name));
}

function savePerson() {
  const data = {};
  Object.entries(PERSON_FIELDS).forEach(([k, id]) => data[k] = document.getElementById(id).value.trim());
  if (!data.name) { alert('Escribe el nombre'); return; }
  const old = document.getElementById('personId').value;
  db.people = db.people || [];
  if (old && !sameName(old, data.name) && allPeople().some(p => sameName(p.name, data.name))) { alert('Ya existe una persona con ese nombre'); return; }
  let p = db.people.find(x => sameName(x.name, old || data.name));
  if (!p) db.people.push(p = {});
  Object.assign(p, data);
  db.debts.filter(d => sameName(d.person, old || data.name)).forEach(d => { d.person = data.name; if (data.phone) d.phone = data.phone; });
  [...Object.values(PERSON_FIELDS), 'personId'].forEach(id => document.getElementById(id).value = '');
  saveDB();
  renderPeople();
}

function editPerson(i) {
  const p = allPeople()[i];
  Object.entries(PERSON_FIELDS).forEach(([k, id]) => document.getElementById(id).value = p[k] || '');
  document.getElementById('personId').value = p.name;
  document.getElementById('personName').scrollIntoView();
}

function newDebtFor(i) {
  const p = allPeople()[i];
  showView('debts', document.querySelector('.nav-main[data-view="debts"]'));
  document.getElementById('debtPerson').value = p.name;
  document.getElementById('debtPhone').value = p.phone || '';
}

function renderPeople() {
  const box = document.getElementById('peopleList');
  if (!box) return;
  const day = s => (s || '').split('-').reverse().join('/');
  box.innerHTML = allPeople().map((p, i) => {
    const debts = db.debts.filter(d => sameName(d.person, p.name));
    const owes = cats => debts.filter(d => cats.includes(d.debtCategory || d.type)).reduce((s, d) => s + Math.max(0, d.remaining), 0);
    const events = debts.map(d => [d.date, `Deuda “${d.title}” por $${formatNumber(d.principal || d.amount)}${d.remaining <= 0 ? ' ✅ saldada' : ''}`]);
    db.movements.filter(m => m.fromDebt && (debts.some(d => d.id === m.debtId) || (!m.debtId && sameName(m.desc, `Abono a ${p.name}`))))
      .forEach(m => events.push([m.date, `Abono de $${formatNumber(m.amount)} (${m.title})`]));
    events.sort((a, b) => b[0].localeCompare(a[0]));
    return `<div class="card"><h3>${escapeHTML(p.name)}</h3><small>${escapeHTML([p.phone, p.doc, p.email, p.address].filter(Boolean).join(' · '))}</small>
      <p>Me debe: <b style="color:#22c55e">$${formatNumber(owes(['presto', 'meDeben']))}</b> · Le debo: <b style="color:#ef4444">$${formatNumber(owes(['mePrestaron', 'debo']))}</b></p>
      <details><summary>Historial (${events.length})</summary>${events.map(e => `<p style="font-size:.8rem">${day(e[0])} · ${escapeHTML(e[1])}</p>`).join('')}</details>
      <button class="primary" onclick="newDebtFor(${i})">Crear deuda</button><button class="secondary" onclick="editPerson(${i})">Editar</button></div>`;
  }).join('') || '<p class="plan-hint">Aún no hay personas.</p>';
}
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
// ============================================================
//  MODALS
// ============================================================
function openModal(date) {
  const modal = document.getElementById('movementModal');
  const modalList = document.getElementById('modalMovementsList');
  const modalTitle = document.getElementById('modalTitle');
  const dayMovs = db.movements.filter(m => m.date === date);
  modalTitle.innerText = `Movimientos del ${formatDate(date)}`;
  if (dayMovs.length === 0) modalList.innerHTML = '<p>No hay movimientos para este día</p>';
  else {
    modalList.innerHTML = '';
    dayMovs.forEach(mov => {
      const [year, month, day] = mov.date.split('-');
      let sourceText = '';
      if (mov.incomeSourceId) {
        const fund = db.incomeFunds.find(f => f.id === mov.incomeSourceId);
        if (fund) sourceText = `<br><small>Sale de: ${fund.title}</small>`;
      }
      const catBadge = getCatBadgeHTML(mov.categoryId, mov.subCategoryId);
      modalList.innerHTML += `
        <div class="modal-movement-item">
          <div style="display:flex;justify-content:space-between;align-items:start;">
            <div>
              <strong>${mov.title}</strong>${catBadge}
              <div>${mov.type === 'ingreso' ? 'Ingreso' : 'Egreso'}: $${formatNumber(mov.amount)}</div>
              <div><small>${day}/${month}/${year}</small></div>
              ${mov.desc ? `<small>${mov.desc}</small>` : ''}${sourceText}
            </div>
            <div style="display:flex;gap:0.5rem;">
              <button class="secondary" onclick="editMovement(${mov.id});closeModal()">Editar</button>
              <button class="danger" onclick="deleteMovement(${mov.id});closeModal()">Eliminar</button>
            </div>
          </div>
        </div>`;
    });
  }
  modal.style.display = 'flex';
}

function closeModal() { document.getElementById('movementModal').style.display = 'none'; }

function showIncomeDetails() {
  const modal = document.getElementById('incomeDetailModal');
  const detailList = document.getElementById('incomeDetailList');
  if (db.incomeFunds.length === 0) {
    detailList.innerHTML = '<p>No hay ingresos registrados</p>';
  } else {
    detailList.innerHTML = '';
    const activeFunds = db.incomeFunds.filter(f => f.remaining > 0);
    const emptyFunds = db.incomeFunds.filter(f => f.remaining <= 0);
    activeFunds.forEach(fund => {
      const pct = ((fund.remaining / fund.originalAmount) * 100).toFixed(1);
      detailList.innerHTML += `
        <div class="income-detail-item" style="border-left:4px solid #22c55e;margin-bottom:0.5rem;">
          <div style="display:flex;justify-content:space-between;margin-bottom:0.3rem;">
            <strong>${fund.title}</strong>
            <span style="color:#22c55e;">$${formatNumber(fund.remaining)} / $${formatNumber(fund.originalAmount)}</span>
          </div>
          <div class="progress-bar-container"><div class="progress-bar-fill" style="width:${pct}%;"></div></div>
          <div style="display:flex;justify-content:space-between;margin-top:0.3rem;">
            <small style="color:#22c55e;">${pct}% disponible</small>
            <small>$${formatNumber(fund.originalAmount - fund.remaining)} gastado</small>
          </div>
        </div>`;
    });
    if (emptyFunds.length > 0) {
      if (activeFunds.length > 0) detailList.innerHTML += '<hr style="border-color:#334155;margin:1rem 0;"><p style="color:#94a3b8;"><small>📁 Ingresos agotados:</small></p>';
      emptyFunds.forEach(fund => {
        detailList.innerHTML += `
          <div class="income-detail-item" style="opacity:0.6;border-left:4px solid #64748b;margin-bottom:0.3rem;">
            <div style="display:flex;justify-content:space-between;">
              <strong>${fund.title}</strong>
              <span style="color:#94a3b8;">$0 / $${formatNumber(fund.originalAmount)}</span>
            </div>
            <small style="color:#94a3b8;">Completamente gastado</small>
          </div>`;
      });
    }
  }
  detailList.innerHTML = debtReconcileNoticeHTML() + detailList.innerHTML + savingsDetailHTML(); // v2: aviso de corrección + Ahorro
  modal.style.display = 'flex';
}

function closeIncomeModal() { document.getElementById('incomeDetailModal').style.display = 'none'; }

// ============================================================
//  CATEGORIES
// ============================================================
function getCatBadgeHTML(categoryId, subCategoryId) {
  if (!categoryId || !db.categories) return '';
  const cat = db.categories.find(c => String(c.id) === String(categoryId));
  if (!cat) return '';
  let html = `<span class="cat-badge">🏷️ ${cat.name}</span>`;
  if (subCategoryId && cat.subcategories) {
    const sub = cat.subcategories.find(s => String(s.id) === String(subCategoryId));
    if (sub) html += `<span class="subcat-badge">${sub.name}</span>`;
  }
  return html;
}

function populateCategorySelects() {
  if (!db.categories) db.categories = [];
  const cats = db.categories;
  const selectors = ['movCategory', 'fixedExpCategory', 'debtCategory', 'filterCategory'];
  selectors.forEach(selId => {
    const sel = document.getElementById(selId);
    if (!sel) return;
    const cur = sel.value;
    sel.innerHTML = selId === 'filterCategory'
      ? '<option value="">Todas las categorías</option>'
      : '<option value="">Categoría (opcional)</option>';
    cats.forEach(c => {
      sel.innerHTML += `<option value="${c.id}">${c.name}</option>`;
    });
    if (cur) sel.value = cur;
  });
  // hide all sub selects that might be open
  ['movSubCategory','fixedExpSubCategory','debtSubCategory'].forEach(id => {
    const el = document.getElementById(id);
    if (el && !el.value) el.style.display = 'none';
  });
}

function renderMovSubCats() { renderSubCats('movCategory','movSubCategory'); }
function renderFixedSubCats() { renderSubCats('fixedExpCategory','fixedExpSubCategory'); }
function renderDebtSubCats() { renderSubCats('debtCategory','debtSubCategory'); }

function renderSubCats(parentSelId, subSelId) {
  const parentSel = document.getElementById(parentSelId);
  const subSel = document.getElementById(subSelId);
  if (!parentSel || !subSel) return;
  const catId = parentSel.value;
  subSel.innerHTML = '<option value="">Subcategoría (opcional)</option>';
  if (!catId) { subSel.style.display = 'none'; return; }
  const cat = db.categories.find(c => String(c.id) === catId);
  if (!cat || !cat.subcategories || cat.subcategories.length === 0) {
    subSel.style.display = 'none'; return;
  }
  cat.subcategories.forEach(s => {
    subSel.innerHTML += `<option value="${s.id}">${s.name}</option>`;
  });
  subSel.style.display = 'block';
}

// ── Modal ────────────────────────────────────────────────────
let editingSubCatForId = null; // categoryId being expanded for subcats

function openCategoriesModal() {
  document.getElementById('categoriesModal').style.display = 'flex';
  renderCategoriesList();
}
function closeCategoriesModal() {
  document.getElementById('categoriesModal').style.display = 'none';
  editingSubCatForId = null;
  closeSubCatSection();
}

function addCategory() {
  const name = document.getElementById('newCatName').value.trim();
  if (!name) return;
  if (!db.categories) db.categories = [];
  if (db.categories.some(c => c.name.toLowerCase() === name.toLowerCase())) {
    alert('Ya existe una categoría con ese nombre'); return;
  }
  db.categories.push({ id: Date.now(), name, subcategories: [] });
  document.getElementById('newCatName').value = '';
  localStorage.setItem('financeDB', JSON.stringify(db));
  populateCategorySelects();
  renderCategoriesList();
}

function deleteCategory(id) {
  if (!confirm('¿Eliminar esta categoría?')) return;
  db.categories = db.categories.filter(c => c.id !== id);
  localStorage.setItem('financeDB', JSON.stringify(db));
  populateCategorySelects();
  renderCategoriesList();
}

function openSubCatSection(catId) {
  editingSubCatForId = catId;
  const cat = db.categories.find(c => c.id === catId);
  if (!cat) return;
  document.getElementById('catSubParentName').textContent = cat.name;
  document.getElementById('catSubSection').style.display = 'block';
  document.getElementById('newSubCatName').value = '';
  document.getElementById('newSubCatName').focus();
}
function closeSubCatSection() {
  editingSubCatForId = null;
  document.getElementById('catSubSection').style.display = 'none';
}

function addSubCategory() {
  if (!editingSubCatForId) return;
  const name = document.getElementById('newSubCatName').value.trim();
  if (!name) return;
  const cat = db.categories.find(c => c.id === editingSubCatForId);
  if (!cat) return;
  if (!cat.subcategories) cat.subcategories = [];
  if (cat.subcategories.some(s => s.name.toLowerCase() === name.toLowerCase())) {
    alert('Ya existe esa subcategoría'); return;
  }
  cat.subcategories.push({ id: Date.now(), name });
  document.getElementById('newSubCatName').value = '';
  localStorage.setItem('financeDB', JSON.stringify(db));
  populateCategorySelects();
  renderCategoriesList();
}

function deleteSubCategory(catId, subId) {
  const cat = db.categories.find(c => c.id === catId);
  if (!cat) return;
  cat.subcategories = cat.subcategories.filter(s => s.id !== subId);
  localStorage.setItem('financeDB', JSON.stringify(db));
  populateCategorySelects();
  renderCategoriesList();
}

function renderCategoriesList() {
  const el = document.getElementById('categoriesList');
  if (!el) return;
  if (!db.categories || db.categories.length === 0) {
    el.innerHTML = '<p style="color:#64748b;font-size:0.85rem;">Sin categorías aún.</p>';
    return;
  }
  el.innerHTML = db.categories.map(cat => {
    const subHTML = cat.subcategories && cat.subcategories.length > 0
      ? `<div style="padding-left:1rem;margin-top:0.4rem;">${cat.subcategories.map(s =>
          `<div style="display:flex;justify-content:space-between;align-items:center;padding:0.25rem 0.5rem;background:#0a1628;border-radius:6px;margin:0.2rem 0;font-size:0.8rem;color:#94a3b8;">
            <span>${s.name}</span>
            <button class="danger" onclick="deleteSubCategory(${cat.id},${s.id})" style="padding:0.15rem 0.4rem;font-size:0.7rem;">✕</button>
          </div>`).join('')}</div>` : '';
    return `
      <div style="background:#1e293b;border-radius:10px;padding:0.7rem 0.8rem;margin-bottom:0.5rem;">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span style="font-weight:700;color:#e2e8f0;">🏷️ ${cat.name}</span>
          <div style="display:flex;gap:0.3rem;">
            <button class="secondary" onclick="openSubCatSection(${cat.id})" style="font-size:0.75rem;padding:0.25rem 0.5rem;">+ Sub</button>
            <button class="danger" onclick="deleteCategory(${cat.id})" style="padding:0.25rem 0.5rem;font-size:0.75rem;">✕</button>
          </div>
        </div>
        ${subHTML}
      </div>`;
  }).join('');
}

// ============================================================
//  SIDE DRAWER
// ============================================================
function toggleDrawer() {
  const drawer = document.getElementById('sideDrawer');
  const overlay = document.getElementById('drawerOverlay');
  const burger = document.querySelector('.nav-burger');
  const isOpen = drawer.classList.contains('open');
  if (isOpen) {
    drawer.classList.remove('open');
    overlay.classList.remove('open');
    burger.classList.remove('open');
  } else {
    drawer.classList.add('open');
    overlay.classList.add('open');
    burger.classList.add('open');
  }
}

function closeDrawer() {
  document.getElementById('sideDrawer').classList.remove('open');
  document.getElementById('drawerOverlay').classList.remove('open');
  document.querySelector('.nav-burger').classList.remove('open');
}

function drawerNav(viewId) {
  closeDrawer();
  // Mark drawer items active
  document.querySelectorAll('.drawer-item').forEach(b => {
    b.classList.toggle('active', b.dataset.view === viewId);
  });
  // Deactivate main nav buttons
  document.querySelectorAll('.nav-main').forEach(b => b.classList.remove('active'));
  // Switch view (no btn to pass so handle inline)
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.getElementById(viewId).classList.add('active');
  if (viewId === 'predictions') renderPredictionsList();
  if (viewId === 'tips') renderTips();
  if (viewId === 'filter') { populateCategorySelects(); }
  if (viewId === 'savings') renderSavingsGoals(); // v2
  if (viewId === 'report') renderReportView();    // v2
  setTimeout(initAutoFormat, 10);
}

// ============================================================
//  VIEW NAVIGATION
// ============================================================
function showView(id, btn) {
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.getElementById(id).classList.add('active');
  // Update nav-main buttons only
  document.querySelectorAll('.nav-main').forEach(b => b.classList.remove('active'));
  if (btn && btn.classList.contains('nav-main')) btn.classList.add('active');
  // Clear drawer active state when using main nav
  document.querySelectorAll('.drawer-item').forEach(b => b.classList.remove('active'));
  closeDrawer();
  if (id === 'calendar') { renderCalendarSection(); toggleIncomeSelect(); }
  if (id === 'predictions') renderPredictionsList();
  if (id === 'tips') renderTips();
  if (id === 'filter') populateCategorySelects();
  if (id === 'savings') renderSavingsGoals(); // v2
  if (id === 'report') renderReportView();    // v2
  if (id === 'people') renderPeople();
  if (id === 'stats') renderStats();
  setTimeout(initAutoFormat, 10);
}

// ============================================================
//  PERIOD SUMMARY (for non-daily modes)
// ============================================================
function renderPeriodSummary() {
  renderPeriodView();
}

// ============================================================
//  INIT
// ============================================================
document.addEventListener('DOMContentLoaded', function() {
  if (!db.fortnights) db.fortnights = [];
  if (!db.fixedExpenses) db.fixedExpenses = [];
  if (!db.predictions) db.predictions = [];
  if (!db.categories) db.categories = [];

  const modeSelect = document.getElementById('calendarModeSelect');
  if (modeSelect) modeSelect.value = calendarMode;

  updateIncomeFunds();
  updateBalance();
  renderCalendarSection();
  renderDebts();
  renderChart();
  renderSummaryCards();
  populateMonthSelect();
  renderPredictionsList();
  populateCategorySelects();

  const today = todayLocalISO();
  const movDate = document.getElementById('movDate');
  if (movDate) movDate.value = today;
  const debtDate = document.getElementById('debtDate');
  if (debtDate) debtDate.value = today;

  initAutoFormat();
  toggleIncomeSelect();

  document.getElementById('movementModal').addEventListener('click', function(e) { if (e.target === this) closeModal(); });
  document.getElementById('incomeDetailModal').addEventListener('click', function(e) { if (e.target === this) closeIncomeModal(); });
  document.getElementById('startPeriodModal').addEventListener('click', function(e) { if (e.target === this) closeStartPeriodModal(); });
  document.getElementById('fixedExpenseModal').addEventListener('click', function(e) { if (e.target === this) closeFixedExpenseModal(); });
  document.getElementById('newPredictionModal').addEventListener('click', function(e) { if (e.target === this) closeNewPredictionModal(); });
  document.getElementById('predictionFormModal').addEventListener('click', function(e) { if (e.target === this) closePredictionFormModal(); });
  document.getElementById('categoriesModal').addEventListener('click', function(e) { if (e.target === this) closeCategoriesModal(); });

  initV2(); // v2

  if ('serviceWorker' in navigator && !isNativeApp()) {
    navigator.serviceWorker.register('/Finanzas_basicas/sw.js').catch(err => console.warn('Service worker no registrado', err));
  }
});

// ============================================================
//  ===== VERSIÓN 2 — FUNCIONES NUEVAS =====
//  Todo lo de abajo es código añadido; lo anterior se conserva.
// ============================================================

// ── Utilidades generales ────────────────────────────────────
function ensureDBDefaults() {
  if (!Array.isArray(db.savingsGoals)) db.savingsGoals = [];
  if (!db.tips || typeof db.tips !== 'object') db.tips = { discovered: [], lastSpin: '' };
  if (!Array.isArray(db.tips.discovered)) db.tips.discovered = [];
  if (typeof db.tips.lastSpin !== 'string') db.tips.lastSpin = '';
  if (!db.reports || typeof db.reports !== 'object') db.reports = { generated: {} };
  if (!db.reports.generated || typeof db.reports.generated !== 'object') db.reports.generated = {};
  if (typeof db.reminderEnabled !== 'boolean') db.reminderEnabled = false;
  // Usuarios que ya tenían datos no ven la guía de bienvenida automáticamente.
  if (db.onboardingDone === undefined) {
    db.onboardingDone = ((db.movements || []).length > 0) || ((db.debts || []).length > 0);
  }
}

// Guardado liviano (sin re-renderizar todo): para banderas y estados pequeños.
function persistDB() {
  try { localStorage.setItem('financeDB', JSON.stringify(db)); }
  catch (e) { console.error('No se pudo guardar', e); }
}

function escapeHTML(s) {
  return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, c => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

// Fecha local en formato YYYY-MM-DD (evita el desfase de toISOString por zona horaria).
function todayLocalISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const MONTH_NAMES_ES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

function monthLabel(key) {
  const [y, m] = key.split('-').map(Number);
  const name = MONTH_NAMES_ES[m - 1] || '';
  return `${name.charAt(0).toUpperCase()}${name.slice(1)} ${y}`;
}

function prevMonthKeyOf(key) {
  let [y, m] = key.split('-').map(Number);
  m -= 1;
  if (m === 0) { m = 12; y -= 1; }
  return `${y}-${String(m).padStart(2, '0')}`;
}

function money(n) { return '$' + formatNumber(Math.round(n || 0)); }

function isNativeApp() {
  try { return !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()); }
  catch (e) { return false; }
}

function getNativePlugin(name) {
  try {
    if (!isNativeApp()) return null;
    const p = window.Capacitor.Plugins && window.Capacitor.Plugins[name];
    return p || null;
  } catch (e) { return null; }
}

// Aviso no bloqueante (reemplaza alert() en los mensajes nuevos).
function showToast(message, type, ms) {
  type = type || 'ok';
  ms = ms || 5000;
  let box = document.getElementById('toastBox');
  if (!box) {
    box = document.createElement('div');
    box.id = 'toastBox';
    box.setAttribute('aria-live', 'polite');
    document.body.appendChild(box);
  }
  const t = document.createElement('div');
  t.className = 'toast toast-' + type;
  t.textContent = message;
  t.addEventListener('click', () => t.remove());
  box.appendChild(t);
  setTimeout(() => { if (t.parentNode) t.remove(); }, ms);
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1]);
    r.onerror = () => reject(new Error('No se pudo leer el archivo'));
    r.readAsDataURL(blob);
  });
}

// Guarda/descarga un archivo. En el navegador descarga normal; en la app Android
// lo guarda temporalmente y abre el menú "Compartir/Guardar" del teléfono.
async function saveFileCrossPlatform(filename, blob) {
  const FS = getNativePlugin('Filesystem');
  const SH = getNativePlugin('Share');
  if (FS && SH) {
    try {
      const data = await blobToBase64(blob);
      const res = await FS.writeFile({ path: filename, data: data, directory: 'CACHE' });
      await SH.share({ title: filename, url: res.uri, dialogTitle: 'Guardar o compartir' });
      return true;
    } catch (e) {
      const msg = String((e && e.message) || e || '');
      if (/cancel/i.test(msg)) return false;
      console.error(e);
      showToast('No se pudo guardar el archivo. Intenta de nuevo.', 'error');
      return false;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return true;
}

// Movimientos que vienen de deudas/préstamos (no son ingresos ni gastos "propios").
function isDebtMovement(m) {
  if (!m) return false;
  if (m.fromDebt) return true;
  return /^(Préstamo|Prestado|Cobro préstamo|Pago préstamo|Cobro|Pago deuda): /.test(m.title || '');
}

// ============================================================
//  GUÍA DE BIENVENIDA (3 pasos)
// ============================================================
const ONBOARDING_STEPS = [
  {
    icon: '🔍', color: '#3b82f6', title: 'Paso 1 · Reconocer',
    text: 'Antes de cambiar nada, descubre a dónde se va tu dinero. Anota cada ingreso y cada gasto, por pequeño que sea. Sin juzgarte: solo mirar la realidad de tus números.',
    where: 'En la app: Calendario → Registrar movimiento. Mira la gráfica en Resumen.'
  },
  {
    icon: '🔮', color: '#8b5cf6', title: 'Paso 2 · Mirar a futuro',
    text: 'Cuando ya conozcas tus números, imagina lo que viene: ¿cuánto necesitas ahorrar para tu meta? ¿cuánto tardarás en pagar una deuda?',
    where: 'En la app: Proyecciones y Metas de ahorro (menú ☰).'
  },
  {
    icon: '🗓️', color: '#22c55e', title: 'Paso 3 · Planificar',
    text: 'Con el hábito ya formado, organiza tu mes: cuánto entra, cuánto va a cada gasto y qué haces con lo que sobra (ahorrarlo o guardarlo para emergencias).',
    where: 'En la app: modo Quincenal/Mensual, Gastos fijos y Metas de ahorro.'
  }
];
let onboardingIndex = 0;

function maybeShowOnboarding() {
  if (!db.onboardingDone) openOnboarding(false);
}

function openOnboarding(force) {
  onboardingIndex = 0;
  renderOnboarding();
  const modal = document.getElementById('onboardingModal');
  if (modal) {
    modal.style.display = 'flex';
    const btn = document.getElementById('onboardingNextBtn');
    if (btn) btn.focus();
  }
}

function renderOnboarding() {
  const body = document.getElementById('onboardingBody');
  if (!body) return;
  const s = ONBOARDING_STEPS[onboardingIndex];
  const last = onboardingIndex === ONBOARDING_STEPS.length - 1;
  const dots = ONBOARDING_STEPS.map((_, i) =>
    `<span class="ob-dot${i === onboardingIndex ? ' on' : ''}"></span>`).join('');
  body.innerHTML = `
    <div class="ob-icon" style="background:${s.color}22;color:${s.color};">${s.icon}</div>
    <h3 class="ob-title">${escapeHTML(s.title)}</h3>
    <p class="ob-text">${escapeHTML(s.text)}</p>
    <p class="ob-where">${escapeHTML(s.where)}</p>
    <div class="ob-dots" aria-hidden="true">${dots}</div>
    <div class="ob-tip">💡 <strong>Ve paso a paso.</strong> Dedica las primeras semanas solo al paso 1. La novedad se acaba; el hábito es lo que se queda.</div>
    <div class="ob-actions">
      <button class="secondary" onclick="onboardingPrev()" ${onboardingIndex === 0 ? 'disabled style="opacity:.4;"' : ''}>Anterior</button>
      <button class="primary" id="onboardingNextBtn" onclick="onboardingNext()">${last ? 'Empezar con el paso 1' : 'Siguiente'}</button>
    </div>
    <button class="ob-skip" onclick="closeOnboarding()">${last ? 'Cerrar' : 'Saltar guía'}</button>`;
  const btn = document.getElementById('onboardingNextBtn');
  if (btn) btn.focus();
}

function onboardingPrev() {
  if (onboardingIndex > 0) { onboardingIndex--; renderOnboarding(); }
}

function onboardingNext() {
  if (onboardingIndex < ONBOARDING_STEPS.length - 1) { onboardingIndex++; renderOnboarding(); return; }
  closeOnboarding();
  showView('calendar', document.querySelector('.nav-main[data-view="calendar"]'));
}

function closeOnboarding() {
  const modal = document.getElementById('onboardingModal');
  if (modal) modal.style.display = 'none';
  if (!db.onboardingDone) { db.onboardingDone = true; persistDB(); }
}

// ============================================================
//  IMPORTAR — datos nuevos (metas, consejos, reportes)
// ============================================================
function mergeImportedExtras(imp, replace) {
  if (replace) {
    db.savingsGoals = Array.isArray(imp.savingsGoals) ? imp.savingsGoals : [];
    db.tips = (imp.tips && Array.isArray(imp.tips.discovered))
      ? { discovered: imp.tips.discovered, lastSpin: imp.tips.lastSpin || '' }
      : { discovered: [], lastSpin: '' };
    db.reports = (imp.reports && imp.reports.generated) ? { generated: imp.reports.generated } : { generated: {} };
  } else {
    ensureDBDefaults();
    if (Array.isArray(imp.savingsGoals)) {
      imp.savingsGoals.forEach(g => { if (!db.savingsGoals.some(x => String(x.id) === String(g.id))) db.savingsGoals.push(g); });
    }
    if (imp.tips && Array.isArray(imp.tips.discovered)) {
      imp.tips.discovered.forEach(id => { if (!db.tips.discovered.includes(id)) db.tips.discovered.push(id); });
      if ((imp.tips.lastSpin || '') > db.tips.lastSpin) db.tips.lastSpin = imp.tips.lastSpin;
    }
    if (imp.reports && imp.reports.generated) {
      Object.keys(imp.reports.generated).forEach(k => { if (!db.reports.generated[k]) db.reports.generated[k] = imp.reports.generated[k]; });
    }
  }
  ensureDBDefaults();
}

// ============================================================
//  INICIALIZACIÓN V2
// ============================================================
function initV2() {
  ensureDBDefaults();
  // El gráfico arranca en el mes actual (ver populateMonthSelect)
  populateMonthSelect();
  renderChart();
  renderSavingsGoals();
  renderReportBanner();
  updateDebtIncomeSelect();
  initReminder();

  const goalModal = document.getElementById('goalModal');
  if (goalModal) goalModal.addEventListener('click', function (e) { if (e.target === this) closeGoalModal(); });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    const ob = document.getElementById('onboardingModal');
    if (ob && ob.style.display === 'flex') closeOnboarding();
    const gm = document.getElementById('goalModal');
    if (gm && gm.style.display === 'flex') closeGoalModal();
  });

  setTimeout(maybeShowOnboarding, 350);

  if ('serviceWorker' in navigator && !isNativeApp()) {
    let hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadController) showToast('Hay una versión nueva de la app. Ciérrala y ábrela de nuevo para usarla.', 'info', 9000);
      hadController = true;
    });
  }
}

