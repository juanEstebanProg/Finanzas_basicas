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

