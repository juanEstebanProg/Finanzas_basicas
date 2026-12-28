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

