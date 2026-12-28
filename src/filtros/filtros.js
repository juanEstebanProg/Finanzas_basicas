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

