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

