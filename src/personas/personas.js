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
