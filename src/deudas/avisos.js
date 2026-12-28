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
