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

