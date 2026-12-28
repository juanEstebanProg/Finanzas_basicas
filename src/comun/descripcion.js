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
