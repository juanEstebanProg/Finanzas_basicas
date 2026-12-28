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

